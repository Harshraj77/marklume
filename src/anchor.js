// Re-locating a highlight in text that may have changed. Pure functions (unit-tested).
const CTX = 32

export function makeAnchor(full, s, e) {
  return { s, e, t: full.slice(s, e), pre: full.slice(Math.max(0, s - CTX), s), suf: full.slice(e, e + CTX) }
}

const commonEnd = (a, b) => { let n = 0; while (n < a.length && n < b.length && a[a.length - 1 - n] === b[b.length - 1 - n]) n++; return n }
const commonStart = (a, b) => { let n = 0; while (n < a.length && n < b.length && a[n] === b[n]) n++; return n }

/** Best position of `h.t` in `full`: most matching context first, then closest to where it was. Null if gone. */
export function locate(full, h) {
  if (!h.t) return null
  const pre = h.pre || ''
  const suf = h.suf || ''
  let best = null
  for (let i = full.indexOf(h.t), n = 0; i !== -1 && n < 500; i = full.indexOf(h.t, i + 1), n++) {
    const e = i + h.t.length
    const score = commonEnd(full.slice(Math.max(0, i - pre.length), i), pre) + commonStart(full.slice(e, e + suf.length), suf)
    const dist = Math.abs(i - h.s)
    if (!best || score > best.score || (score === best.score && dist < best.dist)) best = { s: i, e, score, dist }
  }
  return best && { s: best.s, e: best.e }
}
