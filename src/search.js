// Find in document. Uses the CSS Custom Highlight API (no DOM mutation, so it never disturbs user highlights);
// falls back to the native selection where the API is missing.
import { doc, reveal } from './reader.js'
import { findRanges } from './find-core.js'

const bar = document.getElementById('findbar')
const input = document.getElementById('findInput')
const count = document.getElementById('findCount')
const supported = typeof CSS !== 'undefined' && 'highlights' in CSS && typeof Highlight !== 'undefined'
const LIMIT = 3000
let ranges = []
let idx = -1

function clear() {
  ranges = []
  idx = -1
  count.textContent = ''
  if (supported) { CSS.highlights.delete('find'); CSS.highlights.delete('find-current') }
}

export function run() {
  clear()
  const q = input.value.trim()
  if (!q) return
  ranges = findRanges(doc, q, LIMIT)
  if (supported && ranges.length) CSS.highlights.set('find', new Highlight(...ranges))
  go(0)
}

function go(i) {
  if (!ranges.length) { count.textContent = input.value.trim() ? 'No results' : ''; return }
  idx = (i + ranges.length) % ranges.length
  const r = ranges[idx]
  const host = r.startContainer.parentElement
  const wasHidden = !!host.closest('.sec.collapsed')
  reveal(host, true)
  if (supported) CSS.highlights.set('find-current', new Highlight(r))
  else { const s = getSelection(); s.removeAllRanges(); s.addRange(r) }
  count.textContent = `${idx + 1} of ${ranges.length}${ranges.length >= LIMIT ? '+' : ''}`
  setTimeout(() => {
    const rect = r.getBoundingClientRect()
    scrollTo({ top: scrollY + rect.top - innerHeight * 0.35, behavior: 'smooth' })
  }, wasHidden ? 320 : 0) // wait for the section to finish opening
}

export function openFind(query) {
  if (typeof query === 'string') input.value = query
  bar.hidden = false
  input.focus()
  input.select()
  if (input.value) run()
}
export function closeFind() {
  bar.hidden = true
  clear()
}
export const isFindOpen = () => !bar.hidden

export function initFind() {
  input.addEventListener('input', run)
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); go(idx + (e.shiftKey ? -1 : 1)) }
    if (e.key === 'Escape') { closeFind(); e.stopPropagation() }
  })
  document.getElementById('findNext').onclick = () => go(idx + 1)
  document.getElementById('findPrev').onclick = () => go(idx - 1)
  document.getElementById('findClose').onclick = closeFind
}
/** Re-run after the document changed (live reload) while the bar is open. */
export const refreshFind = () => { if (!bar.hidden && input.value) run() }
