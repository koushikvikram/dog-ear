import { useCallback, useState } from 'react'
import { supabase } from '../supabase.js'
import { uid, useToast } from '../util.jsx'
import { isNetworkError } from '../offline.js'
import { COVER_COLORS } from '../ui/palette.js'
import { t } from '../i18n/index.js'

// First colour index not used yet, else the next one round the palette.
const nextIndex = (used, size) => { for (let i = 0; i < size; i++) if (!used.includes(i)) return i; return used.length % size }
const OFFLINE = () => t('You are offline. Try again when you are back online.')
const DUP = () => t('You already have a collection with that name.')
const idsOf = b => b.collection_ids || []

/* The reader's collections, and which books are in them. books / setBooks are the Library's list
   (each book carries collection_ids). Writes are optimistic; callers show a returned error inline. */
export function useCollections(books, setBooks) {
  const toast = useToast()
  const [cols, setCols] = useState(null)   // null until loaded
  const [ok, setOk] = useState(true)       // false: collections could not load (for example, the migration is not applied)

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('collections').select('*').order('sort').order('name').then(r => r, () => ({ error: true }))
    if (error) { setOk(false); setCols([]) } else { setOk(true); setCols(data) }
  }, [])

  const run = async promise => {
    try {
      const { error } = await promise
      if (!error) return ''
      return isNetworkError(error) ? OFFLINE() : error.code === '23505' ? DUP() : t('Could not save that. Try again in a moment.')
    } catch { return OFFLINE() }
  }
  const list = cols || []
  const setIds = (bookId, fn) => setBooks(bs => bs && bs.map(b => (b.id === bookId ? { ...b, collection_ids: fn(idsOf(b)) } : b)))

  return {
    cols: list, loaded: cols !== null, ok, load,

    async add(name) {
      const row = { id: uid(), name, color_index: nextIndex(list.map(c => c.color_index), COVER_COLORS.length), sort: list.reduce((m, c) => Math.max(m, c.sort + 1), 0) }
      setCols(x => [...x, row])
      const err = await run(supabase.from('collections').insert(row))
      if (err) setCols(x => x.filter(c => c.id !== row.id))
      return err ? { err } : { id: row.id }
    },

    async update(id, patch) {
      const prev = list.find(c => c.id === id)
      setCols(x => x.map(c => (c.id === id ? { ...c, ...patch } : c)))
      const err = await run(supabase.from('collections').update(patch).eq('id', id))
      if (err) setCols(x => x.map(c => (c.id === id ? prev : c)))
      return err
    },

    // Gone at once with Undo; the delete is sent about 6 seconds later. Its books stay, out of this collection.
    remove(c) {
      const had = (books || []).filter(b => idsOf(b).includes(c.id)).map(b => b.id)
      const restore = () => {
        setCols(x => [...x.filter(y => y.id !== c.id), c].sort((a, b) => a.sort - b.sort || a.name.localeCompare(b.name)))
        setBooks(bs => bs && bs.map(b => (had.includes(b.id) && !idsOf(b).includes(c.id) ? { ...b, collection_ids: [...idsOf(b), c.id] } : b)))
      }
      setCols(x => x.filter(y => y.id !== c.id))
      setBooks(bs => bs && bs.map(b => (idsOf(b).includes(c.id) ? { ...b, collection_ids: idsOf(b).filter(id => id !== c.id) } : b)))
      toast(t('“{name}” deleted. Its books are kept.', { name: c.name }), {
        undo: restore, ms: 6000,
        commit: async () => { if (await run(supabase.from('collections').delete().eq('id', c.id))) restore() },
      })
    },

    // Put one book in or take it out of one collection.
    async toggle(bookId, colId, on) {
      setIds(bookId, ids => (on ? [...ids.filter(x => x !== colId), colId] : ids.filter(x => x !== colId)))
      const err = await run(on
        ? supabase.from('book_collections').upsert({ book_id: bookId, collection_id: colId }, { onConflict: 'book_id,collection_id', ignoreDuplicates: true })
        : supabase.from('book_collections').delete().eq('book_id', bookId).eq('collection_id', colId))
      if (err) setIds(bookId, ids => (on ? ids.filter(x => x !== colId) : [...ids, colId]))
      return err
    },

    // Set exactly which collections a book is in, in one request.
    async setFor(bookId, ids) {
      const prev = idsOf((books || []).find(b => b.id === bookId) || {})
      setIds(bookId, () => ids)
      const err = await run(supabase.rpc('set_book_collections', { p_book: bookId, p_collections: ids }))
      if (err) setIds(bookId, () => prev)
      return err
    },
  }
}
