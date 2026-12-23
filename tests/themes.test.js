// Reading comfort is a requirement: every theme must keep text and accents legible.
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { THEMES } from '../src/themes.js'

const css = readFileSync('src/styles/themes.css', 'utf8')
const tokens = (id) => Object.fromEntries([...css.match(new RegExp(`\\[data-theme=${id}\\]\\{([^}]*)\\}`))[1].matchAll(/--([\w-]+):(#[0-9a-f]{6})/g)].map((m) => [m[1], m[2]]))
const lum = (hex) => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4))
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }

describe.each(THEMES.map((t) => t.id))('theme %s', (id) => {
  const t = tokens(id)
  it('body and heading ink are comfortably readable', () => {
    expect(contrast(t.fg, t.bg)).toBeGreaterThanOrEqual(8)
    expect(contrast(t.fg2, t.bg)).toBeGreaterThanOrEqual(10)
  })
  it('secondary text and accents meet WCAG AA', () => {
    for (const k of ['muted', 'a1', 'a2', 'a3', 'a4', 'a5']) expect(contrast(t[k], t.bg), k).toBeGreaterThanOrEqual(4.5)
    expect(contrast(t['on-accent'], t.a1), 'button text').toBeGreaterThanOrEqual(4.5)
  })
})
