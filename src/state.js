// Settings: a tiny observable store persisted to localStorage.
const KEY = 'mdr.settings.v1'
export const DEFAULTS = { theme: 'auto', bg: 'stars', font: 'sans', size: 18, spacing: 'comfortable', colour: 'vivid', width: 'medium', sidebar: true, tab: 'files', focus: false, remember: true, changes: true, remoteImages: false }

let data = { ...DEFAULTS }
try { data = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(KEY) || '{}') } } catch { /* private mode / corrupt */ }

const subs = new Map()
export const get = (k) => data[k]
export function set(k, v) {
  if (data[k] === v) return
  data[k] = v
  try { localStorage.setItem(KEY, JSON.stringify(data)) } catch { /* storage full or blocked: keep in memory */ }
  ;[...(subs.get(k) || []), ...(subs.get('*') || [])].forEach((fn) => fn(v, k))
}
/** Subscribe to one key (or '*' for all). Returns an unsubscribe function. */
export function on(k, fn) {
  if (!subs.has(k)) subs.set(k, new Set())
  subs.get(k).add(fn)
  return () => subs.get(k).delete(fn)
}

// A minimal event bus for app-level events (doc opened, folder changed, …)
const bus = new Map()
export const emit = (name, detail) => (bus.get(name) || []).forEach((fn) => fn(detail))
export const listen = (name, fn) => {
  if (!bus.has(name)) bus.set(name, [])
  bus.get(name).push(fn)
}
