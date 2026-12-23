// ⌘K command palette: commands, files in the open folder, and headings in the open document, with fuzzy matching.
import { icon } from './icons.js'
import { h } from './util.js'

const dlg = document.getElementById('palette')
const input = document.getElementById('palInput')
const list = document.getElementById('palList')
let all = []
let shown = []
let sel = 0

/** Subsequence score; substring hits rank higher, earlier hits higher still. 0 = no match. */
export function score(q, text) {
  q = q.toLowerCase()
  text = text.toLowerCase()
  if (!q) return 1
  const i = text.indexOf(q)
  if (i >= 0) return 1000 - i
  let qi = 0
  let s = 0
  for (let j = 0; j < text.length && qi < q.length; j++) if (text[j] === q[qi]) { qi++; s++ }
  return qi === q.length ? s : 0
}

function draw() {
  const q = input.value.trim()
  let items = all.map((it) => ({ it, s: score(q, `${it.title} ${it.kw || ''}`) })).filter((x) => x.s > 0)
  if (q) items.sort((a, b) => b.s - a.s)
  else {
    // no query: all commands, but cap the long lists
    const seen = {}
    items = items.filter(({ it }) => (seen[it.group] = (seen[it.group] || 0) + 1) <= (it.group === 'Command' ? 99 : 8))
  }
  items = items.slice(0, 60)
  shown = items.map((x) => x.it)
  sel = Math.min(sel, Math.max(0, shown.length - 1))
  list.replaceChildren()
  if (!shown.length) { list.append(h('div', { class: 'pal-none' }, 'Nothing matches.')); return }
  let group = ''
  shown.forEach((it, i) => {
    if (!q && it.group !== group) { group = it.group; list.append(h('div', { class: 'pal-group' }, group === 'Command' ? 'Commands' : group === 'File' ? 'Files' : 'Headings')) }
    list.append(h('button', { class: 'pal-item', role: 'option', 'aria-selected': String(i === sel), onclick: () => run(i), onmousemove: () => { if (sel !== i) { sel = i; mark() } } },
      h('span', { html: icon(it.icon || 'hash') }), h('span', {}, it.title), it.hint ? h('small', {}, it.hint) : null))
  })
}
function mark() {
  [...list.querySelectorAll('.pal-item')].forEach((e, i) => e.setAttribute('aria-selected', String(i === sel)))
  list.querySelectorAll('.pal-item')[sel]?.scrollIntoView({ block: 'nearest' })
}
function run(i) {
  const it = shown[i]
  if (!it) return
  dlg.close()
  setTimeout(it.run, 30)
}

export function openPalette(items) {
  all = items
  input.value = ''
  sel = 0
  draw()
  if (!dlg.open) dlg.showModal()
  input.focus()
}

export function initPalette() {
  input.addEventListener('input', () => { sel = 0; draw() })
  input.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); sel = (sel + 1) % Math.max(1, shown.length); mark() }
    else if (e.key === 'ArrowUp') { e.preventDefault(); sel = (sel - 1 + shown.length) % Math.max(1, shown.length); mark() }
    else if (e.key === 'Enter') { e.preventDefault(); run(sel) }
  })
  dlg.addEventListener('click', (e) => { if (e.target === dlg) dlg.close() }) // backdrop click
}
