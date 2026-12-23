// Animated canvas backgrounds. Colours are read from the active theme's CSS variables, so they follow theme changes.
// Everything is purely decorative: pointer-events none, paused when the tab is hidden, off for prefers-reduced-motion.
import { hexToRgb } from './color.js'

const BG = { raf: 0, dots: [], mx: -999, my: -999, rgb: [], mode: 'none', light: false, cv: null }
const rnd = (a, b) => a + Math.random() * (b - a)
const ri = (n) => Math.floor(Math.random() * n)
const rgba = (c, a) => `rgba(${c[0]},${c[1]},${c[2]},${a})`
export const MODES = ['stars', 'fireflies', 'starfield', 'snow', 'embers', 'bokeh']

function colors() {
  const cs = getComputedStyle(document.documentElement)
  BG.rgb = ['--a1', '--a2', '--a3', '--a4', '--a5'].map((v) => hexToRgb(cs.getPropertyValue(v)))
  BG.light = document.documentElement.dataset.mode === 'light'
}

function init() {
  const d = devicePixelRatio || 1, W = innerWidth, H = innerHeight, A = W * H
  BG.cv.width = W * d
  BG.cv.height = H * d
  BG.cv.getContext('2d').setTransform(d, 0, 0, d, 0, 0)
  const make = {
    stars: () => ({ x: rnd(0, W), y: rnd(0, H), vx: rnd(-0.13, 0.13), vy: rnd(-0.13, 0.13), r: rnd(0.7, 2.3), p: rnd(0, 6.28), s: rnd(0.5, 2), c: ri(4) }),
    fireflies: () => ({ x: rnd(0, W), y: rnd(0, H), a: rnd(0, 6.28), sp: rnd(0.2, 0.55), r: rnd(1.6, 3.6), p: rnd(0, 6.28), s: rnd(0.4, 1.1), turn: rnd(0.015, 0.05) }),
    starfield: () => ({ x: rnd(-1, 1), y: rnd(-1, 1), z: rnd(0.05, 1), c: ri(5), w: Math.random() < 0.65 }),
    snow: () => ({ x: rnd(0, W), y: rnd(0, H), r: Math.random() < 0.35 ? rnd(1, 2) : rnd(4, 9), vy: rnd(0.25, 0.8), sw: rnd(0.5, 2), p: rnd(0, 6.28), rot: rnd(0, 6.28), spin: rnd(-0.01, 0.01) }),
    embers: () => ({ x: rnd(0, W), y: rnd(0, H), r: rnd(0.9, 2.8), vy: rnd(-1.15, -0.35), sw: rnd(0.3, 1.4), p: rnd(0, 6.28), c: [3, 4, 0][ri(3)] }),
    bokeh: () => ({ x: rnd(0, W), y: rnd(0, H), r: rnd(22, 90), vx: rnd(-0.14, 0.14), vy: rnd(-0.1, 0.1), p: rnd(0, 6.28), s: rnd(0.2, 0.6), c: ri(5) }),
  }[BG.mode]
  const n = { stars: Math.min(110, A / 15000), fireflies: Math.min(45, A / 30000), starfield: Math.min(340, A / 4200), snow: Math.min(70, A / 22000), embers: Math.min(70, A / 22000), bokeh: Math.min(20, A / 60000) }[BG.mode]
  BG.dots = Array.from({ length: Math.round(n) }, make)
}

// unit snowflake: 6 arms, each with two pairs of side branches
const FLAKE = new Path2D()
for (let k = 0; k < 6; k++) {
  const a = (k * Math.PI) / 3, c = Math.cos(a), s = Math.sin(a), pt = (u, v) => [u * c - v * s, u * s + v * c]
  FLAKE.moveTo(0, 0)
  FLAKE.lineTo(...pt(1, 0))
  for (const [at, len] of [[0.5, 0.34], [0.78, 0.22]]) for (const side of [-1, 1]) {
    FLAKE.moveTo(...pt(at, 0))
    FLAKE.lineTo(...pt(at + len * 0.5, side * len * 0.87))
  }
}
function glow(x, px, py, r, c, a) {
  const g = x.createRadialGradient(px, py, 0, px, py, r)
  g.addColorStop(0, rgba(c, a))
  g.addColorStop(1, rgba(c, 0))
  x.fillStyle = g
  x.beginPath(); x.arc(px, py, r, 0, 6.283); x.fill()
}

const DRAW = {
  stars(x, t, W, H, D) {
    const C = BG.rgb
    x.lineWidth = 1
    for (const d of D) {
      d.x += d.vx; d.y += d.vy
      if (d.x < -10) d.x = W + 10; if (d.x > W + 10) d.x = -10
      if (d.y < -10) d.y = H + 10; if (d.y > H + 10) d.y = -10
    }
    for (let i = 0; i < D.length; i++) {
      const a = D[i]
      for (let j = i + 1; j < D.length; j++) {
        const b = D[j], dx = a.x - b.x, dy = a.y - b.y, q = dx * dx + dy * dy
        if (q < 16900) { x.strokeStyle = rgba(C[0], (1 - Math.sqrt(q) / 130) * 0.22); x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(b.x, b.y); x.stroke() }
      }
      const dx = a.x - BG.mx, dy = a.y - BG.my, q = dx * dx + dy * dy
      if (q < 32400) { x.strokeStyle = rgba(C[1], (1 - Math.sqrt(q) / 180) * 0.5); x.beginPath(); x.moveTo(a.x, a.y); x.lineTo(BG.mx, BG.my); x.stroke() }
    }
    for (const d of D) { x.fillStyle = rgba(C[d.c], 0.35 + 0.45 * Math.sin(t * d.s + d.p) ** 2); x.beginPath(); x.arc(d.x, d.y, d.r, 0, 6.283); x.fill() }
  },
  fireflies(x, t, W, H, D) {
    const c = BG.light ? [217, 150, 6] : [255, 200, 60] // golden
    for (const d of D) {
      d.a += rnd(-1, 1) * d.turn * 3
      d.x += Math.cos(d.a) * d.sp; d.y += Math.sin(d.a) * d.sp - 0.05
      if (d.x < -20) d.x = W + 20; if (d.x > W + 20) d.x = -20
      if (d.y < -20) d.y = H + 20; if (d.y > H + 20) d.y = -20
      const pulse = Math.max(0, Math.sin(t * d.s + d.p)) ** 2
      glow(x, d.x, d.y, d.r * 6, c, 0.1 + 0.3 * pulse)
      x.fillStyle = rgba(c, 0.45 + 0.4 * pulse); x.beginPath(); x.arc(d.x, d.y, d.r * 0.55, 0, 6.283); x.fill()
    }
  },
  starfield(x, t, W, H, D) {
    const sp = 0.003, mxv = BG.mx > -900 ? (BG.mx - W / 2) * 0.06 : 0, myv = BG.my > -900 ? (BG.my - H / 2) * 0.06 : 0
    const cx = W / 2 - mxv, cy = H / 2 - myv, k = Math.min(W, H) * 0.55
    x.lineCap = 'round'
    for (const d of D) {
      const pz = d.z
      d.z -= sp * (1 + (1 - d.z) * 2)
      const px = cx + (d.x / pz) * k * 0.5, py = cy + (d.y / pz) * k * 0.5, nx = cx + (d.x / d.z) * k * 0.5, ny = cy + (d.y / d.z) * k * 0.5
      if (d.z <= 0.02 || nx < -50 || nx > W + 50 || ny < -50 || ny > H + 50) { d.x = rnd(-1, 1); d.y = rnd(-1, 1); d.z = 1; continue }
      const col = d.w && !BG.light ? [235, 240, 255] : BG.rgb[d.c]
      x.strokeStyle = rgba(col, Math.min(1, Math.min(1, (1 - d.z) * 1.2) + 0.25)); x.lineWidth = (1 - d.z) * 2.6 + 0.9
      x.beginPath(); x.moveTo(px, py); x.lineTo(nx, ny); x.stroke()
    }
  },
  snow(x, t, W, H, D) {
    x.lineCap = 'round'
    const c = BG.light ? [130, 155, 190] : [255, 255, 255] // white (soft slate-blue on light themes so it stays visible)
    for (const d of D) {
      d.y += d.vy * (0.55 + d.r / 12); d.x += Math.sin(t * d.sw + d.p) * 0.45; d.rot += d.spin
      if (d.y > H + 16) { d.y = -16; d.x = rnd(0, W) }
      if (d.x < -16) d.x = W + 16; if (d.x > W + 16) d.x = -16
      if (d.r < 3) { x.fillStyle = rgba(c, 0.28); x.beginPath(); x.arc(d.x, d.y, d.r, 0, 6.283); x.fill(); continue }
      x.save(); x.translate(d.x, d.y); x.rotate(d.rot); x.scale(d.r, d.r)
      x.lineWidth = Math.max(0.09, 1.2 / d.r); x.strokeStyle = rgba(c, 0.2 + d.r * 0.03); x.stroke(FLAKE); x.restore()
    }
  },
  embers(x, t, W, H, D) {
    for (const d of D) {
      d.y += d.vy; d.x += Math.sin(t * d.sw + d.p) * 0.5
      if (d.y < -10) { d.y = H + 10; d.x = rnd(0, W) }
      const fade = Math.max(0, Math.min(1, (d.y / H) * 1.15)), flick = 0.75 + 0.25 * Math.sin(t * 6 + d.p)
      glow(x, d.x, d.y, d.r * 6, BG.rgb[d.c], 0.35 * fade * flick)
      x.fillStyle = rgba(BG.rgb[d.c], 0.9 * fade * flick); x.beginPath(); x.arc(d.x, d.y, d.r * 0.7, 0, 6.283); x.fill()
    }
  },
  bokeh(x, t, W, H, D) {
    for (const d of D) {
      d.x += d.vx; d.y += d.vy
      if (d.x < -d.r) d.x = W + d.r; if (d.x > W + d.r) d.x = -d.r
      if (d.y < -d.r) d.y = H + d.r; if (d.y > H + d.r) d.y = -d.r
      const a = (BG.light ? 0.16 : 0.13) + 0.06 * Math.sin(t * d.s + d.p), c = BG.rgb[d.c]
      const g = x.createRadialGradient(d.x, d.y, d.r * 0.1, d.x, d.y, d.r)
      g.addColorStop(0, rgba(c, a * 0.5)); g.addColorStop(0.82, rgba(c, a * 0.8)); g.addColorStop(0.93, rgba(c, a * 1.5)); g.addColorStop(1, rgba(c, 0))
      x.fillStyle = g; x.beginPath(); x.arc(d.x, d.y, d.r, 0, 6.283); x.fill()
    }
  },
}

function loop(ms) {
  const x = BG.cv.getContext('2d'), W = innerWidth, H = innerHeight
  x.clearRect(0, 0, W, H)
  x.globalCompositeOperation = !BG.light && BG.mode !== 'stars' && BG.mode !== 'starfield' ? 'lighter' : 'source-over'
  x.globalAlpha = 1
  DRAW[BG.mode](x, ms / 1000, W, H, BG.dots)
  x.globalAlpha = 1
  BG.raf = requestAnimationFrame(loop)
}

/** Apply a background mode ('none' or one of MODES). Call again after a theme change to pick up the new colours. */
export function setBackground(mode) {
  if (!BG.cv) BG.cv = document.getElementById('bg')
  if (mode !== 'none' && !MODES.includes(mode)) mode = 'stars'
  document.documentElement.dataset.bg = mode
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches
  if (mode === 'none' || reduce) {
    cancelAnimationFrame(BG.raf)
    BG.raf = 0
    BG.mode = 'none'
    return
  }
  colors()
  if (BG.mode !== mode) { BG.mode = mode; init() }
  if (!BG.raf) BG.raf = requestAnimationFrame(loop)
}

addEventListener('mousemove', (e) => { BG.mx = e.clientX; BG.my = e.clientY }, { passive: true })
document.addEventListener('mouseleave', () => { BG.mx = BG.my = -999 })
addEventListener('resize', () => { if (BG.raf) init() })
