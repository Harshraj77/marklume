// User highlights and notes: select text → pick a colour. Stored per document in IndexedDB as text offsets plus the
// highlighted text and its surroundings, so a highlight can be re-anchored after the file is edited.
import { kvDel, kvGet, kvSet } from './storage.js'
import { locate, makeAnchor } from './anchor.js'
import { doc, reveal } from './reader.js'
import { emit } from './state.js'
import { copyText, h as el, toast } from './util.js'

const $$ = (s, r = document) => [...r.querySelectorAll(s)]
export const COLORS = ['yellow', 'green', 'pink', 'blue', 'orange']
export const HEX = { yellow: '#facc15', green: '#34d399', pink: '#f472b6', blue: '#38bdf8', orange: '#fb923c' }
const bar = document.getElementById('hlbar')
// whitespace directly inside these elements is layout, not text: never wrap it in <mark>
const STRUCTURAL = 'article,section,div.sec-body,div.sec-inner,table,thead,tbody,tr,ul,ol,dl'
let key = null
let items = []

export const getMarks = () => [...items].sort((a, b) => a.s - b.s)

export async function loadHighlights(k) {
  const list = (await kvGet('hl:' + k)) || []
  key = k
  items = list
}
export function resetHighlights() { key = null; items = []; emit('marks') }

/** Wrap every stored highlight in <mark>. Run after math/diagrams are rendered: offsets are measured on the final text. */
export function applyHighlights() {
  items.forEach((h) => unwrap(h.id))
  const full = doc.textContent
  for (const h of items) {
    const at = locate(full, h)
    // A highlight whose text is gone is kept (flagged), never deleted: the text may come back, or be another file.
    h.orphan = !at
    if (at) Object.assign(h, at)
  }
  items.filter((h) => !h.orphan).forEach(wrapRange)
  emit('marks')
}

function persist() {
  if (items.length) kvSet('hl:' + key, items.map(({ orphan, ...h }) => h))
  else kvDel('hl:' + key)
  emit('marks')
}

const offsetOf = (node, off) => {
  const r = document.createRange()
  r.selectNodeContents(doc)
  r.setEnd(node, off)
  return r.toString().length
}

function wrapRange(h) {
  const w = document.createTreeWalker(doc, NodeFilter.SHOW_TEXT)
  const parts = []
  let pos = 0
  let n
  while ((n = w.nextNode())) {
    const len = n.nodeValue.length
    const s = Math.max(h.s, pos)
    const e = Math.min(h.e, pos + len)
    if (s < e && !(!n.nodeValue.trim() && n.parentElement.matches(STRUCTURAL))) parts.push([n, s - pos, e - pos])
    pos += len
    if (pos >= h.e) break
  }
  for (const [n2, s, e] of parts) {
    const r = document.createRange()
    r.setStart(n2, s)
    r.setEnd(n2, e)
    const m = document.createElement('mark')
    m.className = `hl ${h.c}${h.note ? ' noted' : ''}`
    m.dataset.id = h.id
    if (h.note) m.title = h.note
    r.surroundContents(m)
  }
}

function unwrap(id) {
  $$(`mark.hl[data-id="${CSS.escape(id)}"]`, doc).forEach((m) => {
    const p = m.parentNode
    while (m.firstChild) p.insertBefore(m.firstChild, m)
    p.removeChild(m)
    p.normalize()
  })
}

/** Highlight the current selection. Returns the new highlight, or null if nothing highlightable is selected. */
export function highlightSelection(color) {
  const sel = getSelection()
  if (!key || sel.isCollapsed || !sel.rangeCount) return null
  const r = sel.getRangeAt(0)
  if (!doc.contains(r.commonAncestorContainer)) return null
  const anchor = makeAnchor(doc.textContent, offsetOf(r.startContainer, r.startOffset), offsetOf(r.endContainer, r.endOffset))
  if (!anchor.t.trim()) return null
  const h = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), ...anchor, c: color }
  sel.removeAllRanges()
  items.push(h)
  wrapRange(h)
  persist()
  hideBar()
  $$(`mark.hl[data-id="${h.id}"]`).forEach((m) => {
    m.classList.add('new')
    setTimeout(() => m.classList.remove('new'), 700)
  })
  return h
}

const keepSelection = (e) => e.preventDefault()
const barButton = (label, onclick, cls = 'neutral') => el('button', { type: 'button', class: cls, onmousedown: keepSelection, onclick }, label)

function place(rect) {
  bar.hidden = false
  const bw = bar.offsetWidth
  bar.style.left = `${Math.max(8, Math.min(innerWidth - bw - 8, rect.left + rect.width / 2 - bw / 2))}px`
  bar.style.top = `${Math.max(64, rect.top - bar.offsetHeight - 10)}px`
}

function editNote(item, rect) {
  const box = el('textarea', { rows: 3, placeholder: 'Your note (⌘↵ to save)', 'aria-label': 'Note' })
  box.value = item.note || ''
  const save = () => {
    item.note = box.value.trim() || undefined
    $$(`mark.hl[data-id="${item.id}"]`).forEach((m) => {
      m.classList.toggle('noted', !!item.note)
      m.title = item.note || ''
    })
    persist()
    hideBar()
  }
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); save() }
    if (e.key === 'Escape') { e.stopPropagation(); hideBar() }
  })
  bar.replaceChildren(el('div', { class: 'note-edit' }, box, el('div', {}, barButton('Cancel', hideBar), barButton('Save note', save, 'go'))))
  place(rect)
  box.focus()
}

function showBar(rect, id) {
  const item = id && items.find((x) => x.id === id)
  bar.replaceChildren()
  COLORS.forEach((c, i) => {
    const b = el('button', { type: 'button', class: 'sw', title: `${c} (${i + 1})`, 'aria-label': `Highlight ${c}`, onmousedown: keepSelection })
    b.style.background = HEX[c]
    b.onclick = () => {
      if (item) {
        item.c = c
        $$(`mark.hl[data-id="${id}"]`).forEach((m) => m.classList.remove(...COLORS))
        $$(`mark.hl[data-id="${id}"]`).forEach((m) => m.classList.add(c))
        persist()
        hideBar()
      } else highlightSelection(c)
    }
    bar.appendChild(b)
  })
  if (item) {
    bar.append(barButton(item.note ? 'Edit note' : 'Add note', () => editNote(item, rect)), barButton('Remove', () => { removeMark(id); hideBar() }, ''))
  } else {
    bar.append(
      barButton('Note', () => { const h = highlightSelection('yellow'); if (h) editNote(h, rect) }),
      barButton('Copy', () => { copyText(getSelection().toString()); hideBar() }),
    )
  }
  place(rect)
}
export const hideBar = () => { bar.hidden = true }

export function initHighlights() {
  const afterSelect = (e) => setTimeout(() => {
    const sel = getSelection()
    if (!sel.isCollapsed && doc.contains(sel.anchorNode) && sel.toString().trim() && !e.target.closest?.('.sec-head,.codehead,.welcome')) showBar(sel.getRangeAt(0).getBoundingClientRect(), null)
    else if (!e.target.closest?.('mark.hl')) hideBar()
  }, 20)
  doc.addEventListener('pointerup', afterSelect)
  doc.addEventListener('keyup', (e) => { if (e.shiftKey) afterSelect(e) })
  doc.addEventListener('click', (e) => {
    const mk = e.target.closest('mark.hl')
    if (mk && getSelection().isCollapsed) showBar(mk.getBoundingClientRect(), mk.dataset.id)
  })
  addEventListener('pointerdown', (e) => { if (!e.target.closest('#hlbar')) hideBar() })
}

export function removeMark(id) {
  unwrap(id)
  items = items.filter((h) => h.id !== id)
  persist()
}

export function jumpTo(id) {
  const m = doc.querySelector(`mark.hl[data-id="${CSS.escape(id)}"]`)
  if (!m) return toast('That text is not in this version of the document')
  reveal(m, true)
  setTimeout(() => m.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60)
}

/** Heading of the section a highlight sits in (for exports). */
const sectionOf = (id) => doc.querySelector(`mark.hl[data-id="${id}"]`)?.closest('.sec')?.firstElementChild?.textContent.trim() || ''
const oneLine = (s) => s.replace(/\s+/g, ' ').trim()

export function marksToMarkdown(title, marks = getMarks()) {
  const lines = marks.map((h) => `- ${oneLine(h.t)}${h.note ? `\n  - Note: ${oneLine(h.note)}` : ''}`)
  return `# Highlights from ${title}\n\n${lines.join('\n')}\n`
}

/** Highlights and notes formatted as a reply you can paste back to whoever (or whatever) wrote the report. */
export function marksToFeedback(title, marks = getMarks(), section = sectionOf) {
  const blocks = marks.map((h) => {
    const where = section(h.id)
    const quote = h.t.trim().split(/\n+/).map((l) => `> ${l.trim()}`).join('\n')
    return `${where ? `**${where}**\n` : ''}${quote}\n\n${h.note || '(highlighted)'}`
  })
  return `Feedback on ${title}:\n\n${blocks.join('\n\n---\n\n')}\n`
}

async function copyAs(build, done) {
  if (!items.length) return toast('No highlights yet')
  await copyText(build())
  toast(done)
}
export const copyMarks = (title) => copyAs(() => marksToMarkdown(title), 'Highlights copied as Markdown')
export const copyFeedback = (title) => copyAs(() => marksToFeedback(title), 'Feedback copied, ready to paste')

export function clearMarks() {
  if (!items.length || !confirm('Remove all highlights and notes for this document?')) return
  items.forEach((h) => unwrap(h.id))
  items = []
  persist()
  toast('Highlights cleared')
}
