// Focus mode: dim everything except the section currently being read (and, half-dimmed, its parent headings).
import { doc } from './reader.js'

let cur = null
const secs = () => [...doc.querySelectorAll('.sec')]
const clearMarks = () => doc.querySelectorAll('.sec.cur,.sec.anc').forEach((s) => s.classList.remove('cur', 'anc'))

export function updateFocus(force = false) {
  const on = document.documentElement.classList.contains('focus')
  if (!on) { if (cur || force) { clearMarks(); cur = null } return }
  const line = innerHeight * 0.4
  let next = null
  for (const s of secs()) {
    const r = s.getBoundingClientRect()
    if (r.top <= line) { if (r.bottom > line) next = s } else break // sections are in document order: stop at the first below the line
  }
  if (!next) next = cur && doc.contains(cur) ? cur : doc.querySelector('.sec')
  if (next === cur && !force) return
  clearMarks()
  cur = next
  if (!cur) return
  cur.classList.add('cur')
  for (let a = cur.parentElement.closest('.sec'); a; a = a.parentElement.closest('.sec')) a.classList.add('anc')
}
