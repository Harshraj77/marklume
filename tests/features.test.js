import { describe, expect, it } from 'vitest'
import { locate, makeAnchor } from '../src/anchor.js'
import { blocksOf, changedBlocks } from '../src/changes.js'
import { docFromPaste } from '../src/docs.js'
import { findRanges } from '../src/find-core.js'
import { matchText } from '../src/foldersearch.js'
import { marksToFeedback, marksToMarkdown } from '../src/highlights.js'
import { renderMarkdown } from '../src/markdown.js'
import { diagramSource } from '../src/rich.js'
import { sectionSource } from '../src/section-source.js'
import { compareCells, toTSV } from '../src/tables.js'

const dom = (html) => Object.assign(document.createElement('div'), { innerHTML: html })

describe('re-anchoring highlights', () => {
  const before = 'alpha the metric rose. beta the metric fell.'
  const second = before.lastIndexOf('the metric')
  const h = makeAnchor(before, second, second + 'the metric'.length)

  it('stays on the same occurrence after text is inserted above', () => {
    const after = `A new intro mentioning the metric. ${before}`
    const at = locate(after, h)
    expect(at.s).toBe(after.lastIndexOf('the metric'))
  })
  it('returns null (rather than guessing) when the text is gone', () => {
    expect(locate('something else entirely', h)).toBeNull()
  })
  it('works for highlights saved without context', () => {
    expect(locate(before, { t: 'the metric', s: second, e: second + 10 }).s).toBe(second)
  })
})

describe('changed since last read', () => {
  const blocks = (md) => blocksOf(dom(renderMarkdown(md).html))
  const v1 = blocks('one\n\ntwo\n\nthree\n\nfour\n\nfive')
  const prev = v1.map((b) => b.hash)

  it('flags only new or edited blocks', () => {
    const changed = changedBlocks(prev, blocks('one\n\ntwo edited\n\nthree\n\nfour\n\nfive\n\nsix'))
    expect(changed.map((b) => b.el.textContent)).toEqual(['two edited', 'six'])
  })
  it('notices a repeated block that was added', () => {
    expect(changedBlocks(prev, blocks('one\n\none\n\ntwo\n\nthree\n\nfour\n\nfive'))).toHaveLength(1)
  })
  it('stays quiet with no history, no edits, or an unrelated document', () => {
    expect(changedBlocks(undefined, v1)).toEqual([])
    expect(changedBlocks(prev, v1)).toEqual([])
    expect(changedBlocks(prev, blocks('a\n\nb\n\nc\n\nd\n\ne\n\nf'))).toEqual([])
  })
  it('judges a list item on its own text, not its children', () => {
    const a = blocks('- parent\n    - child\n- other').map((b) => b.hash)
    expect(changedBlocks(a, blocks('- parent\n    - child changed\n- other'))).toHaveLength(1)
  })
})

describe('find across formatting', () => {
  const root = dom('<p>grew <strong>18%</strong> this year</p><p>year end</p>')
  it('matches text that spans elements', () => {
    expect(findRanges(root, 'grew 18%').map((r) => r.toString())).toEqual(['grew 18%'])
  })
  it('finds every hit but never joins separate blocks', () => {
    expect(findRanges(root, 'year')).toHaveLength(2)
    expect(findRanges(root, 'yearyear')).toHaveLength(0)
  })
})

describe('privacy: images are never requested behind the reader’s back', () => {
  const img = (md, opts) => dom(renderMarkdown(md, opts).html).querySelector('img')
  it.each(['https://tracker.example/p.png', '//tracker.example/p.png', 'HTTP://x.example/p.png'])('holds back %s', (url) => {
    const el = img(`![a](${url})`)
    expect(el.hasAttribute('src')).toBe(false)
    expect(el.dataset.remote).toBeTruthy()
  })
  it('handles raw HTML the same way, including backslash URLs', () => {
    expect(img('<img src="\\\\tracker.example/p.png">').hasAttribute('src')).toBe(false)
  })
  it('loads them when allowed, and always holds relative paths for the folder', () => {
    expect(img('![a](https://x.example/p.png)', { remoteImages: true }).getAttribute('src')).toBe('https://x.example/p.png')
    const rel = img('![a](pics/p.png)', { remoteImages: true })
    expect(rel.hasAttribute('src')).toBe(false)
    expect(rel.dataset.rel).toBe('pics/p.png')
  })
  it('drops media elements and legacy background attributes', () => {
    const d = dom(renderMarkdown('<video src="https://x/v.mp4"></video><table background="https://x/b.png"><tr><td>a</td></tr></table>').html)
    expect(d.querySelector('video')).toBeNull()
    expect(d.querySelector('[background]')).toBeNull()
  })
  it('strips remote images out of diagram sources', () => {
    const src = encodeURIComponent('flowchart LR\n A@{ img: "https://tracker.example/x.png" }')
    expect(diagramSource(src)).not.toContain('tracker.example')
    expect(diagramSource(src, true)).toContain('tracker.example')
    expect(diagramSource('100% broken')).toBe('100% broken')
  })
})

describe('copy a section as Markdown', () => {
  it('uses source line numbers, offset past front matter', () => {
    const md = '---\ntitle: x\n---\n# A\n\ntext\n\n## B\n\n**bold**\n\n# C\n'
    const [a, b, c] = dom(renderMarkdown(md).html).querySelectorAll('h1,h2')
    expect(sectionSource(md, +b.dataset.line, +c.dataset.line)).toBe('## B\n\n**bold**\n')
    expect(sectionSource(md, +a.dataset.line, +c.dataset.line)).toContain('## B')
    expect(sectionSource(md, +c.dataset.line)).toBe('# C\n')
  })
})

describe('tables', () => {
  it('sorts numbers with units and currency numerically, blanks last', () => {
    expect(['11 min', '6 min', '', '100 min'].sort(compareCells)).toEqual(['6 min', '11 min', '100 min', ''])
    expect(['$1,200', '$90', '−45%', '+18%'].sort(compareCells)).toEqual(['−45%', '+18%', '$90', '$1,200'])
    expect(['b10', 'b9', 'a'].sort(compareCells)).toEqual(['a', 'b9', 'b10'])
  })
  it('copies as tab-separated text', () => {
    const t = dom('<table><tr><th>a</th><th>b</th></tr><tr><td>1</td><td> 2 </td></tr></table>').firstChild
    expect(toTSV(t)).toBe('a\tb\n1\t2')
  })
})

describe('folder search', () => {
  it('counts hits and returns a one-line snippet', () => {
    const r = matchText('x\n'.repeat(40) + 'Retention rose.\nretention fell.', 'retention')
    expect(r.count).toBe(2)
    expect(r.snippet).toContain('Retention rose. retention fell.')
    expect(matchText('abc', 'zzz')).toBeNull()
  })
})

describe('pasted notes and exports', () => {
  it('names a paste after its heading and gives each its own key', () => {
    const a = docFromPaste('# Q4 **Review**\n\nx')
    const b = docFromPaste('# Q4 **Review**\n\ny')
    expect(a.name).toBe('Q4 Review.md')
    expect(a.key).not.toBe(b.key)
    expect(docFromPaste('no heading').name).toBe('Pasted note.md')
  })
  it('formats highlights and notes as feedback', () => {
    const marks = [{ id: '1', t: 'growth was front-loaded', note: 'Why?' }, { id: '2', t: 'ok' }]
    const out = marksToFeedback('r.md', marks, (id) => (id === '1' ? 'Growth model' : ''))
    expect(out).toContain('**Growth model**\n> growth was front-loaded\n\nWhy?')
    expect(out).toContain('> ok\n\n(highlighted)')
    expect(marksToMarkdown('r.md', marks)).toContain('  - Note: Why?')
  })
})
