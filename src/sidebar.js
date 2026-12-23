// The sidebar: Files (folder tree / recents), Outline (headings + scroll-spy) and Marks (highlights).
import { icon } from './icons.js'
import { $, $$, h } from './util.js'
import { get, set, listen } from './state.js'
import { ws, canPickFolders, forgetFolder, getRecents, reconnectFolder, rescanFolder, removeRecent } from './docs.js'
import { HEX, clearMarks, copyFeedback, copyMarks, getMarks, jumpTo, removeMark } from './highlights.js'
import { searchFolder } from './foldersearch.js'
import { collapseAll, expandAll, goto } from './reader.js'

let actions = {}
let headings = []
let query = ''
let closed = new Set()
let lastFolder = null
const TABS = ['files', 'outline', 'marks']

/* ---------------------------------------------------------------- tree (pure; unit-tested) */
export function buildTree(docs, q = '') {
  const needle = q.trim().toLowerCase()
  const root = { dirs: new Map(), files: [], path: '' }
  for (const d of docs) {
    if (needle && !d.rel.toLowerCase().includes(needle)) continue
    let n = root
    for (const p of d.rel.split('/').slice(0, -1)) {
      let c = n.dirs.get(p)
      if (!c) { c = { dirs: new Map(), files: [], path: n.path ? `${n.path}/${p}` : p }; n.dirs.set(p, c) }
      n = c
    }
    n.files.push(d)
  }
  return root
}
export const countFiles = (n) => n.files.length + [...n.dirs.values()].reduce((s, c) => s + countFiles(c), 0)
const cmp = (a, b) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })

/* ---------------------------------------------------------------- tabs */
export function setTab(tab) {
  if (!TABS.includes(tab)) tab = 'files'
  set('tab', tab)
  for (const b of $$('.tabs [role=tab]')) b.setAttribute('aria-selected', String(b.dataset.tab === tab))
  for (const t of TABS) $(`#panel${t[0].toUpperCase()}${t.slice(1)}`).hidden = t !== tab
}

export function initSidebar(a) {
  actions = a
  for (const b of $$('.tabs [role=tab]')) b.onclick = () => setTab(b.dataset.tab)
  listen('folder', () => { renderFiles(); markActive() })
  listen('marks', renderMarks)
  setTab(get('tab'))
  renderFiles()
  renderOutline([])
  renderMarks()
}

/* ---------------------------------------------------------------- files */
export async function renderFiles() {
  const p = $('#panelFiles')
  p.replaceChildren()
  const f = ws.folder
  if (f) {
    if (lastFolder !== f.name) { // fresh folder: collapse nested directories, keep the first level open
      lastFolder = f.name
      query = ''
      closed = new Set()
      for (const d of f.docs) { const parts = d.rel.split('/').slice(0, -1); for (let i = 2; i <= parts.length; i++) closed.add(parts.slice(0, i).join('/')) }
    }
    p.append(
      h('div', { class: 'phead' },
        h('div', { class: 'ttl', title: f.name, html: icon('folder') }, h('span', { class: 'nm' }, f.name)),
        iconBtn('refresh', 'Rescan folder', async () => { await (f.dh ? rescanFolder() : actions.pickFolder()) }),
        iconBtn('folder', 'Open another folder', () => actions.pickFolder()),
        iconBtn('x', 'Close folder', () => forgetFolder()),
      ),
    )
    const input = h('input', { class: 'search', type: 'search', placeholder: `Search ${f.docs.length} file${f.docs.length === 1 ? '' : 's'}…`, 'aria-label': 'Search files', value: query })
    const tree = h('div', { class: 'tree' })
    const hits = h('div', { class: 'hits' })
    let run = 0
    let timer
    const search = () => {
      const mine = ++run
      const q = query.trim()
      clearTimeout(timer)
      hits.replaceChildren()
      if (q.length < 2) return
      timer = setTimeout(async () => {
        const found = await searchFolder(f.docs, q, () => mine !== run)
        if (mine !== run) return
        hits.replaceChildren(h('h4', {}, found.length ? 'Inside files' : 'Not found inside any file'), ...found.map((r) =>
          h('button', { class: 'row-item hit', title: r.doc.rel, onclick: () => actions.openDoc(r.doc, { find: q }) },
            h('span', { class: 'nm' }, r.doc.rel, h('small', {}, r.snippet)), h('em', {}, String(r.count)))))
      }, 180)
    }
    input.addEventListener('input', () => { query = input.value; drawTree(tree); search() })
    p.append(input, tree, hits)
    drawTree(tree)
    search()
    return
  }
  lastFolder = null
  if (ws.pending) {
    p.append(h('div', { class: 'empty' },
      h('div', {}, h('b', {}, `“${ws.pending.name}”`), ' was open last time. Your browser needs your OK to read it again.'),
      h('button', { class: 'btn primary', onclick: async () => { try { await reconnectFolder() } catch (e) { /* declined */ } } }, 'Reconnect folder'),
      h('button', { class: 'btn', onclick: () => forgetFolder() }, 'Forget it'),
    ))
  } else {
    p.append(h('div', { class: 'empty' },
      h('div', {}, h('b', {}, 'Read a whole folder of reports.'), ' Open one to browse, search and jump between files.'),
      h('button', { class: 'btn primary', onclick: () => actions.pickFolder() }, h('span', { html: icon('folder') }), canPickFolders ? 'Open folder…' : 'Open folder (read-only)…'),
    ))
  }
  const recents = await getRecents()
  if (recents.length) {
    p.append(h('h4', {}, 'Recent'))
    for (const r of recents) {
      p.append(h('button', { class: 'row-item', onclick: () => actions.openRecent(r), title: r.name },
        h('span', { html: icon('file') }), h('span', { class: 'nm' }, r.name),
        h('span', { class: 'x', title: 'Remove', onclick: async (e) => { e.stopPropagation(); await removeRecent(r.key); renderFiles() } }, '×')))
    }
  }
}

const iconBtn = (name, label, onclick) => h('button', { class: 'btn icon sm', 'aria-label': label, title: label, onclick, html: icon(name) })

function drawTree(host) {
  host.replaceChildren()
  const f = ws.folder
  const root = buildTree(f.docs, query)
  if (!countFiles(root)) { host.append(h('div', { class: 'empty' }, query ? 'No file names match.' : 'No Markdown files in this folder.')); return }
  const draw = (n, into) => {
    for (const k of [...n.dirs.keys()].sort(cmp)) {
      const c = n.dirs.get(k)
      const open = query || !closed.has(c.path)
      const kids = h('div', { class: 'fkids' })
      const dir = h('div', { class: `fdir${open ? '' : ' shut'}` },
        h('button', { class: 'row-item', onclick: () => { closed.has(c.path) ? closed.delete(c.path) : closed.add(c.path); drawTree(host) } },
          h('span', { class: 'chev', html: icon('chevron-down') }), h('span', { class: 'nm' }, k), h('em', {}, String(countFiles(c)))),
        kids)
      into.append(dir)
      if (open) draw(c, kids)
    }
    for (const d of n.files.sort((a, b) => cmp(a.name, b.name))) {
      into.append(h('button', { class: `row-item${ws.current?.key === d.key ? ' active' : ''}`, 'data-key': d.key, title: d.rel, onclick: () => actions.openDoc(d) },
        h('span', { html: icon('file') }), h('span', { class: 'nm' }, d.name.replace(/\.(md|markdown|mdown|mkd|mdx)$/i, ''))))
    }
  }
  draw(root, host)
}

/** Highlight the open document in the tree (opening any collapsed folders above it). */
export function markActive() {
  const f = ws.folder
  const cur = ws.current
  if (!f || !cur || cur.folder !== f.name) return $$('#panelFiles .row-item.active').forEach((e) => e.classList.remove('active'))
  const parts = cur.rel.split('/').slice(0, -1)
  let changed = false
  for (let i = 1; i <= parts.length; i++) changed = closed.delete(parts.slice(0, i).join('/')) || changed
  const tree = $('#panelFiles .tree')
  if (changed && tree) drawTree(tree)
  $$('#panelFiles .row-item[data-key]').forEach((e) => e.classList.toggle('active', e.dataset.key === cur.key))
  const a = $('#panelFiles .row-item.active')
  if (a && !$('#panelFiles').hidden) a.scrollIntoView({ block: 'nearest' })
}

/* ---------------------------------------------------------------- outline */
export function renderOutline(list) {
  headings = list
  const p = $('#panelOutline')
  p.replaceChildren()
  if (!list.length) {
    p.append(h('div', { class: 'empty' }, 'Open a document to see its outline.'))
    return
  }
  p.append(
    h('div', { class: 'ptools' },
      h('button', { class: 'btn', onclick: collapseAll }, h('span', { html: icon('collapse') }), 'Collapse all'),
      h('button', { class: 'btn', onclick: expandAll }, h('span', { html: icon('expand') }), 'Expand all')),
  )
  for (const hd of list) {
    if (hd.level > 4) continue
    const hue = hd.el.closest('[data-hue]')?.dataset.hue
    p.append(h('button', { class: `row-item l${hd.level}`, 'data-id': hd.id, 'data-hue': hue, onclick: () => { goto(hd.el); if (matchMedia('(max-width:820px)').matches) actions.closeMobile() } }, h('span', { class: 'nm' }, hd.text)))
  }
}
export function setActiveHeading(id) {
  let el = null
  for (const b of $$('#panelOutline .row-item')) {
    const on = b.dataset.id === id
    b.classList.toggle('active', on)
    if (on) el = b
  }
  if (el && !$('#panelOutline').hidden) el.scrollIntoView({ block: 'nearest' })
}
export const outlineHeadings = () => headings

/* ---------------------------------------------------------------- marks */
export function renderMarks() {
  const marks = getMarks()
  const badge = $('#marksCount')
  badge.hidden = !marks.length
  badge.textContent = String(marks.length)
  const p = $('#panelMarks')
  p.replaceChildren()
  if (!marks.length) {
    p.append(h('div', { class: 'empty' }, h('div', {}, h('b', {}, 'No highlights yet.'), ' Select any text in the document to highlight it. Highlights are saved on this device.')))
    return
  }
  const name = () => ws.current?.name || 'document'
  p.append(h('div', { class: 'ptools wrap' },
    h('button', { class: 'btn primary', title: 'Quotes and notes, formatted as a reply', onclick: () => copyFeedback(name()) }, h('span', { html: icon('clipboard') }), 'Copy feedback'),
    h('button', { class: 'btn', onclick: () => copyMarks(name()) }, h('span', { html: icon('copy') }), 'Markdown'),
    h('button', { class: 'btn icon sm', title: 'Clear all', 'aria-label': 'Clear all highlights', onclick: clearMarks, html: icon('trash') })))
  for (const m of marks) {
    const i = h('i')
    i.style.background = HEX[m.c]
    p.append(h('div', { class: `mark-row${m.orphan ? ' orphan' : ''}` },
      h('button', { class: 'mark-item', onclick: () => jumpTo(m.id) }, i,
        h('span', {}, m.t.length > 140 ? `${m.t.slice(0, 140)}…` : m.t,
          m.note ? h('small', { class: 'note' }, m.note) : null,
          m.orphan ? h('small', {}, 'Not found in this version') : null)),
      h('button', { class: 'mark-x', title: 'Remove', 'aria-label': 'Remove highlight', onclick: () => removeMark(m.id) }, '×')))
  }
}
