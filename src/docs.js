// Where documents come from: single files, folders, drag-and-drop, pasted text and the installed-app file handler.
//
// Chromium browsers (Chrome, Edge, Brave, Arc…) use the File System Access API: handles can be remembered across
// visits, files live-reload when they change on disk, and relative images/links inside a folder resolve.
// Firefox and Safari fall back to plain <input type=file> pickers + drag-and-drop (read-once, no live reload).
import { kvDel, kvGet, kvSet } from './storage.js'
import { emit, get } from './state.js'
import { hash } from './changes.js'

export const MD_RE = /\.(md|markdown|mdown|mkd|mdx|txt)$/i
export const FOLDER_RE = /\.(md|markdown|mdown|mkd|mdx)$/i
const SKIP_DIRS = new Set(['node_modules', 'dist', 'build'])
const MAX_FILES = 3000
const MAX_DEPTH = 8

export const canPickFiles = typeof window !== 'undefined' && 'showOpenFilePicker' in window
export const canPickFolders = typeof window !== 'undefined' && 'showDirectoryPicker' in window

/** A readable Markdown document. */
export class Doc {
  constructor({ key, name, rel = '', folder = '', file = null, handle = null }) {
    Object.assign(this, { key, name, rel, folder, file, handle, mtime: 0 })
  }
  get label() { return this.rel || this.name }
  async read() {
    const f = this.handle ? await this.handle.getFile() : this.file
    this.mtime = f.lastModified
    return f.text()
  }
  /** True if the file changed on disk since it was last read (handle-backed docs only). */
  async changed() {
    if (!this.handle) return false
    try { return (await this.handle.getFile()).lastModified !== this.mtime } catch { return false }
  }
}

export const docFromText = (name, text, key = `text:${name}`) => new Doc({ key, name, file: new File([text], name, { type: 'text/markdown' }) })

/** A pasted note gets its own identity and a name from its first heading, so notes don't share highlights. */
export function docFromPaste(text) {
  const title = /^#{1,3}[ \t]+(.+?)[ \t#]*$/m.exec(text)?.[1].replace(/[*_`\[\]]/g, '').replace(/[\\/:]/g, '-').slice(0, 60).trim()
  return docFromText(`${title || 'Pasted note'}.md`, text, `paste:${hash(text)}`)
}
export const docFromFile = (file) => new Doc({ key: `file:${file.name}`, name: file.name, file })
export const docFromHandle = (handle) => new Doc({ key: `file:${handle.name}`, name: handle.name, handle })

/** Workspace state. `folder` = { name, docs, byRel, dh|null, all: Map|null } */
export const ws = { folder: null, pending: null, current: null }

async function ensureRead(h) {
  if (!h.queryPermission) return true
  if ((await h.queryPermission({ mode: 'read' })) === 'granted') return true
  return (await h.requestPermission({ mode: 'read' })) === 'granted'
}

/* ------------------------------------------------------------------ pickers */
export async function pickFile() {
  if (canPickFiles) {
    try {
      const [h] = await showOpenFilePicker({ types: [{ description: 'Markdown', accept: { 'text/markdown': ['.md', '.markdown', '.mdown', '.mkd', '.mdx'], 'text/plain': ['.txt'] } }] })
      return (await ensureRead(h)) ? docFromHandle(h) : null
    } catch (e) { if (e.name === 'AbortError') return null; throw e }
  }
  const files = await inputPick(document.getElementById('fileInput'))
  return files[0] ? docFromFile(files[0]) : null
}

export async function pickFolder() {
  if (canPickFolders) {
    try { return await loadFolderHandle(await showDirectoryPicker({ mode: 'read' })) }
    catch (e) { if (e.name === 'AbortError') return null; throw e }
  }
  const files = await inputPick(document.getElementById('folderInput'))
  return files.length ? loadFolderFiles(files) : null
}

function inputPick(input) {
  return new Promise((res) => {
    input.value = ''
    input.onchange = () => res([...input.files])
    input.oncancel = () => res([])
    input.click()
  })
}

/* ------------------------------------------------------------------ folders */
async function scanDir(dh, prefix, out, depth) {
  for await (const [name, h] of dh.entries()) {
    if (out.length >= MAX_FILES) return out
    if (name.startsWith('.') || SKIP_DIRS.has(name)) continue
    if (h.kind === 'directory') { if (depth < MAX_DEPTH) await scanDir(h, `${prefix}${name}/`, out, depth + 1) }
    else if (FOLDER_RE.test(name)) out.push({ rel: prefix + name, h })
  }
  return out
}

function setFolder(name, docs, extra) {
  docs.sort((a, b) => a.rel.localeCompare(b.rel, undefined, { numeric: true, sensitivity: 'base' }))
  ws.folder = { name, docs, byRel: new Map(docs.map((d) => [d.rel, d])), dh: null, all: null, ...extra }
  ws.pending = null
  blobCache.forEach((u) => URL.revokeObjectURL(u))
  blobCache.clear()
  emit('folder', ws.folder)
  return ws.folder
}

export async function loadFolderHandle(dh, { remember = true } = {}) {
  if (!(await ensureRead(dh))) return null
  const list = await scanDir(dh, '', [], 0)
  const docs = list.map(({ rel, h }) => new Doc({ key: `dir:${dh.name}/${rel}`, name: rel.split('/').pop(), rel, folder: dh.name, handle: h }))
  const f = setFolder(dh.name, docs, { dh })
  if (remember) await kvSet('folder', dh)
  return f
}

/** Fallback for browsers without showDirectoryPicker: the files come from <input webkitdirectory>. */
export function loadFolderFiles(files) {
  const all = new Map()
  let name = ''
  for (const f of files) {
    const parts = (f.webkitRelativePath || f.name).split('/')
    name = parts[0]
    all.set(parts.slice(1).join('/'), f)
  }
  const docs = []
  for (const [rel, file] of all) {
    const segs = rel.split('/')
    const hiddenDir = segs.slice(0, -1).some((s) => s.startsWith('.') || SKIP_DIRS.has(s))
    if (hiddenDir || segs.at(-1).startsWith('.') || !FOLDER_RE.test(rel)) continue
    if (docs.length >= MAX_FILES) break
    docs.push(new Doc({ key: `dir:${name}/${rel}`, name: segs.at(-1), rel, folder: name, file }))
  }
  return setFolder(name, docs, { all })
}

export async function rescanFolder() {
  const f = ws.folder
  if (f?.dh) return loadFolderHandle(f.dh, { remember: false })
  return f
}

export async function forgetFolder() {
  ws.folder = null
  ws.pending = null
  await kvDel('folder')
  emit('folder', null)
}

/** On startup: re-open the remembered folder if the browser still lets us read it, else offer a one-click reconnect. */
export async function restoreFolder() {
  const dh = await kvGet('folder')
  if (!dh || !dh.queryPermission) return
  try {
    if ((await dh.queryPermission({ mode: 'read' })) === 'granted') await loadFolderHandle(dh, { remember: false })
    else { ws.pending = dh; emit('folder', null) }
  } catch { /* handle no longer valid */ }
}

export async function reconnectFolder() {
  const dh = ws.pending
  if (!dh) return null
  return loadFolderHandle(dh, { remember: false })
}

/* ------------------------------------------------------------------ recents + last session */
const MAX_STORED = 1_500_000 // characters of a handle-less document kept so it can be re-opened

export async function getRecents() { return (await kvGet('recents')) || [] }

/** Remember what was just read (on this device only), unless the reader turned that off. */
export async function remember(doc, text) {
  if (!get('remember')) return
  const entry = { key: doc.key, name: doc.name, ts: Date.now() }
  if (doc.folder) Object.assign(entry, { folder: doc.folder, rel: doc.rel })
  else if (doc.handle) entry.handle = doc.handle
  else if (text.length <= MAX_STORED) entry.text = text
  else return
  await kvSet('last', entry)
  if (doc.folder || doc.key === SAMPLE_KEY) return // folder files are reached through the folder
  const list = (await getRecents()).filter((r) => r.key !== doc.key)
  list.unshift(entry)
  await kvSet('recents', list.slice(0, 10))
}
export const SAMPLE_KEY = 'text:Sample report.md'
export const forgetLast = () => kvDel('last')
export async function clearHistory() { await kvDel('last'); await kvDel('recents') }

/** `ask: false` (used on startup) never triggers a permission prompt. */
export async function recentToDoc(r, { ask = true } = {}) {
  if (r.folder) return ws.folder?.name === r.folder ? ws.folder.byRel.get(r.rel) || null : null
  if (r.handle) {
    if (!ask && (await r.handle.queryPermission?.({ mode: 'read' })) !== 'granted') return null
    return (await ensureRead(r.handle)) ? docFromHandle(r.handle) : null
  }
  return typeof r.text === 'string' ? docFromText(r.name, r.text, r.key) : null
}
export const getLast = () => kvGet('last')
export async function removeRecent(key) { await kvSet('recents', (await getRecents()).filter((r) => r.key !== key)) }

/* ------------------------------------------------------------------ drag & drop / file handler */
export async function fromDrop(dt) {
  // DataTransfer is only readable synchronously: take everything before the first await.
  const files = [...(dt.files || [])]
  const handles = [...(dt.items || [])].filter((it) => it.kind === 'file' && it.getAsFileSystemHandle).map((it) => it.getAsFileSystemHandle())
  const got = (await Promise.all(handles)).filter(Boolean)
  const dir = got.find((h) => h.kind === 'directory')
  if (dir) { const f = await loadFolderHandle(dir); return f && { folder: f } }
  const md = got.filter((h) => h.kind === 'file' && MD_RE.test(h.name))
  const docs = md.length
    ? md.map((h) => ({ name: h.name, handle: h }))
    : files.filter((f) => MD_RE.test(f.name)).map((f) => ({ name: f.name, file: f }))
  if (!docs.length) return null
  if (docs.length === 1) return { doc: docs[0].handle ? docFromHandle(docs[0].handle) : docFromFile(docs[0].file) }
  const name = 'Dropped files'
  const folder = setFolder(name, docs.map((d) => new Doc({ key: `file:${d.name}`, rel: d.name, folder: name, ...d })), {})
  return { folder, doc: folder.docs[0] }
}

/* ------------------------------------------------------------------ relative links & images inside a folder */
/** Resolve `href` relative to the folder-relative path `fromRel`. Returns null if it escapes the folder. */
export function resolveRel(fromRel, href) {
  if (href.startsWith('/')) return null
  const parts = fromRel.split('/').slice(0, -1)
  let path
  try { path = decodeURIComponent(href.split('#')[0].split('?')[0]) } catch { return null }
  for (const seg of path.split('/')) {
    if (seg === '..') { if (!parts.length) return null; parts.pop() }
    else if (seg && seg !== '.') parts.push(seg)
  }
  return parts.join('/')
}

const blobCache = new Map()
/** Object URL for a file inside the open folder (used for relative <img> sources). */
export async function blobUrlFor(rel) {
  const f = ws.folder
  if (!f || !rel) return null
  if (blobCache.has(rel)) return blobCache.get(rel)
  try {
    let file
    if (f.all) file = f.all.get(rel)
    else if (f.dh) {
      const parts = rel.split('/')
      let d = f.dh
      for (const p of parts.slice(0, -1)) d = await d.getDirectoryHandle(p)
      file = await (await d.getFileHandle(parts.at(-1))).getFile()
    }
    if (!file) return null
    const url = URL.createObjectURL(file)
    blobCache.set(rel, url)
    return url
  } catch { return null }
}
