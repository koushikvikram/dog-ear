import React, { useEffect, useRef, useState } from 'react'
import {
  Badge, Button, Chip, EmptyState, ErrorText, Eyebrow, Field, HintBar, MicButton, MicPill, NoteCard, NoteRow, Panel,
  SortControl, SwatchRow, TextArea, TextButton, TextInput,
} from '../design-system/index.js'
import { editedDate, firstName, joinText, noteDate, useDictation, useToast } from '../util.jsx'
import { FormOverlay } from '../ui/overlays.jsx'
import { LABEL_COLORS, UNLABELLED, labelColor } from '../ui/palette.js'
import { speechLang, useWritingLang } from '../lang/languages.js'
import { Suggestions, TypedSwatchRow, useLangInput, useTyping } from '../lang/LangInput.jsx'
import { shown, t } from '../i18n/index.js'

const digits = v => v.replace(/\D/g, '')
const chipRow = { display: 'flex', flexWrap: 'wrap', gap: 6 }
const cap = { fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 }
const toggle = (list, id) => (list.includes(id) ? list.filter(x => x !== id) : [...list, id])
const hasPage = n => n.page !== null && n.page !== undefined && n.page !== ''

// Tips, each shown until dismissed on this device. Highlights were renamed Notes (RFC 0003): readers with a
// note from before then are told once. RENAMED_AT is the day the rename shipped, so new readers never see it.
// Then everyone is told, once, that the page is optional.
const RENAMED_AT = new Date('2026-12-06T00:00:00Z')
const tip = key => ({
  read: () => { try { return !localStorage.getItem(key) } catch { return true } },
  hide: () => { try { localStorage.setItem(key, '1') } catch { /* private mode */ } },
})
const NAME_TIP = tip('dogear.tipNotesName'), PAGE_TIP = tip('dogear.tipOptionalPage')

// How a book's notes are ordered, remembered per book on this device. The drawer's notes about a character
// use the same choice. Defaults match how each platform listed notes before: by page on desktop, newest first on phone.
const sortKey = bookId => 'dogear.noteSort.' + bookId
export function useNoteSort(bookId, platform) {
  const fallback = platform === 'mobile' ? { by: 'date', dir: 'desc' } : { by: 'page', dir: 'desc' }
  const [sort, setSort] = useState(() => {
    try { const v = JSON.parse(localStorage.getItem(sortKey(bookId))); if (v && (v.by === 'page' || v.by === 'date')) return { ...fallback, ...v } } catch { /* none yet */ }
    return fallback
  })
  const update = patch => setSort(x => {
    const v = { ...x, ...patch }
    try { localStorage.setItem(sortKey(bookId), JSON.stringify(v)) } catch { /* private mode */ }
    return v
  })
  return [sort, update]
}
// By page: notes without a page first, newest first among themselves, then by page. By date: when written.
export function sortNotes(list, { by, dir }) {
  const t = n => n.created_at || ''
  if (by === 'date') return list.slice().sort((a, b) => (t(a) < t(b) ? -1 : t(a) > t(b) ? 1 : 0) * (dir === 'asc' ? 1 : -1))
  return list.slice().sort((a, b) => {
    const pa = hasPage(a), pb = hasPage(b)
    if (!pa || !pb) return pa === pb ? (t(a) < t(b) ? 1 : -1) : pa ? 1 : -1
    return a.page - b.page || (t(a) > t(b) ? 1 : -1)
  })
}
export const NoteSort = ({ sort, setSort, platform, style }) => (
  <SortControl platform={platform} by={sort.by} dir={sort.dir} onBy={by => setSort({ by })} onDir={dir => setSort({ dir })} style={style} />
)

// Every save says where the note went, so a remembered page that was wrong is caught at once.
const savedMessage = (page, queued) => {
  if (!queued) return page ? t('Saved on p. {page}', { page }) : t('Saved, no page')
  return page ? t('Saved on p. {page} on this device. Will sync when online.', { page }) : t('Saved, no page, on this device. Will sync when online.')
}
const badPage = () => t('A page number starts at 1.')

export default function Notes({ d, platform, header, onQueued }) {
  const m = platform === 'mobile'
  const toast = useToast()
  const [page, setPage] = useState(''), [body, setBody] = useState(''), [quote, setQuote] = useState('')
  const [showQ, setShowQ] = useState(false), [showM, setShowM] = useState(false)
  const [labelId, setLabelId] = useState(d.labels[0]?.id || ''), [mentions, setMentions] = useState([])
  const [msg, setMsg] = useState(''), [filter, setFilter] = useState('all')
  const [form, setForm] = useState(null)       // { n } edit | { draft } new (desktop drawer)
  const [labelsOpen, setLabelsOpen] = useState(false)
  const [nameTip, setNameTip] = useState(NAME_TIP.read), [pageTip, setPageTip] = useState(PAGE_TIP.read)
  const [sort, setSort] = useNoteSort(d.book.id, platform)
  const [lang] = useWritingLang()
  const bodyIn = useLangInput({ lang, toast, setValue: v => { setBody(v); setMsg('') } })
  const quoteIn = useLangInput({ lang, toast, setValue: v => { setQuote(v); setMsg('') } })
  const dict = useDictation(t => { setBody(b => joinText(b, t)); setMsg('') }, setMsg, speechLang(lang))

  useEffect(() => { if (labelId && !d.labels.some(l => l.id === labelId)) setLabelId('') }, [d.labels, labelId])
  useEffect(() => { if (filter !== 'all' && filter !== 'none' && !d.labels.some(l => l.id === filter)) setFilter('all') }, [d.labels, filter])

  async function save() {
    const p = page.trim()
    if (p && Number(p) < 1) return setMsg(badPage())
    if (!body.trim() && !quote.trim()) return setMsg(t('Add a thought or a quote.'))
    setMsg('')
    const was = { body, quote, mentions, showQ, showM }
    const r = await d.addNote({ page: p, body: body.trim(), quote: quote.trim(), labelId, mentions })
    if (!r.ok) return setMsg(r.message)
    onQueued && onQueued()
    // Undo takes the note back and puts its words in the form again, to save on the right page.
    toast(savedMessage(p, r.queued), {
      undo: async () => {
        const e = await d.unsaveNote(r.id)
        if (e) return setMsg(e)
        setBody(was.body); setQuote(was.quote); setMentions(was.mentions); setShowQ(was.showQ); setShowM(was.showM)
        onQueued && onQueued()
      },
    })
    // keep the page: the next thought is usually on the same or the next page
    setBody(''); setQuote(''); setMentions([]); setShowQ(false); setShowM(false)
  }
  // Enter saves, unless a keyboard is still composing a letter or a word's Tamil is being chosen (bodyIn takes those).
  const onKey = e => {
    if (bodyIn.props.onKeyDown(e)) return
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); save() }
  }

  const label = id => d.labels.find(l => l.id === id)
  const labelOf = n => { const l = label(n.label_id); return l ? { name: shown(l.name), color: labelColor(l.color_index) } : { name: t('Unlabelled'), color: UNLABELLED } }
  const names = n => (n.mentions || []).map(id => d.characters.find(c => c.id === id)).filter(Boolean).map(firstName).join(', ')
  const labelText = n => n.pending ? <>{labelOf(n).name} <Badge tone="pending" style={{ marginLeft: 6 }}>{t('Waiting to sync')}</Badge></> : labelOf(n).name

  const thoughtLabel = <span style={{ color: dict.listening ? 'var(--accent)' : undefined }}>{dict.listening ? t('Listening…') : m ? t('Your thought') : t('Your note')}</span>
  const mentionToggle = showM ? t('Hide characters') : mentions.length ? t('Characters ({n})', { n: mentions.length }) : t('+ Who is it about?')
  const size = m ? 'touch' : 'md'
  const tipStyle = m ? null : { marginTop: 24 }
  const showNameTip = nameTip && d.notes.some(n => new Date(n.created_at) < RENAMED_AT)
  const tipBar = showNameTip ? (
    <HintBar platform={platform} style={tipStyle} onDismiss={() => { NAME_TIP.hide(); setNameTip(false) }}>
      {t('Highlights are now Notes: the same entries, with a new name.')}
    </HintBar>
  ) : pageTip ? (
    <HintBar platform={platform} style={tipStyle} onDismiss={() => { PAGE_TIP.hide(); setPageTip(false) }}>
      {t('Notes no longer need a page. Leave it empty to write about the whole book, a character or a theory.')}
    </HintBar>
  ) : null

  const capture = (
    <Panel platform={platform} style={{ marginTop: m ? 0 : 24, display: 'flex', flexDirection: 'column', gap: 12 }} aria-label={t('Quick capture')}>
      <Eyebrow>{m ? t('Quick capture') : t('Quick capture from your book')}</Eyebrow>
      <div style={{ display: 'flex', gap: m ? 10 : 12, alignItems: 'stretch' }}>
        <Field platform={platform} label={t('Page')} hint={t('Optional')} style={{ flex: 'none', width: m ? 84 : 92 }}>
          <TextInput pageNumber fill ground={m ? 'page' : 'card'} size={m ? 'lg' : 'md'} inputMode="numeric" placeholder="–" value={page}
            onChange={e => { setPage(digits(e.target.value)); setMsg('') }} onClear={() => { setPage(''); setMsg('') }} clearLabel={t('Clear page')}
            style={{ flex: 1, width: '100%', fontSize: m ? 22 : 24, fontWeight: 700, padding: '0 8px' }} />
        </Field>
        <Field platform={platform} label={thoughtLabel} style={{ flex: 1, minWidth: 0 }}>
          <span style={{ position: 'relative', display: 'flex', flex: 1 }}>
            <TextArea size={m ? 'lg' : 'md'} placeholder={t('What are you thinking?')} value={body} {...bodyIn.props} onKeyDown={onKey}
              style={{ minHeight: 96, flex: 1, paddingRight: 58, resize: 'none', borderColor: dict.listening ? 'var(--accent)' : undefined }} />
            <MicButton on={dict.listening} label={dict.listening ? t('Stop dictation') : t('Dictate')} onClick={dict.toggle}
              style={{ position: 'absolute', right: 6, bottom: 6 }} />
          </span>
        </Field>
      </div>
      <Suggestions input={bodyIn} platform={platform} style={{ marginTop: -4 }} />
      <div style={{ display: 'flex', gap: m ? 18 : 20, flexWrap: 'wrap', alignItems: 'center', marginTop: -4 }}>
        <TextButton onClick={() => { setShowQ(!showQ); if (showQ) setQuote('') }} aria-expanded={showQ}>{showQ ? t('Remove quote') : t('+ Add quote')}</TextButton>
        {d.characters.length > 0 && <TextButton onClick={() => setShowM(!showM)} aria-expanded={showM}>{mentionToggle}</TextButton>}
      </div>
      {showQ && (
        <Field platform={platform} label={t('Quote from the page')}>
          <TextArea size={m ? 'lg' : 'md'} className="app-quote" placeholder={t('The exact words, if you want them')} value={quote} {...quoteIn.props}
            style={{ minHeight: m ? 72 : 76, resize: 'none', fontSize: 16 }} />
        </Field>
      )}
      {showQ && <Suggestions input={quoteIn} platform={platform} style={{ marginTop: -4 }} />}
      {showM && (
        <div>
          {m ? <div style={cap}>{t('Who is it about?')}</div> : <Eyebrow style={{ marginBottom: 8 }}>{t('Who is it about?')}</Eyebrow>}
          <div role="group" aria-label={t('Characters this note is about')} style={chipRow}>
            {d.characters.map(c => <Chip key={c.id} size={size} selected={mentions.includes(c.id)} onClick={() => setMentions(x => toggle(x, c.id))}>{firstName(c)}</Chip>)}
          </div>
        </div>
      )}
      <div style={m ? null : { ...chipRow, gap: 8, alignItems: 'center' }}>
        {m ? <div style={cap}>{t('Label')}</div> : <Eyebrow as="span" style={{ marginRight: 4 }}>{t('Label')}</Eyebrow>}
        <div role="group" aria-label={t('Label')} style={m ? chipRow : { display: 'contents' }}>
          {d.labels.map(l => <Chip key={l.id} size={size} selected={labelId === l.id} dot={labelColor(l.color_index)} onClick={() => setLabelId(labelId === l.id ? '' : l.id)}>{shown(l.name)}</Chip>)}
          {m && <Chip size="touch" add onClick={() => setLabelsOpen(true)} aria-label={t('Add or manage labels')}>{t('+ Add')}</Chip>}
        </div>
      </div>
      {msg && <ErrorText>{msg}</ErrorText>}
      <Button block onClick={save}>{t('Save note')}</Button>
      {!m && (
        <div style={{ fontSize: 13, color: 'var(--text-muted)' }}>
          {t('Leave the page empty for a note about the whole book. Press Enter to save, or Shift+Enter for a new line.')}
          {lang.transliterate && ' ' + t('To write {lang}, type it in English letters, like {example}: Google converts each word as you type, and dictation listens for {lang}. Ctrl+G or the language button at the top switches the writing language.', { lang: t(lang.name), inLang: t('in ' + lang.name), example: lang.example })}
        </div>
      )}
    </Panel>
  )

  const overlays = (
    <>
      {form && <NoteForm d={d} platform={platform} n={form.n} draft={form.draft} onClose={() => setForm(null)}
        onSaved={(msgText, opts) => { toast(msgText, opts); onQueued && onQueued() }} />}
      {labelsOpen && <LabelsOverlay d={d} platform={platform} onClose={() => setLabelsOpen(false)} />}
    </>
  )
  const empty = t('No notes yet. Write a thought, with a page or a quote if you like. When your view changes, add a new note rather than editing the old one.')

  if (m) return (
    <div style={{ padding: '14px 12px 24px', display: 'flex', flexDirection: 'column', gap: 14 }}>
      {tipBar}
      {capture}
      {d.notes.length === 0 && <EmptyState style={{ margin: '8px 4px' }}>{empty}</EmptyState>}
      {d.notes.length > 1 && <NoteSort sort={sort} setSort={setSort} platform="mobile" style={{ margin: '4px 0 -2px' }} />}
      {sortNotes(d.notes, sort).map(n => (
        <NoteCard key={n.id} page={n.page} label={labelText(n)} labelColor={labelOf(n).color} quote={n.quote || null} body={n.body || null}
          names={names(n) || null} date={noteDate(n.created_at)} edited={editedDate(n)} onOpen={() => setForm({ n })} onRemove={() => d.removeNote(n)} />
      ))}
      {overlays}
    </div>
  )

  // Desktop: filtered by label, in the book's sort order.
  const count = id => d.notes.filter(n => (id === 'none' ? !label(n.label_id) : n.label_id === id)).length
  const filters = [{ id: 'all', name: t('All') + ' ' + d.notes.length }]
    .concat(d.labels.map(l => ({ id: l.id, name: shown(l.name) + ' ' + count(l.id) })))
    .concat(count('none') ? [{ id: 'none', name: t('Unlabelled') + ' ' + count('none') }] : [])
  const listed = sortNotes(d.notes.filter(n => filter === 'all' || (filter === 'none' ? !label(n.label_id) : n.label_id === filter)), sort)
  return (
    <>
      {header(
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <Button variant="subtle" onClick={() => setLabelsOpen(true)}>{t('Manage labels')}</Button>
          <Button icon="plus" onClick={() => setForm({ draft: { page, body, quote, labelId, mentions } })}>{t('Capture with details')}</Button>
        </div>
      )}
      {tipBar}
      {capture}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', margin: '24px 0 4px' }}>
        <div style={{ ...chipRow, gap: 8, alignItems: 'center' }} role="group" aria-label={t('Filter by label')}>
          <Eyebrow as="span" style={{ marginRight: 4 }}>{t('Your notes')}</Eyebrow>
          {filters.map(f => <Chip key={f.id} selected={filter === f.id} onClick={() => setFilter(f.id)}>{f.name}</Chip>)}
        </div>
        {d.notes.length > 1 && <NoteSort sort={sort} setSort={setSort} platform="desktop" />}
      </div>
      {listed.length === 0 && <EmptyState style={{ margin: '24px 0' }}>{d.notes.length ? t('No notes with that label yet.') : empty}</EmptyState>}
      {listed.map(n => (
        <NoteRow key={n.id} page={n.page} label={labelText(n)} labelColor={labelOf(n).color} quote={n.quote || null}
          body={n.body || null} mentions={names(n) || null} date={noteDate(n.created_at)} edited={editedDate(n)} onOpen={() => setForm({ n })} />
      ))}
      {overlays}
    </>
  )
}

/* New or edit note. Desktop: right drawer; phone: tall sheet. Opened from the Notes tab (edit, or desktop
   "Capture with details") and from a character's drawer ("+ Add note about…", with that character chosen).
   onSaved(message, toastOptions) shows the confirmation. */
export function NoteForm({ d, platform, n, draft, onClose, onSaved }) {
  const m = platform === 'mobile'
  const blank = { page: '', body: '', quote: '', labelId: d.labels[0]?.id || '', mentions: [] }
  const init = n ? { page: hasPage(n) ? String(n.page) : '', body: n.body || '', quote: n.quote || '', labelId: n.label_id || '', mentions: n.mentions || [] } : { ...blank, ...draft }
  const [f, setF] = useState(init), [err, setErr] = useState('')
  const put = p => { setF(x => ({ ...x, ...p })); setErr('') }
  const field = k => v => { setF(x => ({ ...x, [k]: typeof v === 'function' ? v(x[k]) : v })); setErr('') }
  const toast = useToast()
  const [lang] = useWritingLang()
  const bodyIn = useLangInput({ lang, toast, setValue: field('body') })
  const quoteIn = useLangInput({ lang, toast, setValue: field('quote') })
  const qDict = useDictation(t => setF(x => ({ ...x, quote: joinText(x.quote, t) })), setErr, speechLang(lang))
  const nDict = useDictation(t => setF(x => ({ ...x, body: joinText(x.body, t) })), setErr, speechLang(lang))

  async function save(another) {
    if (f.page && Number(f.page) < 1) return setErr(badPage())
    if (!f.body.trim() && !f.quote.trim()) return setErr(t('Add a thought or a quote.'))
    if (n) {
      const e = await d.updateNote(n.id, { page: f.page ? Number(f.page) : null, body: f.body.trim() || null, quote: f.quote.trim() || null, label_id: f.labelId || null }, f.mentions)
      if (e) return setErr(e)
      onSaved(t('Note updated')); onClose()
    } else {
      const r = await d.addNote({ page: f.page, body: f.body.trim(), quote: f.quote.trim(), labelId: f.labelId, mentions: f.mentions })
      if (!r.ok) return setErr(r.message)
      onSaved(savedMessage(f.page, r.queued), { undo: () => d.unsaveNote(r.id) })
      if (another) setF({ ...blank, page: f.page, labelId: f.labelId }); else onClose()
    }
  }
  const remove = () => { d.removeNote(n); onClose() }
  const labels = d.labels.map(l => <Chip key={l.id} size={m ? 'touch' : 'md'} selected={f.labelId === l.id} dot={labelColor(l.color_index)} onClick={() => put({ labelId: f.labelId === l.id ? '' : l.id })}>{shown(l.name)}</Chip>)
  const people = d.characters.map(c => <Chip key={c.id} size={m ? 'touch' : 'md'} selected={f.mentions.includes(c.id)} onClick={() => put({ mentions: toggle(f.mentions, c.id) })}>{firstName(c)}</Chip>)
  const pageInput = extra => (
    <TextInput inputMode="numeric" placeholder="–" value={f.page} onChange={e => put({ page: digits(e.target.value) })}
      onClear={() => put({ page: '' })} clearLabel={t('Clear page')} {...extra} />
  )
  // A theory that changes over several notes shows up in date order; one note rewritten keeps only its last version.
  // Neither field is required on its own, but a note needs one of them (save() says so if both are empty).
  const eitherHint = <div style={{ fontSize: 13, lineHeight: 1.5, color: 'var(--text-muted)', marginTop: -4 }}>{t('Write a thought, a quote, or both.')}</div>
  const editHint = n && <div style={{ fontSize: 13, lineHeight: 1.5, color: 'var(--text-muted)' }}>{t('Changed your mind? Add a new note instead, so you can see how your view changed.')}</div>

  if (m) return (
    <FormOverlay kind="sheet" tall title={n ? t('Edit note') : t('New note')} onClose={onClose} focus={false}>
      <div style={{ display: 'flex', gap: 10 }}>
        <Field platform="mobile" label={t('Page')} hint={t('Optional')} style={{ width: 92, flex: 'none' }}>
          {pageInput({ ground: 'page', size: 'lg', style: { width: 92 } })}
        </Field>
        <div style={{ flex: 1, minWidth: 0 }}><div style={cap}>{t('Label')}</div><div style={chipRow}>{labels}</div></div>
      </div>
      <Field platform="mobile" label={t('Your thought')}><TextArea size="lg" style={{ minHeight: 72 }} placeholder={t('What are you thinking?')} value={f.body} {...bodyIn.props} /></Field>
      <Suggestions input={bodyIn} platform="mobile" />
      <Field platform="mobile" label={t('Quote from the page')}><TextArea size="lg" className="app-quote" style={{ minHeight: 72 }} value={f.quote} {...quoteIn.props} /></Field>
      <Suggestions input={quoteIn} platform="mobile" />
      {eitherHint}
      {d.characters.length > 0 && <div><div style={cap}>{t('Who is it about? (optional)')}</div><div role="group" aria-label={t('Characters this note is about')} style={chipRow}>{people}</div></div>}
      {err && <ErrorText>{err}</ErrorText>}
      {editHint}
      <div style={{ display: 'flex', gap: 8 }}>
        <Button style={{ flex: 1 }} onClick={() => save(false)}>{t('Save')}</Button>
        <Button variant="subtle" platform="mobile" onClick={onClose}>{t('Cancel')}</Button>
        {n && <Button variant="subtle" platform="mobile" tone="danger" onClick={remove}>{t('Remove')}</Button>}
      </div>
    </FormOverlay>
  )
  const micRow = (text, dict) => (
    <span style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
      {text}<MicPill recording={dict.listening} onClick={dict.toggle} style={{ minHeight: 40 }}>{dict.listening ? t('Listening. Tap to stop') : t('Dictate')}</MicPill>
    </span>
  )
  return (
    <FormOverlay title={n ? t('Edit note') : t('New note')} onClose={onClose}>
      <Field label={t('Page (optional)')}>
        {pageInput({ pageNumber: true, style: { width: 110 } })}
      </Field>
      <div className="de-field">
        {micRow(t('Your note'), nDict)}
        <TextInput as="textarea" rows={3} aria-label={t('Your note')} value={f.body} placeholder={t('What are you thinking?')} {...bodyIn.props}
          style={{ padding: '10px 14px', lineHeight: 1.5, resize: 'vertical' }} />
        <Suggestions input={bodyIn} platform="desktop" />
      </div>
      <div className="de-field">
        {micRow(t('Quote from the book'), qDict)}
        <TextInput as="textarea" rows={3} aria-label={t('Quote from the book')} value={f.quote} placeholder={t('Type it or dictate it')} {...quoteIn.props}
          className="app-quote" style={{ padding: '10px 14px', lineHeight: 1.5, resize: 'vertical', fontSize: 16 }} />
        <Suggestions input={quoteIn} platform="desktop" />
      </div>
      {eitherHint}
      {err && <ErrorText>{err}</ErrorText>}
      <div><Eyebrow style={{ marginBottom: 8 }}>{t('Label')}</Eyebrow><div role="group" aria-label={t('Label')} style={{ ...chipRow, gap: 8 }}>{labels}</div></div>
      {d.characters.length > 0 && <div><Eyebrow style={{ marginBottom: 8 }}>{t('Who is it about? (optional)')}</Eyebrow><div role="group" aria-label={t('Characters this note is about')} style={{ ...chipRow, gap: 8 }}>{people}</div></div>}
      {editHint}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <Button onClick={() => save(false)}>{t('Save')}</Button>
        {!n && <Button variant="subtle" onClick={() => save(true)}>{t('Save and add another')}</Button>}
      </div>
      {n && <Button variant="subtle" tone="danger" onClick={remove}>{t('Remove note')}</Button>}
    </FormOverlay>
  )
}

/* Rename-as-you-type with one write per pause; an empty or duplicate name is never saved. */
export function useDraftNames(items, save, dupMsg) {
  const [drafts, setDrafts] = useState({}), [err, setErr] = useState('')
  const timers = useRef({})
  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), [])
  const rename = (item, name) => {
    setDrafts(x => ({ ...x, [item.id]: name })); setErr('')
    clearTimeout(timers.current[item.id])
    timers.current[item.id] = setTimeout(async () => {
      const v = name.trim()
      if (!v || v === item.name) return
      if (items.some(o => o.id !== item.id && [o.name, shown(o.name)].some(x => x.toLowerCase() === v.toLowerCase()))) return setErr(dupMsg)
      const e = await save(item.id, { name: v })
      if (e) setErr(e); else setDrafts(x => { const n = { ...x }; delete n[item.id]; return n })
    }, 600)
  }
  return { nameOf: item => drafts[item.id] ?? shown(item.name), rename, err, setErr }
}

function LabelsOverlay({ d, platform, onClose }) {
  const m = platform === 'mobile'
  const [name, setName] = useState(''), [err, setErr] = useState('')
  const names = useDraftNames(d.labels, d.updateLabel, t('You already have a label with that name.'))
  const nameIn = useTyping(v => { setName(v); setErr('') })
  async function add(e) {
    e && e.preventDefault()
    const n = nameIn.finish(name).trim()
    if (!n) return setErr(t('Give the label a name.'))
    if (d.labels.some(l => [l.name, shown(l.name)].some(x => x.toLowerCase() === n.toLowerCase()))) return setErr(t('You already have a label with that name.'))
    const e2 = await d.addLabel(n); e2 ? setErr(e2) : (setName(''), setErr(''))
  }
  const count = l => d.notes.filter(n => n.label_id === l.id).length
  const rows = d.labels.map(l => (
    <TypedSwatchRow key={l.id} platform={platform} color={labelColor(l.color_index)} value={names.nameOf(l)} count={m ? undefined : count(l)}
      onCycle={() => d.updateLabel(l.id, { color_index: (l.color_index + 1) % LABEL_COLORS.length })}
      onValue={v => names.rename(l, v)} onRemove={() => d.removeLabel(l)}
      inputLabel={t('Label name')} removeLabel={t('Delete label {name}', { name: shown(l.name) })} />
  ))
  const adder = (
    <>
    <form onSubmit={add} style={{ display: 'flex', gap: 8 }}>
      <TextInput ground={m ? 'page' : 'card'} size={m ? 'lg' : 'md'} style={{ flex: 1, minWidth: 0 }} placeholder={m ? t('New label') : t('New label, for example Foreshadowing')}
        aria-label={t('New label name')} value={name} maxLength={40} {...nameIn.props} />
      <Button type="submit">{t('Add')}</Button>
    </form>
    <Suggestions input={nameIn} platform={platform} />
    </>
  )
  const error = (err || names.err) && <ErrorText>{err || names.err}</ErrorText>
  if (m) return (
    <FormOverlay kind="sheet" title={t('Note labels')} onClose={onClose} focus={false}>
      <div style={{ fontSize: 13, lineHeight: 1.5, color: 'var(--text-muted)' }}>{t('Rename the defaults or add your own. Removing a label keeps its notes, marked Unlabelled.')}</div>
      {rows}{adder}{error}
    </FormOverlay>
  )
  return (
    <FormOverlay title={t('Note labels in {title}', { title: d.book.title })} onClose={onClose} focus={false}>
      <p style={{ margin: 0, fontSize: 13, lineHeight: 1.55, color: 'var(--text-muted)' }}>
        {t('Labels group your notes. Start with the four defaults, rename them, or add your own. Removing a label keeps its notes, marked Unlabelled.')}
      </p>
      <div>{rows}</div>
      {adder}{error}
    </FormOverlay>
  )
}
