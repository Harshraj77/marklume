// Search inside every file of the open folder.
const cache = new WeakMap() // Doc -> { stamp, text }

export function matchText(text, query) {
  const q = query.toLowerCase()
  const hay = text.toLowerCase()
  let i = hay.indexOf(q)
  if (!q || i < 0) return null
  const from = Math.max(0, i - 40)
  const snippet = `${from ? '…' : ''}${text.slice(from, i + q.length + 60).replace(/\s+/g, ' ').trim()}`
  let count = 0
  for (; i >= 0; i = hay.indexOf(q, i + q.length)) count++
  return { count, snippet }
}

async function textOf(doc) {
  const file = doc.handle ? await doc.handle.getFile() : doc.file
  const hit = cache.get(doc)
  if (hit && hit.stamp === file.lastModified) return hit.text
  const text = file.size > 2e6 ? '' : await file.text()
  cache.set(doc, { stamp: file.lastModified, text })
  return text
}

/** `stale()` lets a newer query abort this one. */
export async function searchFolder(docs, query, stale = () => false) {
  const out = []
  for (const doc of docs) {
    if (stale() || out.length >= 40) break
    try {
      const m = matchText(await textOf(doc), query)
      if (m) out.push({ doc, ...m })
    } catch { /* unreadable file: skip */ }
  }
  return out.sort((a, b) => b.count - a.count)
}
