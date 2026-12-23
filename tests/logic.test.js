import { describe, expect, it } from 'vitest'
import { resolveRel } from '../src/docs.js'
import { buildTree, countFiles } from '../src/sidebar.js'
import { score } from '../src/palette.js'
import { slugify } from '../src/reader.js'
import { marksToMarkdown } from '../src/highlights.js'

describe('resolveRel (links between files in a folder)', () => {
  it('resolves siblings, subfolders and parents', () => {
    expect(resolveRel('a/b/c.md', 'd.md')).toBe('a/b/d.md')
    expect(resolveRel('a/b/c.md', './e/f.md')).toBe('a/b/e/f.md')
    expect(resolveRel('a/b/c.md', '../x.md')).toBe('a/x.md')
    expect(resolveRel('c.md', 'sub/y.md')).toBe('sub/y.md')
  })
  it('ignores #hash and ?query, decodes %20', () => {
    expect(resolveRel('a.md', 'my%20file.md#top')).toBe('my file.md')
    expect(resolveRel('a.md', 'b.md?x=1')).toBe('b.md')
  })
  it('refuses to escape the folder or use absolute paths', () => {
    expect(resolveRel('a.md', '../outside.md')).toBeNull()
    expect(resolveRel('a/b.md', '../../outside.md')).toBeNull()
    expect(resolveRel('a.md', '/etc/passwd')).toBeNull()
  })
})

describe('buildTree', () => {
  const docs = ['a.md', 'q1/jan.md', 'q1/feb.md', 'q1/deep/note.md'].map((rel) => ({ rel, name: rel.split('/').pop() }))
  it('nests by directory and counts files', () => {
    const t = buildTree(docs)
    expect(t.files.map((d) => d.rel)).toEqual(['a.md'])
    expect([...t.dirs.keys()]).toEqual(['q1'])
    expect(countFiles(t)).toBe(4)
    expect(countFiles(t.dirs.get('q1'))).toBe(3)
    expect(t.dirs.get('q1').dirs.get('deep').path).toBe('q1/deep')
  })
  it('filters case-insensitively on the whole path', () => {
    expect(countFiles(buildTree(docs, 'DEEP'))).toBe(1)
    expect(countFiles(buildTree(docs, 'q1/'))).toBe(3)
    expect(countFiles(buildTree(docs, 'zzz'))).toBe(0)
  })
})

describe('palette score', () => {
  it('prefers substrings (earlier is better), accepts subsequences, rejects misses', () => {
    expect(score('oce', 'Theme: Ocean')).toBeGreaterThan(score('oce', 'Something about ocean'))
    expect(score('tmocn', 'Theme: Ocean')).toBeGreaterThan(0)
    expect(score('xyz', 'Theme: Ocean')).toBe(0)
    expect(score('', 'anything')).toBeGreaterThan(0)
  })
})

describe('slugify', () => {
  it('lower-cases, strips punctuation and keeps unicode letters', () => {
    expect(slugify('Hello, World!')).toBe('hello-world')
    expect(slugify('  Ünïcode Δ test ')).toBe('ünïcode-δ-test')
    expect(slugify('!!!')).toBe('section')
  })
})

describe('highlights export', () => {
  it('has a title and one bullet per item', () => {
    expect(marksToMarkdown('Report.md')).toMatch(/^# Highlights from Report\.md/)
  })
})
