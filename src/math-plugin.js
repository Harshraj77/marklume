// markdown-it plugin: TeX math without rendering it.
// Emits placeholders (`.math[data-tex]`); KaTeX is loaded lazily by rich.js only when a document contains math.
//
// Supported:   $inline$   $$display$$   \(inline\)   \[display\]   and fenced-style blocks:
//              $$            \[
//              x^2             x^2
//              $$            \]
// "Smart" dollars: `$5 and $10` is plain text (no whitespace just inside the delimiters, no digit right after the closer).

const isSpace = (c) => c === 0x20 || c === 0x09 || c === 0x0a || Number.isNaN(c)
const isDigit = (c) => c >= 0x30 && c <= 0x39

export default function mathPlugin(md) {
  const esc = md.utils.escapeHtml

  function inline(state, silent) {
    const src = state.src
    const pos = state.pos
    const ch = src.charCodeAt(pos)

    const finish = (tex, display, markup, end) => {
      if (!silent) {
        const t = state.push('math_inline', '', 0)
        t.content = tex.trim()
        t.markup = markup
        t.meta = { display }
      }
      state.pos = end
      return true
    }

    // \( ... \)
    if (ch === 0x5c && src.charCodeAt(pos + 1) === 0x28) {
      const end = src.indexOf('\\)', pos + 2)
      if (end < 0) return false
      const tex = src.slice(pos + 2, end)
      if (!tex.trim() || /\n\s*\n/.test(tex)) return false
      return finish(tex, false, '\\(', end + 2)
    }
    if (ch !== 0x24) return false

    // $$ ... $$ (inline position)
    if (src.charCodeAt(pos + 1) === 0x24) {
      const end = src.indexOf('$$', pos + 2)
      if (end < 0) return false
      const tex = src.slice(pos + 2, end)
      if (!tex.trim() || /\n\s*\n/.test(tex)) return false
      return finish(tex, true, '$$', end + 2)
    }

    // $ ... $
    if (isSpace(src.charCodeAt(pos + 1))) return false
    let end = pos + 1
    while ((end = src.indexOf('$', end)) !== -1) {
      if (src.charCodeAt(end - 1) === 0x5c) { end++; continue } // escaped \$
      break
    }
    if (end < 0 || end === pos + 1) return false
    if (isSpace(src.charCodeAt(end - 1))) return false
    if (isDigit(src.charCodeAt(end + 1))) return false
    const tex = src.slice(pos + 1, end)
    if (/\n\s*\n/.test(tex)) return false
    return finish(tex, false, '$', end + 1)
  }

  function block(state, start, end, silent) {
    if (state.sCount[start] - state.blkIndent >= 4) return false
    const first = state.src.slice(state.bMarks[start] + state.tShift[start], state.eMarks[start])
    let close
    let open
    if (first.startsWith('$$')) { open = '$$'; close = '$$' }
    else if (first.startsWith('\\[')) { open = '\\['; close = '\\]' }
    else return false

    const rest = first.slice(open.length)
    let content
    let line = start
    if (rest.trimEnd().endsWith(close) && rest.trimEnd().length >= close.length && rest.trim() !== close) {
      content = rest.trimEnd().slice(0, -close.length) // single line:  $$ x $$
    } else {
      content = rest
      let found = false
      for (line = start + 1; line < end; line++) {
        const l = state.src.slice(state.bMarks[line] + state.tShift[line], state.eMarks[line])
        if (!l.trim()) return false // a blank line ends the paragraph: this wasn't a block
        if (l.trimEnd().endsWith(close)) { content += '\n' + l.trimEnd().slice(0, -close.length); found = true; break }
        content += '\n' + l
      }
      if (!found) return false
    }
    if (!content.trim()) return false
    if (silent) return true
    state.line = line + 1
    const t = state.push('math_block', '', 0)
    t.block = true
    t.content = content.trim()
    t.markup = open
    t.map = [start, state.line]
    return true
  }

  md.inline.ruler.before('escape', 'math_inline', inline)
  md.block.ruler.before('fence', 'math_block', block, { alt: ['paragraph', 'reference', 'blockquote', 'list'] })

  md.renderer.rules.math_inline = (tokens, i) => {
    const t = tokens[i]
    const d = t.meta.display
    const shown = d ? `\\[${t.content}\\]` : `\\(${t.content}\\)`
    return `<span class="math ${d ? 'display' : 'inline'}" data-tex="${esc(t.content)}">${esc(shown)}</span>`
  }
  md.renderer.rules.math_block = (tokens, i) => {
    const t = tokens[i]
    return `<div class="math display" data-tex="${esc(t.content)}">${esc(`\\[${t.content}\\]`)}</div>\n`
  }
}
