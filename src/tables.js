// Sortable tables and "copy table" (tab-separated, which pastes straight into spreadsheets).
import { icon } from './icons.js'
import { copyText, h, toast } from './util.js'

const NUM = /^[+\-−]?[$€£₹¥]?\s*\d[\d,]*(\.\d+)?\s*(%|[a-z]{0,4})$/i
const asNumber = (s) => (NUM.test(s) ? parseFloat(s.replace(/−/g, '-').replace(/[^\d.\-]/g, '')) : null)

/** Numbers sort numerically (ignoring %, currency and units); everything else naturally; blanks last. */
export function compareCells(a, b) {
  a = a.trim()
  b = b.trim()
  if (!a || !b) return !a && !b ? 0 : !a ? 1 : -1
  const x = asNumber(a)
  const y = asNumber(b)
  if (x !== null && y !== null) return x - y
  return a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' })
}

export const toTSV = (table) => [...table.rows].map((r) => [...r.cells].map((c) => c.textContent.replace(/\s+/g, ' ').trim()).join('\t')).join('\n')

export function enhanceTable(table) {
  const wrap = h('div', { class: 'tbl-wrap' })
  const scroll = h('div', { class: 'tbl' })
  table.replaceWith(wrap)
  scroll.append(table)
  wrap.append(h('button', {
    class: 'tbl-copy', type: 'button', title: 'Copy table (for spreadsheets)', 'aria-label': 'Copy table', html: icon('copy'),
    onclick: async () => { await copyText(toTSV(table)); toast('Table copied') },
  }), scroll)

  const body = table.tBodies[0]
  const head = table.tHead?.rows[0]
  if (!head || !body || body.rows.length < 2) return
  const original = [...body.rows]
  let state = { col: -1, dir: 0 }
  ;[...head.cells].forEach((th, col) => {
    th.tabIndex = 0
    th.classList.add('sortable')
    th.title = 'Sort'
    const sort = () => {
      state = { col, dir: state.col !== col ? 1 : state.dir === 1 ? -1 : 0 } // ascending → descending → original
      const rows = [...original]
      const text = (r) => r.cells[col]?.textContent || ''
      if (state.dir) rows.sort((p, q) => (text(p).trim() && text(q).trim() ? state.dir : 1) * compareCells(text(p), text(q)))
      body.append(...rows)
      for (const c of head.cells) c.removeAttribute('aria-sort')
      if (state.dir) th.setAttribute('aria-sort', state.dir === 1 ? 'ascending' : 'descending')
    }
    th.addEventListener('click', (e) => { if (!e.target.closest('a') && getSelection().isCollapsed) sort() })
    th.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); sort() } })
  })
}
