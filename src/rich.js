// Math (KaTeX) and diagrams (Mermaid). Both libraries are loaded on demand, only if the open document needs them.
import { toast } from './util.js'
import { hexToRgb } from './color.js'
import { get } from './state.js'

const $$ = (s, r = document) => [...r.querySelectorAll(s)]
const root = () => document.getElementById('doc')

/* ---------------------------------------------------------------- math */
let katexP
const loadKatex = () => (katexP ??= Promise.all([import('katex'), import('katex/dist/katex.min.css')]).then(([m]) => m.default).catch((e) => { katexP = null; throw e }))

export async function renderMath() {
  const nodes = $$('.math[data-tex]:not([data-done])', root())
  if (!nodes.length) return
  const katex = await loadKatex()
  for (const el of nodes) {
    el.dataset.done = '1'
    try {
      katex.render(el.dataset.tex, el, { displayMode: el.classList.contains('display'), throwOnError: true, output: 'html', strict: 'ignore', trust: false })
    } catch (e) {
      el.classList.add('err') // keep the raw TeX visible; the message is in the tooltip
      el.title = String(e.message || e).replace(/^KaTeX parse error: /, '')
    }
  }
}

/* ---------------------------------------------------------------- diagrams */
const mix = (a, b, t) => {
  const A = hexToRgb(a), B = hexToRgb(b)
  return '#' + A.map((v, i) => Math.round(v * (1 - t) + B[i] * t).toString(16).padStart(2, '0')).join('')
}

/** Mermaid theme derived from the live CSS variables, so diagrams match whichever theme is active. */
export function mermaidConfig() {
  const cs = getComputedStyle(document.documentElement)
  const v = (n) => cs.getPropertyValue(n).trim()
  const panel = v('--panel'), fg = v('--fg')
  const a = [1, 2, 3, 4, 5].map((i) => v('--a' + i))
  const dark = document.documentElement.dataset.mode === 'dark'
  const line = mix(fg, panel, 0.35)
  const tint = (c, t = 0.22) => mix(panel, c, t)
  return {
    startOnLoad: false, theme: 'base', securityLevel: 'strict', suppressErrorRendering: true,
    fontFamily: '"Inter Variable",system-ui,-apple-system,"Segoe UI",sans-serif',
    flowchart: { curve: 'basis', padding: 14 },
    themeVariables: {
      darkMode: dark, background: panel, fontSize: '15px', textColor: fg,
      primaryColor: tint(a[0], 0.28), primaryTextColor: fg, primaryBorderColor: a[0],
      secondaryColor: tint(a[1], 0.26), secondaryTextColor: fg, secondaryBorderColor: a[1],
      tertiaryColor: tint(a[2], 0.24), tertiaryTextColor: fg, tertiaryBorderColor: a[2],
      lineColor: line, edgeLabelBackground: panel, mainBkg: tint(a[0], 0.28), nodeBorder: a[0], nodeTextColor: fg,
      clusterBkg: mix(panel, a[0], 0.07), clusterBorder: mix(panel, a[0], 0.45), titleColor: fg,
      noteBkgColor: tint(a[3], 0.28), noteTextColor: fg, noteBorderColor: a[3],
      actorBkg: tint(a[0], 0.28), actorBorder: a[0], actorTextColor: fg, actorLineColor: line,
      signalColor: fg, signalTextColor: fg, labelBoxBkgColor: tint(a[1], 0.26), labelBoxBorderColor: a[1], labelTextColor: fg,
      loopTextColor: fg, activationBkgColor: tint(a[2], 0.3), activationBorderColor: a[2], sequenceNumberColor: panel,
      pie1: a[0], pie2: a[1], pie3: a[2], pie4: a[3], pie5: a[4], pie6: mix(a[0], a[2], 0.5), pie7: mix(a[1], a[4], 0.5),
      pieTitleTextColor: fg, pieSectionTextColor: '#111', pieLegendTextColor: fg, pieStrokeColor: panel, pieOuterStrokeColor: panel,
      taskBkgColor: tint(a[0], 0.45), taskBorderColor: a[0], taskTextColor: fg, taskTextDarkColor: fg, activeTaskBkgColor: tint(a[1], 0.5),
      activeTaskBorderColor: a[1], doneTaskBkgColor: tint(a[2], 0.4), doneTaskBorderColor: a[2], critBkgColor: tint(a[4], 0.45), critBorderColor: a[4],
      gridColor: mix(panel, fg, 0.15), todayLineColor: a[4], sectionBkgColor: mix(panel, a[0], 0.06), altSectionBkgColor: panel,
      classText: fg, relationColor: line, git0: a[0], git1: a[1], git2: a[2], git3: a[3], git4: a[4],
    },
  }
}

/** Decoded diagram source. Remote image references are removed unless remote images are allowed. */
export function diagramSource(encoded, remoteImages = false) {
  let src = String(encoded || '')
  try { src = decodeURIComponent(src) } catch { /* hand-written data-src: use as is */ }
  if (remoteImages) return src
  return src.replace(/((?:\bimg\s*:|\bsrc\s*=|\bhref\s*=)\s*["']?)(?:https?:)?\/\/[^\s"'<>)}]*/gi, '$1')
}

let mermaidP
const loadMermaid = () => (mermaidP ??= import('mermaid').then((m) => m.default).catch((e) => { mermaidP = null; throw e }))
let queue = Promise.resolve()
let seq = 0

/** (Re)draw diagrams that aren't yet drawn in the current theme. Calls are serialised. */
export function renderDiagrams() {
  queue = queue
    .then(async () => {
      const figs = $$('figure.diagram', root())
      const theme = document.documentElement.dataset.theme
      const todo = figs.filter((f) => f.dataset.theme !== theme)
      if (!todo.length) return
      const mermaid = await loadMermaid()
      mermaid.initialize(mermaidConfig())
      for (const f of todo) {
        const id = `dg${++seq}`
        try {
          const src = diagramSource(f.dataset.src, get('remoteImages'))
          let { svg } = await mermaid.render(id, src)
          // Shown as an <img> with explicit size: keeps SVG text out of the page text (highlight offsets stay stable)
          // and guarantees diagram content can never run script.
          const vb = /viewBox="[-\d.]+ [-\d.]+ ([\d.]+) ([\d.]+)"/.exec(svg)
          if (vb) svg = svg.replace(/<svg([^>]*?)>/, (m, at) => `<svg${at.replace(/\s(width|height)="[^"]*"/g, '')} width="${vb[1]}" height="${vb[2]}">`)
          const img = new Image()
          img.alt = 'Diagram'
          img.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
          f.className = 'diagram done'
          f.title = 'Click to enlarge'
          f.replaceChildren(img)
        } catch (e) {
          f.className = 'diagram err done'
          f.title = ''
          const b = Object.assign(document.createElement('b'), { textContent: 'Diagram could not be drawn' })
          const pre = document.createElement('pre')
          pre.textContent = `${String(e.message || e).split('\n').slice(0, 5).join('\n')}\n\n${diagramSource(f.dataset.src, true)}`
          f.replaceChildren(b, pre)
        }
        f.dataset.theme = theme
        document.getElementById('d' + id)?.remove()
      }
    })
    .catch((e) => toast('Diagrams unavailable: ' + e.message))
  return queue
}

export async function renderRich() {
  const jobs = []
  if (root().querySelector('.math[data-tex]')) jobs.push(renderMath().catch((e) => toast('Math unavailable: ' + e.message)))
  if (root().querySelector('figure.diagram')) jobs.push(renderDiagrams())
  await Promise.all(jobs)
}
export const hasDiagrams = () => !!root().querySelector('figure.diagram')
