// Turns sanitised HTML into the reading experience: collapsible sections, callouts, code blocks, tables, stats.
import { copyText, toast } from './util.js'
import { icon } from './icons.js'
import { enhanceTable } from './tables.js'
import { sectionSource } from './section-source.js'

const $$ = (s, r = document) => [...r.querySelectorAll(s)]
export const doc = document.getElementById('doc')

const ACCENTS = ['--a1', '--a2', '--a3', '--a4', '--a5']

export function slugify(t) {
  return t.toLowerCase().trim().replace(/[^\p{L}\p{N}\s_-]/gu, '').replace(/\s+/g, '-') || 'section'
}

/** Mount a rendered document. Returns the headings (for the outline) and word count. */
let source = ''
export function mount({ html, meta = [], text = '' }) {
  source = text
  doc.innerHTML = html
  const headings = assignIds()
  buildSections(doc)
  decorate()
  const words = doc.textContent.split(/\s+/).filter(Boolean).length
  const stats = document.createElement('div')
  stats.className = 'stats'
  stats.textContent = `${words.toLocaleString()} words · ${Math.max(1, Math.round(words / 220))} min read · ${headings.length} section${headings.length === 1 ? '' : 's'}`
  const h1 = doc.querySelector('h1')?.textContent.trim().toLowerCase()
  const extras = [chips(meta.filter(([k, v]) => !(k.toLowerCase() === 'title' && v.trim().toLowerCase() === h1))), stats].filter(Boolean)
  const first = doc.querySelector('.sec.l1>.sec-head')
  if (first && first.parentElement === doc.firstElementChild) first.after(...extras)
  else doc.prepend(...extras)
  return { headings: $$('.sec-head', doc).map((el) => ({ el, level: +el.tagName[1], id: el.id, text: el.textContent.trim() })), words }
}

function assignIds() {
  const seen = new Map()
  const hs = $$('h1,h2,h3,h4,h5,h6', doc)
  for (const h of hs) {
    const base = slugify(h.textContent)
    const n = seen.get(base) || 0
    seen.set(base, n + 1)
    h.id = n ? `${base}-${n}` : base
  }
  return hs
}

function buildSections(root) {
  const nodes = [...root.childNodes]
  root.replaceChildren()
  const stack = [{ level: 0, el: root }]
  let hue = 0
  for (const n of nodes) {
    const m = n.nodeType === 1 && /^H([1-6])$/.exec(n.tagName)
    if (m) {
      const lvl = +m[1]
      while (stack[stack.length - 1].level >= lvl) stack.pop()
      const sec = document.createElement('section')
      sec.className = `sec l${lvl}`
      if (lvl === 2) sec.dataset.hue = String(hue++ % 5) // each top-level section gets its own colour
      const body = document.createElement('div')
      body.className = 'sec-body'
      const inner = document.createElement('div')
      inner.className = 'sec-inner'
      body.appendChild(inner)
      n.classList.add('sec-head')
      sec.append(n, body)
      stack[stack.length - 1].el.appendChild(sec)
      stack.push({ level: lvl, el: inner })
    } else stack[stack.length - 1].el.appendChild(n)
  }
}

function decorate() {
  // GitHub / Obsidian style callouts:  > [!NOTE] optional title
  for (const bq of $$('#doc blockquote')) {
    const p = bq.firstElementChild
    const first = p?.tagName === 'P' && p.firstChild
    if (!first || first.nodeType !== 3) continue
    const m = /^\s*\[!(\w+)\][^\S\n]*([^\n]*)\n?/.exec(first.nodeValue)
    if (!m) continue
    const type = m[1].toLowerCase()
    first.nodeValue = first.nodeValue.slice(m[0].length)
    if (!p.textContent.trim() && !p.querySelector('*')) p.remove()
    bq.classList.add('callout', type)
    const title = document.createElement('div')
    title.className = 'callout-title'
    title.textContent = m[2].trim() || m[1][0].toUpperCase() + m[1].slice(1).toLowerCase()
    bq.prepend(title)
  }

  // code blocks: header with language + copy button
  for (const pre of $$('#doc pre')) {
    const wrap = document.createElement('div')
    wrap.className = 'codeblock'
    const head = document.createElement('div')
    head.className = 'codehead'
    head.innerHTML = '<span class="dots"><i></i><i></i><i></i></span><span class="lang"></span><button class="copy" type="button">Copy</button>'
    head.querySelector('.lang').textContent = pre.dataset.lang || 'text'
    pre.replaceWith(wrap)
    wrap.append(head, pre)
  }

  $$('#doc table').forEach(enhanceTable)

  for (const img of $$('#doc img[data-remote]')) {
    img.classList.add('remote')
    img.alt ||= 'Remote image'
    img.title = `Remote image blocked. Click to load from ${img.dataset.remote}`
  }

  // section controls are icon-only, so they never appear in the document's text
  for (const head of $$('#doc .sec-head')) {
    head.prepend(control('fold', 'chevron-down', 'Toggle section'))
    head.querySelector('.fold').setAttribute('aria-expanded', 'true')
    if (head.dataset.line !== undefined && source) head.append(control('grab', 'copy', 'Copy this section as Markdown'))
  }
}

function control(cls, ic, label) {
  const b = document.createElement('button')
  b.type = 'button'
  b.className = cls
  b.title = label
  b.setAttribute('aria-label', label)
  b.innerHTML = icon(ic)
  return b
}

function copySection(head) {
  const heads = $$('.sec-head', doc).filter((x) => x.dataset.line !== undefined)
  const next = heads.slice(heads.indexOf(head) + 1).find((x) => +x.tagName[1] <= +head.tagName[1])
  copyText(sectionSource(source, +head.dataset.line, next ? +next.dataset.line : undefined))
  toast('Section copied as Markdown')
}

function chips(meta) {
  if (!meta.length) return null
  const d = document.createElement('div')
  d.className = 'meta'
  meta.forEach(([k, v], i) => {
    const c = document.createElement('span')
    c.className = 'chip'
    c.style.setProperty('--c', `var(${ACCENTS[i % 5]})`)
    const b = document.createElement('b')
    b.textContent = k
    c.append(b, document.createTextNode(v))
    d.appendChild(c)
  })
  return d
}

/* ---- collapsing ---- */
export function setCollapsed(sec, v) {
  sec.classList.toggle('collapsed', v)
  sec.querySelector(':scope>.sec-head>.fold')?.setAttribute('aria-expanded', String(!v))
}
export const sections = () => $$('.sec', doc)
export const collapsedState = () => $$('.sec-head', doc).map((h) => h.parentElement.classList.contains('collapsed'))
export function restoreCollapsed(state) {
  $$('.sec-head', doc).forEach((h, i) => state[i] && setCollapsed(h.parentElement, true))
}
/** Expand every ancestor section so that `el` is visible. */
export function reveal(el, self = false) {
  let s = el.closest('.sec')
  if (!self && s && s.firstElementChild === el) s = s.parentElement.closest('.sec')
  for (; s; s = s.parentElement.closest('.sec')) setCollapsed(s, false)
}
export function collapseAll() {
  const lv = (s) => +s.className.match(/l(\d)/)[1]
  const secs = sections()
  secs.forEach((s) => setCollapsed(s, false))
  const rest = secs.filter((s) => lv(s) > 1)
  const pool = rest.length ? rest : secs
  const min = Math.min(...pool.map(lv))
  secs.filter((s) => lv(s) === min).forEach((s) => setCollapsed(s, true))
}
export const expandAll = () => sections().forEach((s) => setCollapsed(s, false))

export function goto(el) {
  reveal(el)
  setTimeout(() => {
    el.scrollIntoView({ behavior: 'smooth', block: 'start' })
    if (el.classList.contains('sec-head')) {
      el.classList.remove('flash')
      void el.offsetWidth
      el.classList.add('flash')
    }
  }, 60)
}

/** Resolve an in-page `#anchor` (user ids are namespaced by the sanitiser, footnotes included). */
export function findAnchor(id) {
  return doc.querySelector(`[id="${CSS.escape(id)}"]`) || doc.querySelector(`[id="user-content-${CSS.escape(id)}"]`) ||
    $$('.sec-head', doc).find((h) => slugify(h.textContent) === slugify(id))
}

/* ---- delegated clicks inside the document ---- */
let clickTimer = null
export function wireDocClicks({ onLink, onImage }) {
  doc.addEventListener('click', (e) => {
    const copy = e.target.closest('.copy')
    if (copy) {
      copyText(copy.closest('.codeblock').querySelector('pre').innerText)
      copy.textContent = 'Copied ✓'
      setTimeout(() => (copy.textContent = 'Copy'), 1400)
      return
    }
    const fold = e.target.closest('.fold')
    if (fold) { const sec = fold.closest('.sec'); setCollapsed(sec, !sec.classList.contains('collapsed')); return }
    const grab = e.target.closest('.grab')
    if (grab) { copySection(grab.closest('.sec-head')); return }
    const a = e.target.closest('a')
    if (a) { onLink(e, a); return }
    const blocked = e.target.closest('img[data-remote]')
    if (blocked) {
      blocked.src = blocked.dataset.remote
      blocked.removeAttribute('data-remote')
      blocked.removeAttribute('title')
      blocked.classList.remove('remote')
      return
    }
    const fig = e.target.closest('figure.diagram:not(.err)')
    const img = e.target.closest('img')
    if (fig || img) { const i = fig?.querySelector('img') || img; if (i?.src) onImage(i, !!fig); return }
    if (e.target.closest('mark.hl,th.sortable') && (getSelection().isCollapsed || e.target.closest('th'))) return
    const head = e.target.closest('.sec-head')
    if (head && getSelection().isCollapsed) {
      clearTimeout(clickTimer)
      clickTimer = setTimeout(() => setCollapsed(head.parentElement, !head.parentElement.classList.contains('collapsed')), 210) // dblclick selects the word instead
    }
  })
  doc.addEventListener('dblclick', () => clearTimeout(clickTimer))
}
