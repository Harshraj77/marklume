// The landing screen shown when no document is open.
import { icon } from './icons.js'
import { canPickFolders } from './docs.js'
import { h } from './util.js'

export function showWelcome({ actions, recents }) {
  const doc = document.getElementById('doc')
  const feat = (ic, hue, title, text, cls = '') => {
    const tile = h('i', { html: icon(ic) })
    const card = h('div', { class: `feat ${cls}` }, tile, h('b', {}, title), h('span', {}, text))
    card.style.setProperty('--c', `var(--a${hue})`)
    return card
  }
  const link = (label, onclick) => h('button', { class: 'link', onclick }, label, h('span', { 'aria-hidden': 'true' }, ' ›'))
  doc.replaceChildren(
    h('div', { class: 'welcome' },
      h('div', { class: 'hero-logo', html: icon('logo') }),
      h('h1', {}, 'Markdown, made ', h('em', {}, 'beautiful'), ' to read.'),
      h('p', { class: 'lead' }, 'For the reports and notes you get from Claude and other AI tools. Comfortable type, quiet colour, and everything stays on your device.'),
      h('div', { class: 'cta' },
        h('button', { class: 'btn primary lg', onclick: actions.openFile }, 'Open a file'),
        h('button', { class: 'btn lg', onclick: actions.openFolder }, canPickFolders ? 'Open a folder' : 'Open a folder (read-only)')),
      h('div', { class: 'more' }, link('Paste Markdown', actions.paste), link('Try the sample report', actions.sample)),
      h('div', { class: 'dropzone' }, 'Drop a ', h('b', {}, '.md'), ' file or folder anywhere, or press ', h('kbd', {}, '⌘V'), ' to read your clipboard.'),
      recents.length
        ? h('div', { class: 'recents' }, h('h4', {}, 'Recent'), h('div', { class: 'list' }, ...recents.slice(0, 5).map((r) =>
          h('button', { class: 'row-item', onclick: () => actions.openRecent(r) }, h('span', { html: icon('file') }), h('span', { class: 'nm' }, r.name)))))
        : null,
      h('div', { class: 'feats' },
        feat('refresh', 3, 'See what changed', 'Come back to an edited report and the new parts are marked for you.', 'wide'),
        feat('pen', 4, 'Reply with your notes', 'Highlight, annotate, then copy it all as feedback to send back.', 'wide'),
        feat('target', 1, 'Focus mode', 'Only the section you are reading stays bright.'),
        feat('sparkle', 2, 'Diagrams and math', 'Mermaid and LaTeX, drawn in your theme.'),
        feat('palette', 5, 'Yours to tune', 'Themes, typefaces, spacing and width.')),
      h('div', { class: 'privacy' }, h('span', { html: icon('lock') }), 'No accounts, no uploads, no tracking.'),
    ),
  )
}
