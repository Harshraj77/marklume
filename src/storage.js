// Key/value persistence in IndexedDB (supports FileSystemHandles, which localStorage can't). Falls back to memory
// when IndexedDB is unavailable (e.g. some private-browsing modes), so the app still works for the session.
const mem = new Map()
let dbp
const db = () =>
  (dbp ??= new Promise((res, rej) => {
    if (!('indexedDB' in globalThis)) return rej(new Error('IndexedDB unavailable'))
    const r = indexedDB.open('mdreader', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('kv')
    r.onsuccess = () => res(r.result)
    r.onerror = () => rej(r.error)
  }))

async function run(mode, fn, fallback) {
  try {
    const d = await db()
    return await new Promise((res, rej) => {
      const t = d.transaction('kv', mode)
      const req = fn(t.objectStore('kv'))
      t.oncomplete = () => res(req?.result)
      t.onerror = () => rej(t.error)
      t.onabort = () => rej(t.error)
    })
  } catch {
    return fallback()
  }
}

export const kvGet = (k) => run('readonly', (s) => s.get(k), () => mem.get(k))
export const kvSet = (k, v) => run('readwrite', (s) => s.put(v, k), () => void mem.set(k, v))
export const kvDel = (k) => run('readwrite', (s) => s.delete(k), () => void mem.delete(k))
