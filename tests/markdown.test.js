import { describe, expect, it } from 'vitest'
import { parseFrontMatter, renderMarkdown } from '../src/markdown.js'

const html = (s) => renderMarkdown(s).html
const dom = (s) => {
  const d = document.createElement('div')
  d.innerHTML = html(s)
  return d
}

describe('math', () => {
  it('renders inline and display placeholders', () => {
    const out = html('Energy $E=mc^2$ here.\n\n$$\n\\int_0^1 x\\,dx\n$$\n')
    expect(out).toContain('class="math inline" data-tex="E=mc^2"')
    expect(out).toContain('class="math display" data-tex="\\int_0^1 x\\,dx"')
  })
  it('supports \\( \\) and \\[ \\]', () => {
    const out = html('Inline \\(a+b\\) and\n\n\\[\nc^2\n\\]\n')
    expect(out).toContain('data-tex="a+b"')
    expect(out).toContain('data-tex="c^2"')
  })
  it('leaves currency alone', () => {
    const out = html('It costs $5 and then $10 more, or $5, $6.')
    expect(out).not.toContain('class="math')
    expect(out).toContain('$5 and then $10')
  })
  it('handles inline $$…$$ inside a sentence', () => {
    expect(html('so $$ x^2 $$ holds')).toContain('class="math display" data-tex="x^2"')
  })
  it('does not treat code as math', () => {
    expect(html('`$a$` and\n\n```\n$$x$$\n```\n')).not.toContain('class="math')
  })
  it('keeps unclosed delimiters as text', () => {
    expect(html('a $ b and $$ c')).not.toContain('class="math')
  })
})

describe('code & diagrams', () => {
  it('highlights known languages', () => {
    const out = html('```js\nconst a = 1\n```')
    expect(out).toContain('data-lang="js"')
    expect(out).toContain('hljs-keyword')
  })
  it('escapes unknown languages', () => {
    expect(html('```nope\n<b>x</b>\n```')).toContain('&lt;b&gt;x&lt;/b&gt;')
  })
  it('turns mermaid fences into diagram placeholders', () => {
    const fig = dom('```mermaid\ngraph TD; A-->B\n```').querySelector('figure.diagram')
    expect(decodeURIComponent(fig.dataset.src)).toBe('graph TD; A-->B\n')
  })
})

describe('markdown extras', () => {
  it('task lists, mark, sub/sup, footnotes, definition lists', () => {
    const out = html('- [x] done\n- [ ] todo\n\n==hi== H~2~O x^2^\n\nNote[^1]\n\n[^1]: text\n\nTerm\n: Definition\n')
    expect(out).toContain('task-list-item')
    expect(out).toContain('<mark>hi</mark>')
    expect(out).toContain('<sub>2</sub>')
    expect(out).toContain('<sup>2</sup>')
    expect(out).toContain('footnote')
    expect(out).toContain('<dl>')
  })
  it('renders tables', () => {
    expect(html('|a|b|\n|-|-|\n|1|2|')).toContain('<table>')
  })
})

describe('sanitising', () => {
  it('removes scripts, handlers and javascript: links', () => {
    const out = html('<script>alert(1)</script><img src=x onerror=alert(1)>\n\n[x](javascript:alert(1))\n\n<a href="javascript:alert(2)">y</a>')
    expect(out).not.toMatch(/<script/i)
    expect(out).not.toMatch(/onerror/i)
    const d = dom('[x](javascript:alert(1))\n\n<a href="javascript:alert(2)">y</a>')
    expect([...d.querySelectorAll('a')].every((a) => !/^javascript:/i.test(a.getAttribute('href') || ''))).toBe(true)
  })
  it('removes iframes, forms, inline styles and foreign inputs', () => {
    const out = html('<iframe src="https://evil"></iframe><form><input name=a></form><p style="position:fixed">x</p><input type=text>')
    expect(out).not.toMatch(/<iframe|<form|style=|type="text"/i)
  })
  it('keeps safe html such as details/summary and adds rel on links', () => {
    const out = html('<details><summary>More</summary>hidden</details>\n\n[ok](https://example.com)')
    expect(out).toContain('<details>')
    expect(out).toContain('rel="noopener noreferrer"')
  })
  it('namespaces user ids so they cannot clobber app elements', () => {
    expect(html('<h1 id="sidebar">x</h1>')).toContain('id="user-content-sidebar"')
  })
})

describe('front matter', () => {
  it('extracts simple key: value pairs', () => {
    const { meta, body } = parseFrontMatter('---\ntitle: "Report"\ntags:\n  - a\nauthor: Claude\n---\n# Hi')
    expect(meta).toEqual([['title', 'Report'], ['author', 'Claude']])
    expect(body).toBe('# Hi')
  })
  it('ignores documents without front matter', () => {
    expect(parseFrontMatter('# Hi\n\n---\nnot: meta\n---').meta).toEqual([])
  })
})
