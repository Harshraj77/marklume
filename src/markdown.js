// Markdown → sanitised HTML. Pure function of its input, no DOM state other than DOMPurify's.
import MarkdownIt from 'markdown-it'
import footnote from 'markdown-it-footnote'
import taskLists from 'markdown-it-task-lists'
import mark from 'markdown-it-mark'
import sub from 'markdown-it-sub'
import sup from 'markdown-it-sup'
import deflist from 'markdown-it-deflist'
import hljs from 'highlight.js/lib/common'
import DOMPurify from 'dompurify'
import math from './math-plugin.js'

const md = new MarkdownIt({ html: true, linkify: true, typographer: false, breaks: false })
  .use(footnote)
  .use(taskLists, { enabled: false, label: false })
  .use(mark)
  .use(sub)
  .use(sup)
  .use(deflist)
  .use(math)

const esc = md.utils.escapeHtml

// Remember which source line each heading starts on, so a section can be copied back out as Markdown.
md.core.ruler.push('heading_lines', (state) => {
  for (const t of state.tokens) if (t.type === 'heading_open' && t.map) t.attrSet('data-line', String(t.map[0] + (state.env.lineOffset || 0)))
})

// Fenced code: syntax-highlight with highlight.js; ```mermaid becomes a diagram placeholder (drawn lazily by rich.js).
md.renderer.rules.fence = (tokens, idx) => {
  const t = tokens[idx]
  const lang = t.info.trim().split(/\s+/)[0].toLowerCase()
  // The source is URL-encoded: DOMPurify drops attribute values containing `-->`, which Mermaid sources are full of.
  if (lang === 'mermaid') return `<figure class="diagram" data-src="${encodeURIComponent(t.content)}"></figure>\n`
  let body
  try {
    body = lang && hljs.getLanguage(lang) ? hljs.highlight(t.content, { language: lang, ignoreIllegals: true }).value : esc(t.content)
  } catch {
    body = esc(t.content)
  }
  return `<pre data-lang="${esc(lang)}"><code class="hljs${lang ? ' language-' + esc(lang) : ''}">${body}</code></pre>\n`
}

// ---- sanitiser ------------------------------------------------------------------------------------------------
// Documents can come from anywhere (this is a public web app), so everything is sanitised before it touches the DOM.
const PURIFY = {
  USE_PROFILES: { html: true },
  FORBID_TAGS: ['style', 'form', 'button', 'select', 'textarea', 'link', 'meta', 'base', 'iframe', 'object', 'embed', 'video', 'audio', 'source', 'track', 'picture'],
  FORBID_ATTR: ['style', 'srcset', 'formaction', 'background', 'poster', 'ping'],
  SANITIZE_NAMED_PROPS: true, // user ids become `user-content-*`, so they can't clobber the app's own ids / globals
}
let allowRemote = false
DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  // Image URLs are moved aside here, while the node is still inert, so nothing is requested behind the reader's back:
  // relative paths are resolved from the open folder, remote ones wait for permission.
  if (node.tagName === 'IMG' && node.hasAttribute('src')) {
    const src = node.getAttribute('src').trim()
    if (!/^(data:|blob:)/i.test(src)) {
      const remote = /^([a-z][a-z\d+.-]*:|[\\/]{2})/i.test(src)
      if (!remote) { node.setAttribute('data-rel', src); node.removeAttribute('src') }
      else if (!allowRemote) { node.setAttribute('data-remote', src); node.removeAttribute('src') }
    }
    node.setAttribute('loading', 'lazy')
  }
  if (node.tagName === 'A' && node.hasAttribute('href')) node.setAttribute('rel', 'noopener noreferrer')
  if (node.tagName === 'INPUT') {
    if (node.getAttribute('type') !== 'checkbox') node.remove()
    else node.setAttribute('disabled', '')
  }
})

const FRONT = /^---[ \t]*\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/

/** Split simple YAML front matter off the top of a document. Only top-level `key: value` pairs are shown as chips. */
export function parseFrontMatter(src) {
  const m = FRONT.exec(src)
  if (!m) return { meta: [], body: src }
  const meta = []
  for (const line of m[1].split(/\r?\n/)) {
    if (/^[\s\-#]/.test(line)) continue
    const i = line.indexOf(':')
    if (i < 1) continue
    const k = line.slice(0, i).trim()
    const v = line.slice(i + 1).trim().replace(/^["']|["']$/g, '')
    if (k && v) meta.push([k, v])
  }
  return { meta, body: src.slice(m[0].length) }
}

export function renderMarkdown(src, { remoteImages = false } = {}) {
  const { meta, body } = parseFrontMatter(src)
  const lineOffset = src.slice(0, src.length - body.length).split('\n').length - 1
  allowRemote = remoteImages
  const html = DOMPurify.sanitize(md.render(body, { lineOffset }), PURIFY)
  return { html, meta }
}
