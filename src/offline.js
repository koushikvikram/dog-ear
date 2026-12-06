// Tiny IndexedDB queue for notes captured with no signal.
// Rows carry client-made UUIDs, so a retried flush is an upsert and never a duplicate.
// A queued note is only ever dropped once it is saved, or once its book is confirmed gone.
import { supabase } from './supabase.js'

const DB = 'dogear', STORE = 'queue'
const open = () => new Promise((res, rej) => {
  const r = indexedDB.open(DB, 1)
  r.onupgradeneeded = () => r.result.createObjectStore(STORE, { keyPath: 'id' })
  r.onsuccess = () => res(r.result)
  r.onerror = () => rej(r.error)
})
const tx = async (mode, fn) => {
  const db = await open()
  return new Promise((res, rej) => {
    const t = db.transaction(STORE, mode), s = t.objectStore(STORE), out = fn(s)
    t.oncomplete = () => res(out && out.result)
    t.onerror = () => rej(t.error)
  })
}
// Rows queued before highlights became notes say `note` where they now say `body`. Every reader of the queue
// gets the new shape, so an old row shows its text while it waits and is sent to the right column.
// Nothing in IndexedDB is rewritten: an old row is converted each time it is read, until it is sent.
const upgrade = op => {
  if (!op?.row || !('note' in op.row) || 'body' in op.row) return op
  const { note, ...row } = op.row
  return { ...op, row: { ...row, body: note } }
}
export const queued = () => tx('readonly', s => s.getAll()).then(ops => (ops || []).map(upgrade)).catch(() => [])
export const enqueue = op => tx('readwrite', s => s.put(op))
const drop = id => tx('readwrite', s => s.delete(id))
// Undo of a note saved offline: it never leaves the device.
export const dequeue = drop

export const isNetworkError = e =>
  !navigator.onLine || /failed to fetch|networkerror|load failed|network request failed/i.test(e?.message || '')

// The session is missing, expired or refused: signing in again fixes it, so the row is kept.
const isAuthError = e =>
  /^PGRST30/.test(e?.code || '') || e?.status === 401 || /jwt|token|not authenticated|unauthori[sz]ed/i.test(e?.message || '')

export async function insertNote(row, charIds) {
  const { error } = await supabase.from('notes').upsert(row, { onConflict: 'id' })
  if (error) throw error
  if (!charIds.length) return
  const { error: e2 } = await supabase.from('note_characters').upsert(
    charIds.map(character_id => ({ note_id: row.id, character_id })),
    { onConflict: 'note_id,character_id', ignoreDuplicates: true })
  if (!e2) return
  // 23503: a tagged character was removed in the meantime. Keep the note and the characters still there.
  if (e2.code === '23503') {
    const { data, error: e3 } = await supabase.from('characters').select('id').in('id', charIds)
    if (e3) throw e3
    const still = charIds.filter(id => data.some(c => c.id === id))
    if (still.length < charIds.length) return insertNote(row, still)
  }
  throw e2
}

// True only when the reader's own books, read with a working session, no longer include this one
// (purged after deletion). A failed or unclear check counts as "not gone", so the row is kept.
async function bookGone(bookId) {
  try {
    const { data, error } = await supabase.from('books').select('id').eq('id', bookId).maybeSingle()
    return !error && !data
  } catch { return false }
}

async function run() {
  let session = null
  try { session = (await supabase.auth.getSession()).data.session } catch { /* storage unavailable */ }
  // Signed out: sending now would only be refused by Row Level Security. Wait for the next sign-in.
  if (!session) return { sent: 0, left: (await queued()).length }
  let sent = 0
  for (const op of await queued()) {
    try { await insertNote(op.row, op.charIds); await drop(op.id); sent++ }
    catch (e) {
      if (isNetworkError(e) || isAuthError(e)) break   // try again later; nothing is lost
      if (await bookGone(op.row.book_id)) await drop(op.id)
      // Anything else stays queued (and counted as waiting) and is retried on the next flush,
      // so one stuck row never blocks the ones behind it and never disappears unseen.
    }
  }
  return { sent, left: (await queued()).length }
}

// Sends everything waiting. Returns { sent, left }. Calls that overlap share one run,
// so the app-wide and the Book screen's "online" handlers never send the same row twice at once.
let running = null
export function flush() {
  if (!running) running = run().finally(() => { running = null })
  return running
}
