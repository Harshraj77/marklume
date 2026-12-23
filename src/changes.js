// "What changed since I last read this?" Each document is remembered as a list of block fingerprints.
const BLOCKS = '.sec-head,p,li,tr,dt,dd,pre,figure.diagram,.math.display'

export function hash(s) {
  let h = 2166136261
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619)
  return (h >>> 0).toString(36)
}

const textOf = (el) => {
  if (el.matches('figure.diagram')) return el.dataset.src || ''
  if (el.matches('.math.display')) return el.dataset.tex || ''
  if (el.tagName !== 'LI') return el.textContent
  const own = el.cloneNode(true) // a list item is judged on its own text, not its nested list
  own.querySelectorAll('ul,ol').forEach((x) => x.remove())
  return own.textContent
}

/** Call right after mounting, before math/diagrams render, so fingerprints don't depend on rendering. */
export function blocksOf(root) {
  return [...root.querySelectorAll(BLOCKS)]
    .filter((el) => !el.closest('.meta,.stats') && !el.parentElement.closest('li>p,tr'))
    .map((el) => ({ el, hash: hash(textOf(el).replace(/\s+/g, ' ').trim()) }))
}

/**
 * Blocks that weren't there last time. Returns [] when there is no history, or when almost everything differs
 * (that is a different document that happens to share a name, not an edit).
 */
export function changedBlocks(previous, blocks) {
  if (!previous?.length) return []
  const left = new Map()
  for (const h of previous) left.set(h, (left.get(h) || 0) + 1)
  const changed = blocks.filter((b) => {
    const n = left.get(b.hash)
    if (n) { left.set(b.hash, n - 1); return false }
    return true
  })
  return changed.length > Math.max(3, blocks.length * 0.8) ? [] : changed
}
