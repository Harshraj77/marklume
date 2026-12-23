// Apply the saved theme before first paint (no flash of the wrong theme).
// Kept as an external file so the Content-Security-Policy can forbid inline scripts.
// Mirrors src/state.js + src/themes.js.
try {
  const s = JSON.parse(localStorage.getItem('mdr.settings.v1') || '{}')
  const h = document.documentElement
  const light = ['paper', 'sepia', 'mint', 'lavender', 'solarized', 'cloud']
  let t = s.theme || 'auto'
  if (t === 'auto') t = matchMedia('(prefers-color-scheme: light)').matches ? 'paper' : 'midnight'
  h.dataset.theme = t
  h.dataset.mode = light.includes(t) ? 'light' : 'dark'
  if (s.font) h.dataset.font = s.font
  if (s.width) h.dataset.width = s.width
  h.dataset.spacing = s.spacing || 'comfortable'
  h.dataset.colour = s.colour || 'vivid'
} catch (e) {}
