import React, { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import {
  AddBookCard, AppShell, BookCard, Button, Chip, Container, EmptyState, ErrorText, Eyebrow, Field, ScrollArea,
  SearchField, Select, SelectRow, SwatchRow, TextInput,
} from '../design-system/index.js'
import { ago, go, opened, useToast, useToastPlacement } from '../util.jsx'
import { LanguageMenu, Suggestions, TypedSwatchRow, useTyping } from '../lang/LangInput.jsx'
import { usePlatform } from '../ui/usePlatform.js'
import { AccountMenu, TopRow } from '../ui/chrome.jsx'
import { ConfirmDialog, FormOverlay } from '../ui/overlays.jsx'
import { COVER_COLORS, STATUS_COLORS, collectionColor, coverColor } from '../ui/palette.js'
import { useDraftNames } from '../components/Notes.jsx'
import { useCollections } from './useCollections.js'
import { plural, shown, t, tx } from '../i18n/index.js'

const STATUSES = ['Reading', 'Finished', 'Paused']
const idsOf = b => b.collection_ids || []
const sameSet = (a, b) => a.length === b.length && a.every(x => b.includes(x))
const toggle = (list, id) => (list.includes(id) ? list.filter(x => x !== id) : [...list, id])

// The collection being viewed ('all', 'none' or a collection id) is kept, so coming back from a book returns to it.
const VIEW = 'dogear.collection'
const readView = () => { try { return localStorage.getItem(VIEW) || 'all' } catch { return 'all' } }
const keepView = v => { try { localStorage.setItem(VIEW, v) } catch { /* private mode */ } }

export default function Library() {
  const platform = usePlatform(), m = platform === 'mobile'
  const [books, setBooks] = useState(null)
  const [hidden, setHidden] = useState([])       // ids soft-deleted this session (shown hidden until purge)
  const [q, setQ] = useState(''), [status, setStatus] = useState('all'), [sort, setSort] = useState('recent')
  const qIn = useTyping(setQ)
  const [view, setViewState] = useState(readView)
  const [form, setForm] = useState(null)         // {} new | { book } edit
  const [panel, setPanel] = useState(null)       // 'collections' | 'add'
  const [del, setDel] = useState(null)
  const [err, setErr] = useState('')
  const toast = useToast()
  const col = useCollections(books, setBooks)
  const loadCols = col.load
  useToastPlacement(m ? 'mobile' : 'fixed')
  const setView = v => { setViewState(v); keepView(v) }

  const load = useCallback(async () => {
    const [{ data, error }] = await Promise.all([supabase.rpc('library_books'), loadCols()])
    if (error) setErr(t('Could not load your books. Check your connection and reload.')); else { setErr(''); setBooks(data) }
  }, [loadCols])
  useEffect(() => { load() }, [load])

  // A collection that no longer exists (deleted here or on another device) falls back to All books.
  const cur = col.cols.find(c => c.id === view)
  useEffect(() => {
    const noneOk = view === 'none' && col.ok && col.cols.length > 0
    if (col.loaded && view !== 'all' && !noneOk && !cur) setView('all')
  }, [col.loaded, col.ok, col.cols.length, cur, view])  // eslint-disable-line

  async function remove(b) {
    setDel(null)
    setHidden(h => h.concat(b.id))
    const { error } = await supabase.from('books').update({ deleted_at: new Date().toISOString() }).eq('id', b.id)
    if (error) { setHidden(h => h.filter(x => x !== b.id)); return setErr(t('Could not delete {title}. Try again in a moment.', { title: b.title })) }
    toast(t('{title} deleted', { title: b.title }), {
      undo: async () => {
        await supabase.from('books').update({ deleted_at: null }).eq('id', b.id)
        setHidden(h => h.filter(x => x !== b.id))
      },
      ms: 8000,
    })
  }

  const all = (books || []).filter(b => !hidden.includes(b.id))
  // While a word is still in English letters, search as if it were already converted.
  const ql = qIn.finish(q).trim().toLowerCase()
  const inView = b => view === 'all' || (view === 'none' ? idsOf(b).length === 0 : idsOf(b).includes(view))
  // The card lists the book's collections in the same order as the chip row.
  const cardCols = b => col.cols.filter(c => idsOf(b).includes(c.id)).map(c => ({ name: c.name, color: collectionColor(c.color_index) }))
  const listed = all
    .filter(b => inView(b) && (status === 'all' || b.status === status) && (!ql || b.title.toLowerCase().includes(ql) || (b.author || '').toLowerCase().includes(ql)))
    .sort((a, b) => sort === 'title' ? a.title.localeCompare(b.title) : new Date(b.last_opened_at) - new Date(a.last_opened_at))
  const empty = books && all.length === 0
  const inCol = id => all.filter(b => idsOf(b).includes(id)).length
  const loose = all.filter(b => idsOf(b).length === 0).length
  const viewCount = all.filter(inView).length
  const size = m ? 'touch' : 'md'
  const chip = (id, label, cur, set) => <Chip key={id} size={size} selected={cur === id} onClick={() => set(id)}>{label}</Chip>
  const rowStyle = m ? { width: '100%', alignItems: 'center' } : { alignItems: 'center' }

  const collections = col.ok && books && !empty && (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-12)', marginBottom: 'var(--space-16)' }}>
      <div role="group" aria-label={t('Collections')} className={m ? 'app-chips-scroll' : 'app-wrap'} style={rowStyle}>
        {!m && <Eyebrow as="span" style={{ marginRight: 4 }}>{t('Collections')}</Eyebrow>}
        <Chip size={size} selected={view === 'all'} onClick={() => setView('all')}>{t('All books')}</Chip>
        {col.cols.map(c => (
          <Chip key={c.id} size={size} selected={view === c.id} dot={collectionColor(c.color_index)} count={inCol(c.id)} onClick={() => setView(c.id)}>{c.name}</Chip>
        ))}
        {col.cols.length > 0 && (loose > 0 || view === 'none') && (
          <Chip size={size} selected={view === 'none'} count={loose} onClick={() => setView('none')}>{t('Not in a collection')}</Chip>
        )}
        <Chip size={size} add onClick={() => setPanel('collections')} aria-label={col.cols.length ? t('Manage collections') : t('New collection')}>
          {col.cols.length ? (m ? t('+ Manage') : t('+ Manage collections')) : t('+ New collection')}
        </Chip>
      </div>
      {cur && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-12)', flexWrap: 'wrap' }}>
          <span style={{ fontSize: 14, color: 'var(--text-muted)' }}>{tx('{books} in {name}', { books: plural(viewCount, 'book'), name: <b style={{ color: 'var(--text)' }}>{cur.name}</b> })}</span>
          <Button variant="subtle" platform={platform} icon="plus" onClick={() => setPanel('add')}>{t('Add books')}</Button>
        </div>
      )}
    </div>
  )

  const body = (
    <>
      <TopRow>
        <div style={{ display: 'flex', alignItems: 'center', gap: 'var(--space-14)', fontSize: 14, color: 'var(--text-muted)' }}>
          {books && <span>{plural(all.length, 'book')}</span>}
          <LanguageMenu platform={platform} />
          <AccountMenu platform={platform} />
        </div>
      </TopRow>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 'var(--space-16)', flexWrap: 'wrap', padding: '40px 0 24px' }}>
        <div>
          <h1 className={m ? 'mobile-title' : 'desktop-title'} style={{ margin: 0, letterSpacing: '-0.02em' }}>{t('Your books')}</h1>
          <div style={{ marginTop: 6, fontSize: 14, color: 'var(--text-muted)' }}>{t('Physical copies you are reading. Each book keeps its own words, characters, ties and notes.')}</div>
        </div>
        <Button icon="plus" onClick={() => setForm({})}>{t('New book')}</Button>
      </div>
      {collections}
      {!empty && books && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px 20px', alignItems: 'center', marginBottom: 'var(--space-24)' }}>
          <div style={{ flex: '1 1 280px', maxWidth: m ? 'none' : 360, display: 'flex', flexDirection: 'column', gap: 8 }}>
            <SearchField size={m ? 'touch' : 'md'} placeholder={t('Search your books')} value={q} onChange={qIn.props.onChange} inputProps={qIn.props} />
            <Suggestions input={qIn} platform={platform} />
          </div>
          <div role="group" aria-label={t('Filter by status')} className={m ? 'app-chips-scroll' : 'app-wrap'} style={m ? { width: '100%' } : null}>
            {[['all', t('All')], ...STATUSES.map(s => [s, shown(s)])].map(([id, l]) => chip(id, l, status, setStatus))}
          </div>
          <div role="group" aria-label={t('Sort')} className={m ? 'app-chips-scroll' : 'app-wrap'} style={m ? { width: '100%' } : { marginLeft: 'auto' }}>
            {chip('recent', t('Recently opened'), sort, setSort)}{chip('title', t('A to Z'), sort, setSort)}
          </div>
        </div>
      )}
      {err && <ErrorText style={{ marginBottom: 16 }}>{err}</ErrorText>}
      {!books && !err && <EmptyState>{t('Loading your books…')}</EmptyState>}
      {books && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--space-16)' }}>
          {listed.map((b, i) => (
            <BookCard key={b.id} title={b.title} author={b.author} color={b.color || coverColor(i)} status={shown(b.status)}
              statusColor={STATUS_COLORS[b.status]} opened={opened(b.last_opened_at)} lastNote={ago(b.last_note_at)}
              counts={{ chars: b.chars, ties: b.ties, notes: b.notes, words: b.words }} collections={cardCols(b)} href={'#/book/' + b.id}
              onEdit={() => setForm({ book: b })} onDelete={() => setDel(b)} />
          ))}
          {empty && <AddBookCard onClick={() => setForm({})} />}
        </div>
      )}
      {books && !empty && listed.length === 0 && (
        <EmptyState style={{ margin: '32px 0' }}>
          {cur && viewCount === 0 ? t('No books in {name} yet. Choose Add books to put some in, or pick it when you create or edit a book.', { name: cur.name })
            : view === 'none' && viewCount === 0 ? t('Every book is in a collection.')
              : t('No books match. Try a different search or status.')}
        </EmptyState>
      )}
      {empty && <EmptyState style={{ margin: '16px 0 0', maxWidth: 480 }}>{t('Your shelf is empty. Add the book you are reading now, then start collecting words, characters and notes.')}</EmptyState>}
    </>
  )

  const kind = m ? 'bottom' : 'drawer'
  return (
    <AppShell platform={platform}>
      {m ? <ScrollArea>{body}</ScrollArea> : <Container>{body}</Container>}
      {form && <BookForm kind={kind} book={form.book} books={all} col={col} startIn={cur ? [cur.id] : []} onClose={() => setForm(null)}
        onSaved={(id, wasNew) => { setForm(null); if (wasNew) go('/book/' + id); else { toast(t('Details saved')); load() } }} />}
      {panel === 'collections' && <CollectionsPanel kind={kind} platform={platform} col={col} count={inCol} onClose={() => setPanel(null)} />}
      {panel === 'add' && cur && <AddBooksPanel kind={kind} col={col} collection={cur} books={all} onClose={() => setPanel(null)} />}
      {del && (
        <ConfirmDialog title={tx('Delete {title}?', { title: <span>{del.title}</span> })} confirmLabel={t('Delete book')} onCancel={() => setDel(null)} onConfirm={() => remove(del)}>
          {t('This removes the book with its {chars} characters, {ties} ties, {notes} notes and {words} words. You can undo right after.', del)}
        </ConfirmDialog>
      )}
    </AppShell>
  )
}

function BookForm({ kind, book, books, col, startIn, onClose, onSaved }) {
  const [title, setTitle] = useState(book?.title || ''), [author, setAuthor] = useState(book?.author || '')
  const [status, setStatus] = useState(book?.status || 'Reading'), [copy, setCopy] = useState('')
  const [ids, setIds] = useState(() => (book ? idsOf(book) : startIn).filter(id => col.cols.some(c => c.id === id)))
  const [err, setErr] = useState(''), [busy, setBusy] = useState(false)
  const titleIn = useTyping(v => { setTitle(v); setErr('') }), authorIn = useTyping(setAuthor)
  const lg = kind === 'bottom' ? 'lg' : 'md'
  const size = kind === 'bottom' ? 'touch' : 'md'

  async function save(e) {
    e && e.preventDefault()
    const ti = titleIn.finish(title).trim(), au = authorIn.finish(author).trim()
    if (!ti) return setErr(t('Give the book a title.'))
    setBusy(true); setErr('')
    if (book) {
      const { error } = await supabase.from('books').update({ title: ti, author: au || null, status }).eq('id', book.id)
      if (error) { setBusy(false); return setErr(t('Could not save the details. Try again in a moment.')) }
      const e2 = sameSet(ids, idsOf(book)) ? '' : await col.setFor(book.id, ids)
      setBusy(false)
      return e2 ? setErr(t('The details are saved, but the collections are not.') + ' ' + e2) : onSaved(book.id, false)
    }
    const { data, error } = await supabase.rpc('create_book', {
      p_title: ti, p_author: au || null, p_status: status, p_copy_from: copy || null, p_color: coverColor(books.length),
      ...(ids.length ? { p_collections: ids } : {}),
    })
    setBusy(false); error ? setErr(t('Could not create the book. Try again in a moment.')) : onSaved(data, true)
  }
  return (
    <FormOverlay kind={kind} title={book ? t('Edit book') : t('New book')} onClose={onClose}>
      <form onSubmit={save} noValidate style={{ display: 'contents' }}>
        <Field label={t('Title')}>
          <TextInput size={lg} invalid={!!err} value={title} maxLength={200} placeholder={t('Book title')} {...titleIn.props} />
        </Field>
        <Suggestions input={titleIn} platform={kind === 'bottom' ? 'mobile' : 'desktop'} />
        <Field label={t('Author (optional)')}>
          <TextInput size={lg} value={author} maxLength={200} placeholder={t('For example, M. Ostrander')} {...authorIn.props} />
        </Field>
        <Suggestions input={authorIn} platform={kind === 'bottom' ? 'mobile' : 'desktop'} />
        <div>
          <Eyebrow style={{ marginBottom: 8 }}>{t('Status')}</Eyebrow>
          <div role="group" aria-label={t('Status')} className="app-wrap">
            {STATUSES.map(s => <Chip key={s} size={size} selected={status === s} onClick={() => setStatus(s)}>{shown(s)}</Chip>)}
          </div>
        </div>
        {col.ok && col.cols.length > 0 && (
          <div>
            <Eyebrow style={{ marginBottom: 8 }}>{t('Collections (optional)')}</Eyebrow>
            <div role="group" aria-label={t('Collections')} className="app-wrap">
              {col.cols.map(c => (
                <Chip key={c.id} size={size} selected={ids.includes(c.id)} dot={collectionColor(c.color_index)} onClick={() => { setIds(x => toggle(x, c.id)); setErr('') }}>{c.name}</Chip>
              ))}
            </div>
            <div className="app-meta" style={{ marginTop: 8 }}>{t('A book can be in several collections, or none.')}</div>
          </div>
        )}
        {!book && books.length > 0 && (
          <>
            <Field label={t('Tie types')}>
              <Select size={lg} value={copy} onChange={e => setCopy(e.target.value)}>
                <option value="">{t('Start with none')}</option>
                {books.map(b => <option key={b.id} value={b.id}>{t('Copy from {title}', { title: b.title })}</option>)}
              </Select>
            </Field>
            <div className="app-meta">{t('Tie types belong to each book. Copying gives the new book its own copy, so changing it later does not affect the original.')}</div>
          </>
        )}
        {err && <ErrorText>{err}</ErrorText>}
        <Button type="submit" disabled={busy}>{book ? t('Save changes') : t('Create book')}</Button>
      </form>
    </FormOverlay>
  )
}

/* Create, rename, recolour and delete collections. Deleting keeps the books. */
function CollectionsPanel({ kind, platform, col, count, onClose }) {
  const m = platform === 'mobile'
  const [name, setName] = useState(''), [err, setErr] = useState('')
  const names = useDraftNames(col.cols, col.update, t('You already have a collection with that name.'))
  const nameIn = useTyping(v => { setName(v); setErr(''); names.setErr('') })
  async function add(e) {
    e && e.preventDefault()
    const n = nameIn.finish(name).trim()
    if (!n) return setErr(t('Give the collection a name.'))
    if (col.cols.some(c => c.name.toLowerCase() === n.toLowerCase())) return setErr(t('You already have a collection with that name.'))
    const r = await col.add(n)
    r.err ? setErr(r.err) : (setName(''), setErr(''))
  }
  const error = err || names.err
  return (
    <FormOverlay kind={kind} title={t('Collections')} onClose={onClose} focus={false}>
      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55, color: 'var(--text-muted)' }}>
        {t('Group your books into collections, like To read or Book club. A book can be in several. Deleting a collection keeps its books.')}
      </p>
      {col.cols.length > 0 && (
        <div>
          {col.cols.map(c => (
            <TypedSwatchRow key={c.id} platform={platform} color={collectionColor(c.color_index)} value={names.nameOf(c)} count={count(c.id)}
              onCycle={() => col.update(c.id, { color_index: (c.color_index + 1) % COVER_COLORS.length })}
              onValue={v => names.rename(c, v)} onRemove={() => col.remove(c)}
              inputLabel={t('Collection name')} removeLabel={t('Delete collection {name}', { name: c.name })} />
          ))}
        </div>
      )}
      <form onSubmit={add} style={{ display: 'flex', gap: 8 }}>
        <TextInput ground={m ? 'page' : 'card'} size={m ? 'lg' : 'md'} style={{ flex: 1, minWidth: 0 }} autoFocus={col.cols.length === 0}
          placeholder={t('New collection, for example Book club')} aria-label={t('New collection name')} value={name} maxLength={60}
          {...nameIn.props} />
        <Button type="submit">{t('Add')}</Button>
      </form>
      <Suggestions input={nameIn} platform={platform} />
      {error && <ErrorText>{error}</ErrorText>}
      <Button variant="subtle" platform={platform} onClick={onClose}>{t('Done')}</Button>
    </FormOverlay>
  )
}

/* Every book, with a toggle each: choosing one puts it in the collection or takes it out, straight away. */
function AddBooksPanel({ kind, col, collection, books, onClose }) {
  const [q, setQ] = useState(''), [err, setErr] = useState('')
  const qIn = useTyping(setQ)
  const ql = qIn.finish(q).trim().toLowerCase()
  const isIn = b => idsOf(b).includes(collection.id)
  const list = books.filter(b => !ql || b.title.toLowerCase().includes(ql) || (b.author || '').toLowerCase().includes(ql))
    .slice().sort((a, b) => a.title.localeCompare(b.title))
  async function flip(b) { setErr(''); const e = await col.toggle(b.id, collection.id, !isIn(b)); if (e) setErr(e) }
  return (
    <FormOverlay kind={kind} title={t('Books in {name}', { name: collection.name })} onClose={onClose} focus={false}>
      <div style={{ fontSize: 13, lineHeight: 1.55, color: 'var(--text-muted)' }}>
        {t('{n} of {books} in {name}. Choose a book to add it, or choose it again to take it out.', { n: books.filter(isIn).length, books: plural(books.length, 'book'), name: collection.name })}
      </div>
      {books.length > 8 && <SearchField size={kind === 'bottom' ? 'touch' : 'md'} placeholder={t('Search your books')} value={q} onChange={qIn.props.onChange} inputProps={qIn.props} />}
      {books.length > 8 && <Suggestions input={qIn} platform={kind === 'bottom' ? 'mobile' : 'desktop'} />}
      <div role="group" aria-label={t('Books in {name}', { name: collection.name })}>
        {list.map(b => <SelectRow key={b.id} selected={isIn(b)} title={b.title} detail={b.author} action={t('Add')} onClick={() => flip(b)} />)}
        {list.length === 0 && <EmptyState style={{ fontSize: 14 }}>{t('No books match.')}</EmptyState>}
      </div>
      {err && <ErrorText>{err}</ErrorText>}
      <Button onClick={onClose}>{t('Done')}</Button>
    </FormOverlay>
  )
}
