import { useCallback, useEffect, useRef, useState } from 'react'
import { pageLeaving, supabase } from '../supabase.js'
import { uid, useToast } from '../util.jsx'
import { dequeue, enqueue, insertNote, isNetworkError, queued } from '../offline.js'
import { LABEL_COLORS, TIE_COLORS } from '../ui/palette.js'
import { shown, t } from '../i18n/index.js'

// First colour index not used yet, else the next one round the palette.
const nextIndex = (used, size) => { for (let i = 0; i < size; i++) if (!used.includes(i)) return i; return used.length % size }

/* Everything under one book, with optimistic writes. Callers show a returned error string inline.
   Deletes wait ~6s behind an Undo toast before the request is sent. */
export function useBookData(bookId) {
  const toast = useToast()
  const [s, setS] = useState({ ready: false, error: '', book: null, tieTypes: [], characters: [], ties: [], labels: [], notes: [], words: [] })
  const alive = useRef(true)
  const pos = useRef({ t: null, pend: {} })
  const latest = useRef(null)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const set = patch => alive.current && setS(x => ({ ...x, ...(typeof patch === 'function' ? patch(x) : patch) }))

  const reload = useCallback(async () => {
    const q = t => supabase.from(t).select('*').eq('book_id', bookId)
    let res
    try {
      res = await Promise.all([
        supabase.from('books').select('*').eq('id', bookId).is('deleted_at', null).maybeSingle(),
        q('tie_types').order('name'), q('characters').order('name'), q('ties'),
        q('note_labels').order('sort'),
        supabase.from('notes').select('*, note_characters(character_id)').eq('book_id', bookId).order('created_at', { ascending: false }),
        q('words').order('created_at', { ascending: false }),
      ])
    } catch { return set({ error: t('Could not load this book. Check your connection and try again.') }) }
    const [b, tt, ch, ti, lb, nt, wd] = res
    const fail = res.find(r => r.error)
    if (fail) return set({ error: t('Could not load this book. Check your connection and try again.') })
    if (!b.data) return set({ error: t('That book was not found. It may have been deleted.') })
    // keep any locally queued (not yet sent) notes visible
    const pending = (await queued()).filter(o => o.row.book_id === bookId).map(o => ({ ...o.row, mentions: o.charIds, pending: true }))
    const server = nt.data.map(n => ({ ...n, mentions: (n.note_characters || []).map(x => x.character_id) }))
    const ids = new Set(server.map(n => n.id))
    set({ ready: true, error: '', book: b.data, tieTypes: tt.data, characters: ch.data, ties: ti.data, labels: lb.data,
      notes: pending.filter(p => !ids.has(p.id)).concat(server), words: wd.data })
  }, [bookId])  // eslint-disable-line
  useEffect(() => {
    reload()
    supabase.from('books').update({ last_opened_at: new Date().toISOString() }).eq('id', bookId).then(() => {}, () => {})
  }, [reload, bookId])

  // report a failed write inline via the returned message
  const run = async (promise) => {
    try { const { error } = await promise; return error ? (isNetworkError(error) ? t('You are offline. Try again when you are back online.') : t('Could not save that. Try again in a moment.')) : '' }
    catch { return t('You are offline. Try again when you are back online.') }
  }

  // Deleting waits ~6s so Undo can cancel before anything is sent.
  const deferDelete = (message, hide, restore, commit) => {
    hide()
    toast(message, { undo: restore, commit: async () => { const e = await commit(); if (e) restore() }, ms: 6000 })
  }

  const api = {
    ...s, reload,

    /* book */
    async updateBook(patch) {
      const prev = s.book
      set(x => ({ book: { ...x.book, ...patch } }))
      const err = await run(supabase.from('books').update(patch).eq('id', bookId))
      if (err) set({ book: prev })
      return err
    },

    /* notes */
    // page is optional: '' or null saves a note without a page. The database sets updated_at.
    async addNote({ page, body, quote, labelId, mentions }) {
      const row = { id: uid(), book_id: bookId, page: page ? Number(page) : null, body: body || null, quote: quote || null, label_id: labelId || null, created_at: new Date().toISOString() }
      set(x => ({ notes: [{ ...row, updated_at: row.created_at, mentions }, ...x.notes] }))
      try { await insertNote(row, mentions); return { ok: true, id: row.id } }
      catch (e) {
        if (isNetworkError(e)) { await enqueue({ id: row.id, row, charIds: mentions }); set(x => ({ notes: x.notes.map(n => n.id === row.id ? { ...n, pending: true } : n) })); return { ok: true, queued: true, id: row.id } }
        set(x => ({ notes: x.notes.filter(n => n.id !== row.id) }))
        return { ok: false, message: t('Could not save the note. Try again in a moment.') }
      }
    },
    // Undo straight after a save: the note goes at once, from the queue too if it was saved offline.
    async unsaveNote(id) {
      const n = latest.current.notes.find(x => x.id === id)
      if (!n) return ''
      set(x => ({ notes: x.notes.filter(y => y.id !== id) }))
      if (n.pending) {
        await dequeue(id).catch(() => {})
        // in case a flush sent it meanwhile; offline, there is nothing on the server to remove
        supabase.from('notes').delete().eq('id', id).then(() => {}, () => {})
        return ''
      }
      const err = await run(supabase.from('notes').delete().eq('id', id))
      if (err) set(x => ({ notes: [n, ...x.notes] }))
      return err
    },
    async updateNote(id, patch, mentions) {
      const prev = s.notes.find(n => n.id === id)
      // the database moves updated_at only when the words or the page change; show the same here
      const changed = ['body', 'quote', 'page'].some(k => k in patch && (patch[k] ?? null) !== (prev[k] ?? null))
      const local = changed ? { ...patch, updated_at: new Date().toISOString() } : patch
      set(x => ({ notes: x.notes.map(n => n.id === id ? { ...n, ...local, mentions } : n) }))
      let err = await run(supabase.from('notes').update(patch).eq('id', id))
      if (!err) {
        err = await run(supabase.from('note_characters').delete().eq('note_id', id))
        if (!err && mentions.length) err = await run(supabase.from('note_characters').insert(mentions.map(character_id => ({ note_id: id, character_id }))))
      }
      if (err) set(x => ({ notes: x.notes.map(n => n.id === id ? prev : n) }))
      return err
    },
    removeNote(n) {
      deferDelete(t('Note removed'),
        () => set(x => ({ notes: x.notes.filter(y => y.id !== n.id) })),
        () => set(x => ({ notes: [n, ...x.notes].sort((a, b) => (b.created_at > a.created_at ? 1 : -1)) })),
        () => run(supabase.from('notes').delete().eq('id', n.id)))
    },

    /* labels */
    async addLabel(name) {
      const row = { id: uid(), book_id: bookId, name, color_index: nextIndex(s.labels.map(l => l.color_index), LABEL_COLORS.length), sort: s.labels.reduce((m, l) => Math.max(m, l.sort + 1), 0) }
      set(x => ({ labels: [...x.labels, row] }))
      const err = await run(supabase.from('note_labels').insert(row))
      if (err) set(x => ({ labels: x.labels.filter(l => l.id !== row.id) }))
      return err
    },
    async updateLabel(id, patch) {
      const prev = s.labels.find(l => l.id === id)
      set(x => ({ labels: x.labels.map(l => l.id === id ? { ...l, ...patch } : l) }))
      const err = await run(supabase.from('note_labels').update(patch).eq('id', id))
      if (err) set(x => ({ labels: x.labels.map(l => l.id === id ? prev : l) }))
      return err
    },
    removeLabel(l) {
      const affected = s.notes.filter(n => n.label_id === l.id).map(n => n.id)
      deferDelete(t('“{name}” label removed', { name: shown(l.name) }),
        () => set(x => ({ labels: x.labels.filter(y => y.id !== l.id), notes: x.notes.map(n => n.label_id === l.id ? { ...n, label_id: null } : n) })),
        () => set(x => ({ labels: [...x.labels, l].sort((a, b) => a.sort - b.sort), notes: x.notes.map(n => affected.includes(n.id) ? { ...n, label_id: l.id } : n) })),
        () => run(supabase.from('note_labels').delete().eq('id', l.id)))
    },

    /* characters */
    async addCharacter(c, at) {
      const n = s.characters.length
      const row = { id: uid(), book_id: bookId, aliases: [], ...c, x: Math.round(at?.x ?? 200 + (n % 4) * 220), y: Math.round(at?.y ?? 120 + Math.floor(n / 4) * 120) }
      set(x => ({ characters: [...x.characters, row] }))
      const err = await run(supabase.from('characters').insert(row))
      if (err) set(x => ({ characters: x.characters.filter(y => y.id !== row.id) }))
      return err ? { err } : { id: row.id }
    },
    async updateCharacter(id, patch) {
      const prev = latest.current.characters.find(c => c.id === id)
      set(x => ({ characters: x.characters.map(c => c.id === id ? { ...c, ...patch } : c) }))
      const err = await run(supabase.from('characters').update(patch).eq('id', id))
      if (err) set(x => ({ characters: x.characters.map(c => c.id === id ? prev : c) }))
      return err
    },
    // positions are applied locally while dragging; one batched upsert ~600ms after the last move
    setPositions(moves) {
      set(x => ({ characters: x.characters.map(c => moves[c.id] ? { ...c, ...moves[c.id] } : c) }))
      const p = pos.current
      clearTimeout(p.t); p.pend = { ...p.pend, ...moves }
      p.t = setTimeout(async () => {
        const pend = p.pend; p.pend = {}
        const rows = Object.entries(pend).map(([id, xy]) => {
          const c = latest.current.characters.find(y => y.id === id)
          return c && { ...c, x: Math.round(xy.x), y: Math.round(xy.y) }
        }).filter(Boolean)
        if (rows.length) await supabase.from('characters').upsert(rows, { onConflict: 'id' }).then(() => {}, () => {})
      }, 600)
    },
    removeCharacter(c) {
      const gone = s.ties.filter(t => t.from_character_id === c.id || t.to_character_id === c.id)
      const mentions = s.notes.filter(n => n.mentions?.includes(c.id)).map(n => n.id)
      deferDelete(t('{name} removed', { name: c.name }),
        () => set(x => ({ characters: x.characters.filter(y => y.id !== c.id), ties: x.ties.filter(t => !gone.includes(t)), notes: x.notes.map(n => n.mentions?.includes(c.id) ? { ...n, mentions: n.mentions.filter(m => m !== c.id) } : n) })),
        () => set(x => ({ characters: [...x.characters, c], ties: [...x.ties, ...gone], notes: x.notes.map(n => mentions.includes(n.id) ? { ...n, mentions: [...(n.mentions || []), c.id] } : n) })),
        () => run(supabase.from('characters').delete().eq('id', c.id)))
    },

    /* ties */
    async addTie(from, to, tie_type_id, label = '', both_ways = false) {
      const row = { id: uid(), book_id: bookId, from_character_id: from, to_character_id: to, tie_type_id: tie_type_id || null, label, both_ways }
      set(x => ({ ties: [...x.ties, row] }))
      const err = await run(supabase.from('ties').insert(row))
      if (err) set(x => ({ ties: x.ties.filter(t => t.id !== row.id) }))
      return err ? { err } : { id: row.id }
    },
    async updateTie(id, patch) {
      const prev = latest.current.ties.find(t => t.id === id)
      set(x => ({ ties: x.ties.map(t => t.id === id ? { ...t, ...patch } : t) }))
      const err = await run(supabase.from('ties').update(patch).eq('id', id))
      if (err) set(x => ({ ties: x.ties.map(t => t.id === id ? prev : t) }))
      return err
    },
    removeTie(t, { quiet } = {}) {
      if (quiet) { // a tie the reader just drew and cancelled: no Undo needed
        set(x => ({ ties: x.ties.filter(y => y.id !== t.id) }))
        return run(supabase.from('ties').delete().eq('id', t.id))
      }
      deferDelete(t('Tie removed'),
        () => set(x => ({ ties: x.ties.filter(y => y.id !== t.id) })),
        () => set(x => ({ ties: [...x.ties, t] })),
        () => run(supabase.from('ties').delete().eq('id', t.id)))
    },
    // A→B and B→A become one two-way tie: keep turns both ways with the chosen words, drop goes (Undo restores both).
    mergeTies(keep, drop, label) {
      deferDelete(t('Merged into one two-way tie'),
        () => set(x => ({ ties: x.ties.filter(t => t.id !== drop.id).map(t => t.id === keep.id ? { ...t, both_ways: true, label } : t) })),
        () => set(x => ({ ties: [...x.ties.filter(t => t.id !== keep.id && t.id !== drop.id), keep, drop] })),
        async () => {
          // send what the tie is now, in case it was edited during the Undo window
          const cur = latest.current.ties.find(t => t.id === keep.id) || { both_ways: true, label }
          const turn = () => run(supabase.from('ties').update({ both_ways: cur.both_ways, label: cur.label }).eq('id', keep.id))
          const del = () => run(supabase.from('ties').delete().eq('id', drop.id))
          // Leaving the page: send both now, since nothing sent after the first reply would get out.
          if (pageLeaving()) return (await Promise.all([turn(), del()])).find(Boolean) || ''
          return (await turn()) || del()
        })
    },

    /* tie types */
    async addTieType(name) {
      const row = { id: uid(), book_id: bookId, name, color_index: nextIndex(s.tieTypes.map(t => t.color_index), TIE_COLORS.length) }
      set(x => ({ tieTypes: [...x.tieTypes, row] }))
      const err = await run(supabase.from('tie_types').insert(row))
      if (err) set(x => ({ tieTypes: x.tieTypes.filter(t => t.id !== row.id) }))
      return err
    },
    async updateTieType(id, patch) {
      const prev = latest.current.tieTypes.find(t => t.id === id)
      set(x => ({ tieTypes: x.tieTypes.map(t => t.id === id ? { ...t, ...patch } : t) }))
      const err = await run(supabase.from('tie_types').update(patch).eq('id', id))
      if (err) set(x => ({ tieTypes: x.tieTypes.map(t => t.id === id ? prev : t) }))
      return err
    },
    removeTieType(tt) {
      const affected = s.ties.filter(t => t.tie_type_id === tt.id).map(t => t.id)
      deferDelete(affected.length ? t('“{name}” removed. Its ties are now Untyped.', { name: tt.name }) : t('“{name}” removed', { name: tt.name }),
        () => set(x => ({ tieTypes: x.tieTypes.filter(t => t.id !== tt.id), ties: x.ties.map(t => affected.includes(t.id) ? { ...t, tie_type_id: null } : t) })),
        () => set(x => ({ tieTypes: [...x.tieTypes, tt], ties: x.ties.map(t => affected.includes(t.id) ? { ...t, tie_type_id: tt.id } : t) })),
        () => run(supabase.from('tie_types').delete().eq('id', tt.id)))
    },
    // Copy the tie types another book has and this one lacks (by name). Returns { n } or { err }.
    async copyTieTypes(fromBookId) {
      const { data, error } = await supabase.from('tie_types').select('*').eq('book_id', fromBookId).then(r => r, () => ({ error: true }))
      if (error) return { err: t('Could not read that book’s tie types. Try again in a moment.') }
      const have = s.tieTypes.map(t => t.name.toLowerCase())
      const rows = data.filter(t => !have.includes(t.name.toLowerCase())).map(t => ({ id: uid(), book_id: bookId, name: t.name, color_index: t.color_index }))
      if (!rows.length) return { n: 0 }
      set(x => ({ tieTypes: [...x.tieTypes, ...rows] }))
      const err = await run(supabase.from('tie_types').insert(rows))
      if (err) { const ids = rows.map(r => r.id); set(x => ({ tieTypes: x.tieTypes.filter(t => !ids.includes(t.id)) })); return { err } }
      return { n: rows.length }
    },

    /* words */
    async addWord(word) {
      if (s.words.some(w => w.word.toLowerCase() === word.toLowerCase())) return t('That word is already in your list.')
      const row = { id: uid(), book_id: bookId, word, created_at: new Date().toISOString() }
      set(x => ({ words: [row, ...x.words] }))
      const err = await run(supabase.from('words').insert(row))
      if (err) set(x => ({ words: x.words.filter(w => w.id !== row.id) }))
      return err
    },
    removeWord(w) {
      deferDelete(t('“{name}” removed', { name: w.word }),
        () => set(x => ({ words: x.words.filter(y => y.id !== w.id) })),
        () => set(x => ({ words: [...x.words, w].sort((a, b) => (b.created_at > a.created_at ? 1 : -1)) })),
        () => run(supabase.from('words').delete().eq('id', w.id)))
    },
  }
  latest.current = s
  return api
}
