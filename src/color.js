/** `#rgb` or `#rrggbb` → [r, g, b]. The CSS minifier shortens theme colours in production, so both forms occur. */
export function hexToRgb(hex) {
  let h = hex.trim().replace('#', '')
  if (h.length === 3) h = [...h].map((c) => c + c).join('')
  return [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16))
}
