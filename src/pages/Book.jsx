import React, { useCallback, useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import {
  AppBody, AppHeader, AppShell, BottomTabBar, Button, Container, EmptyState, ErrorText, Eyebrow, Field, Icon, Panel,
  Select, SelectRow, SyncStatus, Tabs, TextInput,
} from '../design-system/index.js'
import { go, useToast, useToastPlacement } from '../util.jsx'
import { flush, queued } from '../offline.js'
import { usePlatform } from '../ui/usePlatform.js'
import { LanguageMenu, Suggestions, useTyping } from '../lang/LangInput.jsx'
import { FormOverlay } from '../ui/overlays.jsx'
import { coverColor } from '../ui/palette.js'
import { useBookData } from './useBookData.js'
import Notes from '../components/Notes.jsx'
import Characters from '../components/Characters.jsx'
import Lexicon from '../components/Lexicon.jsx'
import { plural, t } from '../i18n/index.js'

const SECTIONS = { notes: Notes, chars: Characters, words: Lexicon }

export default function Book({ bookId }) {
  const platform = usePlatform(), m = platform === 'mobile'
  const d = useBookData(bookId)
  const [tab, setTab] = useState('notes')
  const [switcher, setSwitcher] = useState(false)
  const [queuedN, setQueuedN] = useState(0)
  const [online, setOnline] = useState(navigator.onLine)
  const toast = useToast()
  useToastPlacement(m ? 'tabbar' : 'fixed')

  const refreshQueue = useCallback(() => queued().then(q => setQueuedN(q.length)), [])
  const resync = useCallback(async () => {
    const { sent, left } = await flush()
    setQueuedN(left)
    if (sent) { toast(t('{changes} synced', { changes: plural(sent, 'change') })); d.reload() }
  }, [])  // eslint-disable-line
  useEffect(() => {
    refreshQueue()
    const on = async () => { setOnline(true); await resync() }
    const off = () => setOnline(false)
    window.addEventListener('online', on); window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [refreshQueue, resync])

  const offline = !online || queuedN > 0
  const sync = (
    <SyncStatus platform={platform} offline={offline} onClick={resync}
      aria-label={offline ? t('Offline, {changes} waiting. Press to try again', { changes: plural(queuedN, 'change') }) : t('All changes saved')}>
      {offline ? (m ? t('Offline · {n}', { n: queuedN }) : t('Offline · {n} waiting', { n: queuedN })) : m ? t('Saved|phone header') : t('Saved')}
    </SyncStatus>
  )
  const Section = SECTIONS[tab]
  const ready = d.ready && !d.error
  const body = d.error
    ? <div style={{ padding: m ? '24px 16px' : '32px 0' }}><ErrorText>{d.error}</ErrorText><p><a href="#/" style={{ color: 'var(--accent)' }}>{t('Back to your books')}</a></p></div>
    : !d.ready ? <EmptyState style={{ margin: m ? '24px 16px' : '32px 0' }}>{t('Opening your notes…')}</EmptyState> : null

  if (m) return (
    <AppShell platform="mobile">
      <AppHeader title={d.book?.title || t('Book')} backHref="#/" backLabel={t('Back to Your books')} trailing={<><LanguageMenu platform="mobile" />{ready ? sync : null}</>} />
      <AppBody>{body || <Section key={bookId} d={d} platform="mobile" header={() => null} onQueued={refreshQueue} />}</AppBody>
      <BottomTabBar items={[
        { label: t('Notes'), icon: 'note-tab', selected: tab === 'notes', onClick: () => setTab('notes') },
        { label: t('Characters'), icon: 'graph', selected: tab === 'chars', onClick: () => setTab('chars') },
        { label: t('Lexicon'), icon: 'lexicon', selected: tab === 'words', onClick: () => setTab('words') },
      ]} />
    </AppShell>
  )

  const subline = !ready ? '' : tab === 'words' ? plural(d.words.length, 'word')
    : tab === 'chars' ? plural(d.characters.length, 'character') + ', ' + plural(d.ties.length, 'tie') + ', ' + plural(d.tieTypes.length, 'tie type')
      : t('{notes} from your copy', { notes: plural(d.notes.length, 'note') })
  const header = actions => (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', gap: 16, flexWrap: 'wrap', padding: '28px 0 0' }}>
        <div style={{ minWidth: 0 }}>
          <h1 className="desktop-title" style={{ margin: 0, letterSpacing: '-0.02em' }}>{d.book.title}</h1>
          <div style={{ marginTop: 6, fontSize: 14, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            {subline}{sync}
          </div>
        </div>
        {actions}
      </div>
      <Tabs style={{ marginTop: 18 }} items={[
        { label: t('Lexicon'), count: d.words.length, selected: tab === 'words', onClick: () => setTab('words') },
        { label: t('Characters'), count: d.characters.length, selected: tab === 'chars', onClick: () => setTab('chars') },
        { label: t('Notes'), count: d.notes.length, selected: tab === 'notes', onClick: () => setTab('notes') },
      ]} />
    </>
  )
  return (
    <AppShell minHeight="900px">
      <Container style={{ padding: '36px 40px 56px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 16, flexWrap: 'wrap' }}>
          <Button variant="subtle" href="#/" aria-label={t('Back to Your books')}><Icon name="back" size={16} />{t('Your books')}</Button>
          <span style={{ flex: 1 }} />
          <LanguageMenu platform="desktop" />
          {ready && (
            <Button variant="subtle" onClick={() => setSwitcher(true)} aria-label={t('Switch book, current: {title}', { title: d.book.title })}>
              <span style={{ maxWidth: 280, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{d.book.title}</span>
              <Icon name="chevron-down-wide" size={12} />
            </Button>
          )}
        </div>
        {body || <Section key={bookId} d={d} platform="desktop" header={header} onQueued={refreshQueue} />}
      </Container>
      {switcher && <BookSwitcher current={bookId} onClose={() => setSwitcher(false)} />}
    </AppShell>
  )
}

// Desktop book switcher: every book, the current one marked, and a short New book form.
function BookSwitcher({ current, onClose }) {
  const [books, setBooks] = useState(null), [err, setErr] = useState('')
  const [title, setTitle] = useState(''), [copy, setCopy] = useState(''), [busy, setBusy] = useState(false)
  const titleIn = useTyping(v => { setTitle(v); setErr('') })
  useEffect(() => {
    supabase.rpc('library_books').then(({ data, error }) => error ? setErr(t('Could not load your books. Try again in a moment.')) : setBooks(data),
      () => setErr(t('You are offline. Your other books will show here when you are back online.')))
  }, [])
  const open = id => { onClose(); if (id !== current) go('/book/' + id) }
  async function create(e) {
    e.preventDefault()
    const ti = titleIn.finish(title).trim()
    if (!ti) return setErr(t('Give the book a title.'))
    setBusy(true); setErr('')
    const { data, error } = await supabase.rpc('create_book', { p_title: ti, p_copy_from: copy || null, p_color: coverColor((books || []).length) })
      .then(r => r, () => ({ error: true }))
    setBusy(false)
    error ? setErr(t('Could not create the book. Try again in a moment.')) : open(data)
  }
  return (
    <FormOverlay title={t('Your books')} onClose={onClose} focus={false}>
      <div>
        {!books && !err && <EmptyState>{t('Loading…')}</EmptyState>}
        {(books || []).map(b => {
          const on = b.id === current
          return (
            <SelectRow key={b.id} selected={on} aria-pressed={undefined} aria-current={on ? 'true' : undefined} onClick={() => open(b.id)}
              title={b.title} detail={plural(b.chars, 'character') + ', ' + plural(b.ties, 'tie') + ', ' + plural(b.notes, 'note')} />
          )
        })}
      </div>
      <Panel>
        <form onSubmit={create} noValidate style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <Eyebrow>{t('New book')}</Eyebrow>
          <Field label={t('Title')}><TextInput value={title} maxLength={200} placeholder={t('Book title')} {...titleIn.props} /></Field>
          <Suggestions input={titleIn} platform="desktop" />
          {books && books.length > 0 && (
            <Field label={t('Tie types')}>
              <Select value={copy} onChange={e => setCopy(e.target.value)}>
                <option value="">{t('Start with none')}</option>
                {books.map(b => <option key={b.id} value={b.id}>{t('Copy from {title}', { title: b.title })}</option>)}
              </Select>
            </Field>
          )}
          {err && <ErrorText>{err}</ErrorText>}
          <Button type="submit" disabled={busy}>{t('Create book')}</Button>
        </form>
      </Panel>
    </FormOverlay>
  )
}
