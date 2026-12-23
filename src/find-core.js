// Text matching across inline formatting: "grew **18%**" is found by searching "grew 18%". Pure DOM → Ranges.
const BLOCK = 'p,li,td,th,h1,h2,h3,h4,h5,h6,pre,dt,dd,summary,blockquote,div,figure,section,article'
const SKIP = '.codehead,.katex-mathml'

export function findRanges(root, query, limit = 3000) {
  const q = query.toLowerCase()
  const ranges = []
  if (!q) return ranges
  const walker = root.ownerDocument.createTreeWalker(root, 4 /* SHOW_TEXT */)
  let block = null
  let nodes = [] // [textNode, startOffsetInBlock]
  let text = ''
  const flush = () => {
    const hay = text.toLowerCase()
    let k = 0
    for (let i = hay.indexOf(q); i !== -1 && ranges.length < limit; i = hay.indexOf(q, i + q.length)) {
      while (k + 1 < nodes.length && nodes[k + 1][1] <= i) k++
      let j = k
      while (j + 1 < nodes.length && nodes[j + 1][1] < i + q.length) j++
      const r = root.ownerDocument.createRange()
      r.setStart(nodes[k][0], i - nodes[k][1])
      r.setEnd(nodes[j][0], i + q.length - nodes[j][1])
      ranges.push(r)
    }
    nodes = []
    text = ''
  }
  let n
  while ((n = walker.nextNode()) && ranges.length < limit) {
    if (n.parentElement.closest(SKIP)) continue
    const b = n.parentElement.closest(BLOCK)
    if (b !== block) { flush(); block = b }
    nodes.push([n, text.length])
    text += n.nodeValue
  }
  flush()
  return ranges
}
