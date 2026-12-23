// The "Appearance" popover: theme, background, reading font, text size and column width.
import { BACKGROUNDS, COLOURS, FONTS, SPACINGS, THEMES, WIDTHS } from './themes.js'
import { icon } from './icons.js'
import { get, on, set } from './state.js'
import { h } from './util.js'

const pop = document.getElementById('settings')
const btn = document.getElementById('btnSettings')
const press = (el, v) => el.setAttribute('aria-pressed', String(v))

export function initSettings() {
  const themeBtns = new Map()
  const swatch = (id, name, cls = '') => {
    const b = h('button', { class: `swatch ${cls}`, title: name, onclick: () => set('theme', id) },
      h('span', { class: 'chip', 'data-theme': id === 'auto' ? null : id }), h('span', {}, name))
    themeBtns.set(id, b)
    return b
  }
  const seg = (items, key, wrap = false) => {
    const el = h('div', { class: `seg${wrap ? ' wrap' : ''}` })
    const bs = items.map((it) => h('button', { type: 'button', onclick: () => set(key, it.id) }, it.name))
    bs.forEach((b) => el.append(b))
    const refresh = () => bs.forEach((b, i) => press(b, get(key) === items[i].id))
    on(key, refresh)
    refresh()
    return el
  }
  const toggle = (key, label, note) => {
    const box = h('input', { type: 'checkbox' })
    box.checked = !!get(key)
    box.addEventListener('change', () => set(key, box.checked))
    on(key, (v) => { box.checked = !!v })
    return h('label', { class: 'toggle' }, box, h('span', {}, label, h('small', {}, note)))
  }
  const sizeOut = h('output', {}, `${get('size')}px`)
  const slider = h('input', { type: 'range', min: 14, max: 24, step: 1, value: get('size'), 'aria-label': 'Text size' })
  slider.addEventListener('input', () => set('size', +slider.value))
  on('size', (v) => { sizeOut.textContent = `${v}px`; slider.value = v })

  pop.replaceChildren(
    h('h5', {}, 'Theme'),
    h('div', { class: 'swatches' }, swatch('auto', 'Auto', 'auto'), ...THEMES.map((t) => swatch(t.id, t.name))),
    h('h5', {}, 'Section colour'),
    seg(COLOURS, 'colour'),
    h('h5', {}, 'Reading font'),
    seg(FONTS, 'font'),
    h('h5', {}, 'Text size'),
    h('div', { class: 'slider' }, h('span', {}, 'A'), slider, sizeOut),
    h('h5', {}, 'Line spacing'),
    seg(SPACINGS, 'spacing'),
    h('h5', {}, 'Column width'),
    seg(WIDTHS, 'width'),
    h('h5', {}, 'Background'),
    seg(BACKGROUNDS, 'bg', true),
    h('h5', {}, 'Reading and privacy'),
    toggle('changes', 'Show what changed', 'Mark new or edited parts since you last read a file'),
    toggle('remember', 'Remember recent documents', 'Re-open where you left off. Turning this off clears the list'),
    toggle('remoteImages', 'Load remote images', 'Off by default: loading one tells its server you opened the file'),
    h('div', { class: 'setfoot' }, h('span', { html: icon('lock') }), 'Everything stays on this device. Nothing is uploaded.'),
  )
  const refreshThemes = () => themeBtns.forEach((b, id) => press(b, get('theme') === id))
  on('theme', refreshThemes)
  refreshThemes()

  const close = () => { pop.hidden = true; btn.setAttribute('aria-expanded', 'false') }
  btn.onclick = (e) => {
    e.stopPropagation()
    pop.hidden = !pop.hidden
    btn.setAttribute('aria-expanded', String(!pop.hidden))
  }
  addEventListener('pointerdown', (e) => { if (!pop.hidden && !e.target.closest('#settings,#btnSettings')) close() })
  addEventListener('keydown', (e) => { if (e.key === 'Escape' && !pop.hidden) close() })
  return { close }
}
