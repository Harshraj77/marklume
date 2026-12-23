// Theme registry. The palettes themselves live in styles/themes.css (keep `light` in sync with public/theme-init.js).
export const THEMES = [
  { id: 'midnight', name: 'Midnight', mode: 'dark' },
  { id: 'aurora', name: 'Aurora', mode: 'dark' },
  { id: 'sunset', name: 'Sunset', mode: 'dark' },
  { id: 'ocean', name: 'Ocean', mode: 'dark' },
  { id: 'sakura', name: 'Sakura', mode: 'dark' },
  { id: 'graphite', name: 'Graphite', mode: 'dark' },
  { id: 'contrast', name: 'High contrast', mode: 'dark' },
  { id: 'paper', name: 'Paper', mode: 'light' },
  { id: 'sepia', name: 'Sepia', mode: 'light' },
  { id: 'mint', name: 'Mint', mode: 'light' },
  { id: 'lavender', name: 'Lavender', mode: 'light' },
  { id: 'solarized', name: 'Solarized', mode: 'light' },
  { id: 'cloud', name: 'Cloud', mode: 'light' },
]

export const BACKGROUNDS = [
  { id: 'stars', name: 'Constellation' },
  { id: 'fireflies', name: 'Fireflies' },
  { id: 'starfield', name: 'Starfield' },
  { id: 'snow', name: 'Snowfall' },
  { id: 'embers', name: 'Embers' },
  { id: 'bokeh', name: 'Bokeh' },
  { id: 'none', name: 'Plain' },
]

export const FONTS = [
  { id: 'sans', name: 'Sans' },
  { id: 'serif', name: 'Serif' },
  { id: 'mono', name: 'Mono' },
]

export const SPACINGS = [
  { id: 'compact', name: 'Compact' },
  { id: 'comfortable', name: 'Comfortable' },
  { id: 'relaxed', name: 'Relaxed' },
]

export const COLOURS = [
  { id: 'vivid', name: 'Vivid' },
  { id: 'calm', name: 'Calm' },
]

export const WIDTHS = [
  { id: 'narrow', name: 'Narrow' },
  { id: 'medium', name: 'Medium' },
  { id: 'wide', name: 'Wide' },
]

const darkQuery = () => matchMedia('(prefers-color-scheme: light)')

/** 'auto' follows the operating system; unknown values fall back to Midnight. */
export function resolveTheme(pref) {
  if (pref === 'auto') return darkQuery().matches ? 'paper' : 'midnight'
  return THEMES.some((t) => t.id === pref) ? pref : 'midnight'
}
export const modeOf = (id) => THEMES.find((t) => t.id === id)?.mode || 'dark'
export const watchSystemTheme = (fn) => darkQuery().addEventListener('change', fn)
