import './styles/base.css'
import './styles/reader.css'
import './styles/print.css'

import { registerSW } from 'virtual:pwa-register'
import { hydrateIcons } from './icons.js'
import { THEMES, BACKGROUNDS, resolveTheme, modeOf, watchSystemTheme } from './themes.js'
import { get, set, on, listen, emit } from './state.js'
import { $, $$, toast, debounce, copyText } from './util.js'
import { renderMarkdown } from './markdown.js'
import {
  doc as docEl, mount, restoreCollapsed, collapsedState, collapseAll, expandAll, goto, findAnchor, wireDocClicks, reveal, setCollapsed,
} from './reader.js'
import {
  ws, Doc, docFromText, docFromPaste, pickFile, pickFolder, fromDrop, restoreFolder, getRecents, remember, recentToDoc, getLast, forgetLast,
  clearHistory, resolveRel, blobUrlFor, MD_RE, SAMPLE_KEY,
} from './docs.js'
import { applyHighlights, initHighlights, loadHighlights, resetHighlights, highlightSelection, copyFeedback, hideBar, COLORS } from './highlights.js'
import { blocksOf, changedBlocks } from './changes.js'
import { kvGet, kvSet } from './storage.js'
import { initFind, openFind, closeFind, isFindOpen, refreshFind } from './search.js'
import { updateFocus } from './focus.js'
import { renderRich, renderDiagrams, hasDiagrams } from './rich.js'
import { setBackground } from './background.js'
import { initSidebar, renderOutline, renderFiles, markActive, setActiveHeading, outlineHeadings, setTab } from './sidebar.js'
import { initSettings } from './settingsPanel.js'
import { initPalette, openPalette } from './palette.js'
import { showWelcome } from './welcome.js'

hydrateIcons()

/* ============================================================ appearance */
const html = document.documentElement
const mobile = matchMedia('(max-width:820px)')
let mobileOpen = false

function applyTheme() {
  const id = resolveTheme(get('theme'))
  const changed = html.dataset.theme !== id
  if (changed) { // brief cross-fade
    html.classList.add('tt')
    clearTimeout(applyTheme.t)
    applyTheme.t = setTimeout(() => html.classList.remove('tt'), 600)
  }
  html.dataset.theme = id
  html.dataset.mode = modeOf(id)
  $('meta[name=theme-color]').setAttribute('content', getComputedStyle(html).getPropertyValue('--bg').trim() || '#101013')
  setBackground(get('bg'))
  if (changed && hasDiagrams()) renderDiagrams() // re-colour diagrams for the new theme
}
function applySidebar() {
  const open = mobile.matches ? mobileOpen : get('sidebar')
  document.body.classList.toggle('no-sidebar', !open)
  $('#scrim').hidden = !(mobile.matches && open)
  $('#btnSide').classList.toggle('on', open)
}
const closeMobile = () => { mobileOpen = false; applySidebar() }

on('theme', applyTheme)
on('bg', () => setBackground(get('bg')))
on('font', (v) => (html.dataset.font = v))
on('width', (v) => (html.dataset.width = v))
on('spacing', (v) => (html.dataset.spacing = v))
on('colour', (v) => (html.dataset.colour = v))
on('size', (v) => html.style.setProperty('--size', `${v}px`))
on('sidebar', applySidebar)
on('focus', () => applyFocus())
mobile.addEventListener('change', applySidebar)
watchSystemTheme(() => get('theme') === 'auto' && applyTheme())
$('#scrim').onclick = closeMobile
html.style.setProperty('--size', `${get('size')}px`)
html.dataset.font = get('font')
html.dataset.width = get('width')
html.dataset.spacing = get('spacing')
html.dataset.colour = get('colour')

function applyFocus() {
  html.classList.toggle('focus', !!get('focus'))
  $('#btnFocus').setAttribute('aria-pressed', String(!!get('focus')))
  updateFocus(true)
}
function toggleFocus() {
  set('focus', !get('focus'))
  toast(get('focus') ? 'Focus mode on. Only the section you’re reading stays bright (F to turn off).' : 'Focus mode off')
}

/* ============================================================ opening documents */
let token = 0
const scrollKey = 'mdr.scroll.v1'
const scrollMap = () => { try { return JSON.parse(localStorage.getItem(scrollKey) || '{}') } catch { return {} } }
function flushScroll() {
  const d = ws.current
  if (!d) return
  const m = scrollMap()
  delete m[d.key] // re-inserting keeps the newest entries last, so trimming drops the oldest
  if (scrollY >= 40) m[d.key] = Math.round(scrollY)
  const keys = Object.keys(m)
  if (keys.length > 150) delete m[keys[0]]
  try { localStorage.setItem(scrollKey, JSON.stringify(m)) } catch { /* ignore */ }
}
const saveScroll = debounce(flushScroll, 400)
addEventListener('pagehide', flushScroll)
let wordCount = 0

/**
 * Render a document. `reload` = same file changed on disk: keep scroll + collapsed sections, skip the intro animation.
 */
export async function openDoc(d, { reload = false, hash = '', find = '', fromHistory = false } = {}) {
  const tok = ++token
  let text
  try { text = await d.read() } catch (e) { toast(`Could not read “${d.name}”: ${e.message}`); return }
  if (tok !== token) return

  const same = ws.current?.key === d.key
  const keep = same && (reload || !hash) ? { y: scrollY, collapsed: collapsedState() } : null
  if (!same) flushScroll() // remember where we were in the document being left
  if (!fromHistory && !same) pushHistory(d)
  ws.current = d
  html.classList.add('has-doc')
  document.body.classList.remove('start')
  const { html: body, meta } = renderMarkdown(text, { remoteImages: get('remoteImages') })
  const { headings, words } = mount({ html: body, meta, text })
  wordCount = words
  const blocks = blocksOf(docEl)
  renderOutline(headings)
  if (!ws.folder && get('tab') === 'files') setTab('outline') // a lone file has nothing to browse: show its outline
  $('#docTitle').innerHTML = '<span></span><small></small>'
  $('#docTitle span').textContent = d.name
  $('#docTitle small').textContent = d.folder ? `${d.folder} / ${d.rel}` : ''
  document.title = `${d.name} · Marklume`
  resolveImages(d)
  markActive()
  clearChanges()
  emit('doc', d)

  const jump = (y) => {
    html.style.scrollBehavior = 'auto'
    scrollTo(0, y)
    html.style.scrollBehavior = ''
  }
  if (keep) { restoreCollapsed(keep.collapsed); jump(keep.y) }
  updateFocus(true)

  const seen = await kvGet('seen:' + d.key)
  await loadHighlights(d.key)
  await renderRich() // math + diagrams first: highlight offsets are measured on the final text
  if (tok !== token) return
  applyHighlights()
  refreshFind()
  if (!keep) {
    setupReveal()
    const saved = scrollMap()[d.key]
    if (hash) {
      const t = findAnchor(hash)
      if (t) { reveal(t); html.style.scrollBehavior = 'auto'; t.scrollIntoView({ block: 'start' }); html.style.scrollBehavior = '' } else jump(0)
    } else if (saved && !find) { jump(saved); toast('Picked up where you left off') }
    else jump(0)
  } else jump(keep.y)
  showChanges(get('changes') ? changedBlocks(seen, blocks) : [])
  if (get('remember')) kvSet('seen:' + d.key, blocks.map((x) => x.hash))
  if (find) openFind(find)
  updateFocus(true)
  onScroll()
  remember(d, text)
  if (mobile.matches) closeMobile()
}

/* ============================================================ what changed since last time */
let changes = []
let changeAt = -1
function clearChanges() {
  changes = []
  changeAt = -1
  $('#changesPill').hidden = true
}
function showChanges(list) {
  clearChanges()
  if (!list.length) return
  changes = list.map((b) => b.el)
  changes.forEach((el) => el.classList.add('changed'))
  $('#changesText').textContent = `${list.length} change${list.length === 1 ? '' : 's'} since you last read`
  $('#changesPill').hidden = false
}
$('#changesNext').onclick = () => {
  if (!changes.length) return
  changeAt = (changeAt + 1) % changes.length
  const el = changes[changeAt]
  reveal(el, !el.classList.contains('sec-head'))
  setTimeout(() => el.scrollIntoView({ behavior: 'smooth', block: 'center' }), 60)
  $('#changesText').textContent = `Change ${changeAt + 1} of ${changes.length}`
}
$('#changesClose').onclick = () => { changes.forEach((el) => el.classList.remove('changed')); clearChanges() }

/* ============================================================ back / forward, home */
const visited = new Map() // history id -> Doc (documents can't be serialised into history state)
let visit = 0
function pushHistory(d) {
  const depth = (history.state?.depth || 0) + 1
  const id = `${Date.now()}-${++visit}`
  visited.set(id, d)
  history.pushState({ mdr: id, depth }, '')
  $('#btnBack').hidden = depth < 2
}
addEventListener('popstate', (e) => {
  const d = e.state?.mdr && visited.get(e.state.mdr)
  $('#btnBack').hidden = !d || e.state.depth < 2
  if (d) openDoc(d, { fromHistory: true })
  else goHome()
})
$('#btnBack').onclick = () => history.back()
$('.skip').onclick = (e) => { e.preventDefault(); docEl.focus() }

function goHome() {
  token++
  flushScroll()
  ws.current = null
  html.classList.remove('has-doc')
  io?.disconnect()
  resetHighlights()
  clearChanges()
  closeFind()
  hideBar()
  renderOutline([])
  markActive()
  $('#docTitle').textContent = ''
  document.title = 'Marklume'
  $('#btnBack').hidden = true
  forgetLast()
  scrollTo(0, 0)
  showWelcomeScreen()
  onScroll()
}
$('.brand').addEventListener('click', (e) => {
  if (e.metaKey || e.ctrlKey || e.shiftKey) return
  e.preventDefault()
  if (ws.current) { history.pushState(null, ''); goHome() }
})

/** Relative <img> sources resolve to blob URLs from the open folder. */
async function resolveImages(d) {
  const inFolder = ws.folder && d.folder === ws.folder.name
  for (const img of $$('img[data-rel]', docEl)) {
    const rel = inFolder ? resolveRel(d.rel, img.dataset.rel) : null
    const url = rel ? await blobUrlFor(rel) : null
    if (ws.current !== d) return
    if (url) img.src = url
    else { img.classList.add('missing'); img.title = `Image not found: ${img.dataset.rel}` }
  }
}

/* ============================================================ scroll: progress, outline spy, focus, resume */
let io = null
function setupReveal() {
  io?.disconnect()
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return
  io = new IntersectionObserver((es) => {
    let k = 0
    es.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top).forEach((e) => {
      const el = e.target
      io.unobserve(el)
      el.style.transitionDelay = `${Math.min(k++, 6) * 60}ms`
      el.classList.add('in')
      setTimeout(() => { el.classList.remove('rv', 'in'); el.style.transitionDelay = '' }, 1000)
    })
  }, { rootMargin: '0px 0px -6% 0px', threshold: 0.02 })
  $$('#doc .sec-inner>*,#doc .sec-head,#doc .stats,#doc .meta').forEach((el) => { el.classList.add('rv'); io.observe(el) })
}

function onScroll() {
  html.classList.toggle('scrolled', scrollY > 4)
  const max = html.scrollHeight - innerHeight
  $('#progress').style.width = `${max > 0 ? (scrollY / max) * 100 : 0}%`
  let cur = null
  for (const hd of outlineHeadings()) {
    if (!hd.el.isConnected || hd.el.parentElement.parentElement.closest('.sec.collapsed')) continue
    if (hd.el.getBoundingClientRect().top <= 100) cur = hd
    else break
  }
  setActiveHeading(cur?.id)
  const done = max > 0 ? Math.min(1, scrollY / max) : 1
  const left = Math.max(1, Math.round((wordCount * (1 - done)) / 220))
  const pill = $('#timeLeft')
  pill.hidden = !ws.current || wordCount < 660 || done < 0.02 || done > 0.98
  pill.textContent = `${left} min left · ${Math.round(done * 100)}%`
  updateFocus()
  saveScroll()
}
addEventListener('scroll', () => requestAnimationFrame(onScroll), { passive: true })

/* ============================================================ actions */
const actions = {
  async openFile() { const d = await pickFile().catch(fail); if (d) openDoc(d) },
  async pickFolder() {
    const f = await pickFolder().catch(fail)
    if (!f) return
    setTab('files')
    set('sidebar', true)
    if (mobile.matches) { mobileOpen = true; applySidebar() }
    toast(`${f.docs.length} Markdown file${f.docs.length === 1 ? '' : 's'} in “${f.name}”`)
    if (!ws.current && f.docs.length) { /* let the user choose */ }
  },
  async openFolder() { return actions.pickFolder() },
  openDoc(d, opts) { openDoc(d, opts) },
  async openRecent(r) { const d = await recentToDoc(r).catch(() => null); d ? openDoc(d) : toast('Could not open that file again') },
  async clearHistory() { await clearHistory(); renderFiles(); if (!ws.current) showWelcomeScreen() },
  paste() {
    const dlg = $('#pasteDlg')
    $('#pasteText').value = ''
    dlg.showModal()
    $('#pasteText').focus()
  },
  async sample() {
    try {
      const text = await (await fetch('./sample.md')).text()
      openDoc(docFromText('Sample report.md', text, SAMPLE_KEY))
    } catch { toast('Could not load the sample') }
  },
  closeMobile,
  print() {
    if (!ws.current) return toast('Open a document first')
    toast('Choose “Save as PDF” as the destination')
    setTimeout(() => print(), 450)
  },
}
const fail = (e) => { toast(`Could not open: ${e.message || e}`); return null }

$('#pasteDlg').addEventListener('close', () => {
  const dlg = $('#pasteDlg')
  const text = $('#pasteText').value
  if (dlg.returnValue === 'ok' && text.trim()) openDoc(docFromPaste(text))
})

// ⌘V anywhere outside a text field opens the clipboard as a document
addEventListener('paste', (e) => {
  if (typing(e.target) || document.querySelector('dialog[open]')) return
  const text = e.clipboardData?.getData('text/plain') || ''
  if (!/\n/.test(text.trim()) && !/^#{1,6}\s/.test(text)) return
  e.preventDefault()
  openDoc(docFromPaste(text))
})

/* ============================================================ top bar */
$('#btnSide').onclick = () => { if (mobile.matches) { mobileOpen = !mobileOpen; applySidebar() } else set('sidebar', !get('sidebar')) }
$('#btnFind').onclick = () => (isFindOpen() ? closeFind() : openFind())
$('#btnFocus').onclick = toggleFocus
$('#btnPrint').onclick = actions.print
$('#btnPalette').onclick = () => openPalette(paletteItems())

const menu = $('#openMenu')
const menuBtn = $('#btnOpen')
const setMenu = (open) => { menu.hidden = !open; menuBtn.setAttribute('aria-expanded', String(open)) }
menuBtn.onclick = (e) => { e.stopPropagation(); setMenu(menu.hidden) }
menu.onclick = (e) => {
  const b = e.target.closest('[data-act]')
  if (!b) return
  setMenu(false)
  const a = b.dataset.act
  ;({ openFile: actions.openFile, openFolder: actions.pickFolder, paste: actions.paste, sample: actions.sample })[a]()
}
addEventListener('pointerdown', (e) => { if (!e.target.closest('#openMenu,#btnOpen')) setMenu(false) })

initSettings()
initFind()
initHighlights()
initPalette()
initSidebar(actions)
on('remoteImages', () => ws.current && openDoc(ws.current, { reload: true }))
on('remember', (v) => { if (!v) actions.clearHistory() })
on('changes', (v) => { if (!v) $('#changesClose').click() })

/* ============================================================ links & images inside the document */
wireDocClicks({
  onLink(e, a) {
    const href = a.getAttribute('href') || ''
    if (href.startsWith('#')) { e.preventDefault(); const t = findAnchor(decodeURIComponent(href.slice(1))); if (t) goto(t); return }
    e.preventDefault()
    if (/^(https?:|mailto:)/i.test(href)) { window.open(href, '_blank', 'noopener,noreferrer'); return }
    const f = ws.folder
    const cur = ws.current
    if (f && cur?.folder === f.name) {
      const rel = resolveRel(cur.rel, href)
      const d = rel && f.byRel.get(rel)
      if (d) return openDoc(d, { hash: href.includes('#') ? decodeURIComponent(href.split('#')[1]) : '' })
      toast('That file isn’t in the open folder')
    } else toast('Open the containing folder to follow relative links')
  },
  onImage(img, isDiagram) {
    const lb = $('#lightbox')
    lb.firstElementChild.src = img.src
    lb.firstElementChild.classList.toggle('nopad', !isDiagram)
    lb.hidden = false
  },
})
$('#lightbox').onclick = () => { $('#lightbox').hidden = true }

/* ============================================================ command palette */
function paletteItems() {
  const cmd = (title, ic, run, hint, kw = '') => ({ group: 'Command', title, icon: ic, run, hint, kw })
  const items = [
    cmd('Open file…', 'file', actions.openFile, '⌘O'),
    cmd('Open folder…', 'folder', actions.pickFolder),
    cmd('Paste Markdown…', 'clipboard', actions.paste),
    cmd('Find in document', 'search', openFind, '⌘F'),
    cmd(get('focus') ? 'Turn focus mode off' : 'Turn focus mode on', 'target', toggleFocus, 'F'),
    cmd('Collapse all sections', 'collapse', () => { collapseAll(); scrollTo(0, 0) }),
    cmd('Expand all sections', 'expand', expandAll),
    cmd('Toggle sidebar', 'sidebar', () => $('#btnSide').click(), '⌘B'),
    cmd('Print / save as PDF', 'printer', actions.print, '⌘P'),
    cmd('Copy feedback (highlights + notes)', 'pen', () => copyFeedback(ws.current?.name || 'document'), '', 'reply claude review'),
    cmd('Copy document as Markdown', 'copy', async () => { if (!ws.current) return toast('Open a document first'); await copyText(await ws.current.read()); toast('Markdown copied') }, '', 'source raw'),
    cmd('Keyboard shortcuts', 'command', showHelp, '?', 'help keys'),
    cmd('Go to the start screen', 'book', () => $('.brand').click(), '', 'home close'),
    cmd('Clear recent documents', 'trash', actions.clearHistory, '', 'history privacy'),
    cmd('Increase text size', 'type', () => set('size', Math.min(24, get('size') + 1))),
    cmd('Decrease text size', 'type', () => set('size', Math.max(14, get('size') - 1))),
    cmd('Try the sample report', 'sparkle', actions.sample),
    cmd('Theme: Auto (follow system)', 'palette', () => set('theme', 'auto'), '', 'dark light'),
    ...THEMES.map((t) => cmd(`Theme: ${t.name}`, 'palette', () => set('theme', t.id), t.mode, 'colour color')),
    ...BACKGROUNDS.map((b) => cmd(`Background: ${b.name}`, 'sparkle', () => set('bg', b.id))),
  ]
  for (const d of ws.folder?.docs || []) items.push({ group: 'File', title: d.rel, icon: 'file', run: () => openDoc(d), hint: '' })
  for (const hd of outlineHeadings()) items.push({ group: 'Heading', title: hd.text, icon: 'hash', hint: `H${hd.level}`, run: () => goto(hd.el) })
  return items
}

/* ============================================================ keyboard */
const typing = (t) => /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable
const showHelp = () => { const d = $('#helpDlg'); if (!d.open) d.showModal() }
$('#helpDlg').addEventListener('click', (e) => { if (e.target.id === 'helpDlg') e.target.close() })

/** Jump to the next (+1) or previous (-1) visible heading. */
function stepHeading(dir) {
  const heads = outlineHeadings().map((x) => x.el).filter((el) => !el.parentElement.parentElement.closest('.sec.collapsed'))
  const y = (el) => el.getBoundingClientRect().top
  const next = dir > 0 ? heads.find((el) => y(el) > 90) : heads.findLast((el) => y(el) < 40)
  if (next) goto(next)
  else if (dir < 0) scrollTo({ top: 0, behavior: 'smooth' })
}
function currentSection() {
  const heads = outlineHeadings().map((x) => x.el).filter((el) => el.getClientRects().length && el.getBoundingClientRect().top < innerHeight * 0.4)
  return heads.at(-1)?.parentElement
}

addEventListener('keydown', (e) => {
  const mod = e.metaKey || e.ctrlKey
  const k = e.key.toLowerCase()
  if (mod && k === 'k') { e.preventDefault(); openPalette(paletteItems()) }
  else if (mod && k === 'o' && !e.shiftKey) { e.preventDefault(); actions.openFile() }
  else if (mod && k === 'f') { e.preventDefault(); openFind() }
  else if (mod && k === 'p') { e.preventDefault(); actions.print() }
  else if (mod && k === 'b') { e.preventDefault(); $('#btnSide').click() }
  else if (mod && (k === '=' || k === '+')) { e.preventDefault(); set('size', Math.min(24, get('size') + 1)) }
  else if (mod && k === '-') { e.preventDefault(); set('size', Math.max(14, get('size') - 1)) }
  else if (e.key === 'Escape') { hideBar(); setMenu(false); if (isFindOpen()) closeFind(); $('#lightbox').hidden = true; if (mobile.matches) closeMobile() }
  else if (mod || e.altKey || typing(e.target) || document.querySelector('dialog[open]')) return
  // single-key shortcuts
  else if (k === 'f') { e.preventDefault(); toggleFocus() }
  else if (k === 'j') stepHeading(1)
  else if (k === 'k') stepHeading(-1)
  else if (k === 'o') { const s = currentSection(); if (s) setCollapsed(s, !s.classList.contains('collapsed')) }
  else if (e.key === '?') showHelp()
  else if (e.key === '/') { e.preventDefault(); openFind() }
  else if (/^[1-5]$/.test(k)) highlightSelection(COLORS[+k - 1])
})

/* ============================================================ drag & drop, installed-app file handler */
let dragDepth = 0
addEventListener('dragenter', (e) => { if (e.dataTransfer?.types?.includes('Files')) { dragDepth++; document.body.classList.add('dragging') } })
addEventListener('dragleave', () => { if (--dragDepth <= 0) { dragDepth = 0; document.body.classList.remove('dragging') } })
addEventListener('dragover', (e) => e.preventDefault())
addEventListener('drop', async (e) => {
  e.preventDefault()
  dragDepth = 0
  document.body.classList.remove('dragging')
  const r = await fromDrop(e.dataTransfer).catch(fail)
  if (!r) return toast('Drop a Markdown file or a folder')
  if (r.folder) { setTab('files'); set('sidebar', true); toast(`${r.folder.docs.length} Markdown file${r.folder.docs.length === 1 ? '' : 's'} in “${r.folder.name}”`) }
  if (r.doc) openDoc(r.doc)
})
if ('launchQueue' in window) {
  window.launchQueue.setConsumer(async (p) => {
    const h = p.files?.[0]
    if (h && MD_RE.test(h.name)) openDoc(new Doc({ key: `file:${h.name}`, name: h.name, handle: h }))
  })
}

/* ============================================================ live reload (Chromium file handles) */
setInterval(async () => {
  const d = ws.current
  if (document.hidden || !d?.handle) return
  if (await d.changed()) openDoc(d, { reload: true })
}, 1500)

/* ============================================================ boot */
listen('folder', () => { syncStart(); if (!ws.current) showWelcomeScreen() })
/** The start screen stands alone: no empty sidebar or document-only buttons until there is something to show. */
function syncStart() { document.body.classList.toggle('start', !ws.current && !ws.folder && !ws.pending) }
async function showWelcomeScreen() {
  syncStart()
  const recents = await getRecents()
  if (!ws.current) showWelcome({ actions, recents }) // a document may have opened while we waited on storage
}

// After a deploy, an already-open tab may ask for a lazy chunk (Mermaid/KaTeX) whose hashed file no longer exists.
addEventListener('vite:preloadError', (e) => {
  e.preventDefault()
  toast('A new version is available. Reloading…')
  setTimeout(() => location.reload(), 900)
})

/** On startup: the demo link wins, otherwise re-open what was being read (without prompting for permission). */
async function boot() {
  const folder = restoreFolder().catch(() => {})
  if (new URLSearchParams(location.search).has('sample')) return actions.sample() // shareable demo link: ?sample
  await showWelcomeScreen()
  const last = get('remember') && await getLast()
  if (!last) return
  if (last.folder) await folder
  const d = await recentToDoc(last, { ask: false }).catch(() => null)
  if (d && !ws.current && token === 0) openDoc(d)
}

applyTheme()
applySidebar()
applyFocus()
history.replaceState(null, '')
registerSW({ immediate: true })
boot()
