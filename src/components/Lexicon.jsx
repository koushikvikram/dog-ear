import React, { useEffect, useState } from 'react'
import { supabase } from '../supabase.js'
import {
  Button, EmptyState, ErrorText, Eyebrow, Icon, HelperText, MicButton, Panel, SearchField, Suggestion, WordCard, WordEntry,
} from '../design-system/index.js'
import { useDictation, useToast } from '../util.jsx'
import { FormOverlay } from '../ui/overlays.jsx'
import { speechLang, useWritingLang } from '../lang/languages.js'
import { Suggestions as Spellings, useTyping } from '../lang/LangInput.jsx'
import { isTamil, taEntries, taPrefix } from '../lang/taWiktionary.js'
import { t } from '../i18n/index.js'

// Shared cache first, then the free dictionary API (Tamil Wiktionary for a Tamil word), then save the result for next time.
async function lookup(raw) {
  const w = raw.trim().toLowerCase()
  const { data } = await supabase.from('dictionary').select('entry').eq('word', w).maybeSingle()
  if (data) return data.entry
  if (isTamil(w)) {
    const entry = taKnown.has(w) ? taKnown.get(w) : (await taRead([w]))[w]
    if (entry) supabase.rpc('cache_definition', { p_word: w, p_entry: entry }).then(() => {}, () => {})
    return entry || null
  }
  const r = await fetch('https://api.dictionaryapi.dev/api/v2/entries/en/' + encodeURIComponent(w))
  if (r.status === 404) return null
  if (!r.ok) throw new Error('lookup failed')
  const j = await r.json()
  const entry = {
    word: j[0].word, phonetic: j[0].phonetic || (j[0].phonetics || []).map(p => p.text).find(Boolean) || '',
    meanings: (j[0].meanings || []).slice(0, 4).map(m => ({ pos: m.partOfSpeech, defs: (m.definitions || []).slice(0, 2).map(d => ({ d: d.definition, e: d.example || '' })) })),
  }
  supabase.rpc('cache_definition', { p_word: w, p_entry: entry }).then(() => {}, () => {}) // fire and forget
  return entry
}

const norm = q => q.trim().toLowerCase()
// What was said, as a word to look up: letters of any script, at most two words.
const spoken = t => t.toLowerCase().replace(/[^\p{L}\p{M}' -]/gu, '').trim().split(/\s+/).slice(0, 2).join(' ')
const escapeLike = s => s.replace(/[\\%_]/g, c => '\\' + c)
const first = entry => {
  const m = entry?.meanings?.[0]
  return { pos: m?.pos || '', def: m?.defs?.[0]?.d || '', ph: entry?.phonetic || '' }
}
// "noun · /ˈswɒləʊ/": part of speech and pronunciation, whichever the dictionary has. The English dictionaries'
// parts of speech are shown in the interface language; Tamil Wiktionary's are already in Tamil.
const POS = ['noun', 'verb', 'adjective', 'adverb', 'pronoun', 'preposition', 'conjunction', 'interjection', 'determiner', 'exclamation', 'numeral', 'particle']
const posName = p => (POS.includes(p) ? t(p) : p)
const meta = x => (x ? [posName(x.pos), x.ph].filter(Boolean).join(' · ') : '')
const metaLine = { display: 'block', color: 'var(--text-secondary)' }
const NO_DEF = 'No definition found. You can still add it.'   // shown through t(), so it reads in the interface language
const defText = d => (d === NO_DEF ? t(NO_DEF) : d)
const offlineMsg = () => (navigator.onLine ? t('Could not reach the dictionary. Try again.') : t('You are offline. Only words looked up before are available.'))

/* Datamuse (https://www.datamuse.com/api/) lists words by prefix, most common first, with definitions,
   parts of speech and IPA. Entries it returns are kept for this visit, so a word added from a suggestion
   still has a definition when dictionaryapi.dev does not know it. */
const DM_POS = { n: 'noun', v: 'verb', adj: 'adjective', adv: 'adverb' }
const dmEntries = new Map()
async function datamuse(w) {
  const r = await fetch('https://api.datamuse.com/words?sp=' + encodeURIComponent(w.replace(/[*?#@,]/g, '')) + '*&md=dpr&ipa=1&max=20')
  if (!r.ok) throw new Error('datamuse failed')
  return (await r.json())
    .filter(x => /^[a-z][a-z'-]*$/.test(x.word) && x.defs?.length)
    .map(x => {
      const ipa = (x.tags || []).find(t => t.startsWith('ipa_pron:'))
      const meanings = x.defs.slice(0, 4).map(s => { const [p, d] = s.split('\t'); return { pos: DM_POS[p] || '', defs: [{ d: (d || p).trim(), e: '' }] } })
      const entry = { word: x.word, phonetic: ipa ? '/' + ipa.slice(9) + '/' : '', meanings }
      dmEntries.set(x.word, entry)
      return entry
    })
}

// One Datamuse request per prefix per visit: retyping or backspacing to letters already searched costs
// nothing, and a request still in flight is shared. Failures are forgotten so the next try asks again.
const dmPrefix = new Map()
function datamuseOnce(w) {
  let p = dmPrefix.get(w)
  if (!p) {
    p = datamuse(w).catch(e => { dmPrefix.delete(w); throw e })
    dmPrefix.set(w, p)
    if (dmPrefix.size > 200) dmPrefix.delete(dmPrefix.keys().next().value) // keep the memo small
  }
  return p
}

/* Tamil words come from Tamil Wiktionary (taWiktionary.js): headwords by prefix, and their meanings in Tamil.
   Entries read this visit are kept, null for a word with none we can read, so each word is asked for once. */
const taKnown = new Map()
async function taRead(words) {
  const ask = [...new Set(words.filter(w => !taKnown.has(w)))]
  if (ask.length) {
    const got = await taEntries(ask)
    for (const w of ask) taKnown.set(w, got[w] || null)
    if (taKnown.size > 500) taKnown.delete(taKnown.keys().next().value)
  }
  return Object.fromEntries(words.map(w => [w, taKnown.get(w) || null]))
}
const taPrefixMemo = new Map()
function taPrefixOnce(w, limit) {
  let p = taPrefixMemo.get(w)
  if (!p) {
    p = taPrefix(w, Math.max(limit, 10)).catch(e => { taPrefixMemo.delete(w); throw e })
    taPrefixMemo.set(w, p)
    if (taPrefixMemo.size > 200) taPrefixMemo.delete(taPrefixMemo.keys().next().value)
  }
  return p
}

// Tamil suggestions: Wiktionary's headwords for the prefix with their meanings, and Tamil words already cached.
async function tamilItems(w, limit, toItem) {
  const [cachedRes, titlesRes] = await Promise.allSettled([
    supabase.from('dictionary').select('word, entry').like('word', escapeLike(w) + '%').order('word').limit(limit),
    taPrefixOnce(w, limit),
  ])
  const cached = new Map((cachedRes.status === 'fulfilled' ? cachedRes.value.data || [] : []).map(c => [c.word, c.entry]))
  if (titlesRes.status !== 'fulfilled' && !cached.size) throw new Error('offline')
  const titles = titlesRes.status === 'fulfilled' ? titlesRes.value : []
  const read = await taRead(titles.filter(t => !cached.has(t)).slice(0, limit + 4)).catch(() => ({}))
  // A headword whose meaning cannot be read is left out, unless it is the word typed.
  let items = titles.map(t => (cached.has(t) ? toItem(t, cached.get(t)) : read[t] ? toItem(t, read[t]) : t === w ? { word: t, pos: '', def: NO_DEF } : null)).filter(Boolean)
  for (const [word, e] of cached) if (!items.some(i => i.word === word)) items.push(toItem(word, e))
  const ex = items.findIndex(i => i.word === w)
  if (ex > 0) items = [items[ex], ...items.slice(0, ex), ...items.slice(ex + 1)]
  if (ex < 0) {
    const own = taKnown.has(w) ? taKnown.get(w) : (await taRead([w]).catch(() => ({})))[w]
    items = [own ? toItem(w, own) : { word: w, pos: '', def: NO_DEF }, ...items]
  }
  return items.slice(0, limit)
}

// A saved word's entry: the cache or dictionaryapi.dev, else what Datamuse gave for it (cached for next time).
async function define(w) {
  const e = await lookup(w)
  if (e) return e
  const dm = dmEntries.get(w)
  if (dm) supabase.rpc('cache_definition', { p_word: w, p_entry: dm }).then(() => {}, () => {})
  return dm || null
}

// Suggestions for what is typed: Datamuse's prefix matches merged with the shared cache, exact match first.
function useSuggestions(q, limit) {
  const [s, setS] = useState({ items: [], busy: false, err: '' })
  useEffect(() => {
    const w = norm(q)
    if (!w) { setS({ items: [], busy: false, err: '' }); return }
    let live = true
    setS(x => ({ ...x, busy: true, err: '' }))
    const toItem = (word, e, extra) => { const f = first(e); return { word, ...f, ph: f.ph || extra?.phonetic || '' } }
    if (isTamil(w)) {
      const t = setTimeout(() => tamilItems(w, limit, toItem).then(
        items => live && setS({ items, busy: false, err: '' }),
        () => live && setS({ items: [{ word: w, pos: '', def: NO_DEF }], busy: false, err: offlineMsg() })), taPrefixMemo.has(w) ? 0 : 250)
      return () => { live = false; clearTimeout(t) }
    }
    const t = setTimeout(async () => {
      const [cachedRes, dmRes] = await Promise.allSettled([
        supabase.from('dictionary').select('word, entry').like('word', escapeLike(w) + '%').order('word').limit(limit),
        w.length >= 2 ? datamuseOnce(w) : Promise.resolve([]),
      ])
      if (!live) return
      const cached = new Map((cachedRes.status === 'fulfilled' ? cachedRes.value.data || [] : []).map(c => [c.word, c.entry]))
      const dm = dmRes.status === 'fulfilled' ? dmRes.value : null
      // Datamuse decides the order; a word already in the cache keeps the cache's definition.
      let items = (dm || []).map(e => (cached.has(e.word) ? toItem(e.word, cached.get(e.word), e) : toItem(e.word, e)))
      for (const [word, e] of cached) if (!items.some(i => i.word === word)) items.push(toItem(word, e))
      const ex = items.findIndex(i => i.word === w)
      if (ex > 0) items = [items[ex], ...items.slice(0, ex), ...items.slice(ex + 1)]
      if (ex >= 0 || (dm && items.length)) { setS({ items: items.slice(0, limit), busy: false, err: '' }); return }
      // Datamuse unreachable or nothing found: try the exact word, as before.
      setS({ items: items.slice(0, limit), busy: true, err: '' })
      try {
        const entry = await lookup(w)
        if (!live) return
        items = entry ? [toItem(w, entry), ...items] : [...items, { word: w, pos: '', def: NO_DEF }]
        setS({ items: items.slice(0, limit), busy: false, err: '' })
      } catch {
        if (live) setS({ items: [...items, { word: w, pos: '', def: NO_DEF }].slice(0, limit), busy: false, err: offlineMsg() })
      }
    }, dmPrefix.has(w) ? 0 : 250) // already fetched: no need to wait for a pause in typing
    return () => { live = false; clearTimeout(t) }
  }, [q, limit])
  return s
}

// Definitions for the saved words: one query to the cache, then a lookup for any it does not have.
function useDefinitions(words) {
  const [defs, setDefs] = useState({})
  const key = words.map(w => w.word.toLowerCase()).sort().join('|')
  useEffect(() => {
    let live = true
    const list = key ? key.split('|') : []
    const missing = list.filter(w => !(w in defs))
    if (!missing.length) return
    ;(async () => {
      let rows = []
      try { const { data } = await supabase.from('dictionary').select('word, entry').in('word', missing); rows = data || [] } catch { /* offline */ }
      if (!live) return
      const got = Object.fromEntries(rows.map(r => [r.word, first(r.entry)]))
      setDefs(x => ({ ...x, ...got }))
      // Tamil words not in the cache: one Wiktionary request for all of them, before the one-by-one lookups below.
      const ta = missing.filter(w => !got[w] && isTamil(w))
      if (ta.length) { try { await taRead(ta.slice(0, 50)) } catch { /* offline */ } if (!live) return }
      for (const w of missing.filter(w => !got[w]).slice(0, 12)) {
        try { const e = await define(w); if (!live) return; setDefs(x => ({ ...x, [w]: e ? first(e) : { pos: '', def: '', ph: '' } })) }
        catch { if (!live) return }
      }
    })()
    return () => { live = false }
  }, [key])  // eslint-disable-line
  return w => defs[w.word.toLowerCase()]
}

export default function Lexicon({ d, platform, header }) {
  const m = platform === 'mobile'
  const [adding, setAdding] = useState(false)
  const def = useDefinitions(d.words)
  const toast = useToast()
  const meaning = w => { const x = def(w); return x ? x.def || t('No definition saved.') : t('Looking up…') }

  if (m) return (
    <div style={{ padding: '14px 12px 24px', display: 'flex', flexDirection: 'column', gap: 14 }}>
      <PhoneSearch d={d} toast={toast} />
      {d.words.length === 0 && <EmptyState style={{ margin: '8px 4px' }}>{t('No words yet. Search above and add the ones you want to remember.')}</EmptyState>}
      {d.words.map(w => (
        <WordCard key={w.id} word={w.word} onRemove={() => d.removeWord(w)}
          definition={<>{meta(def(w)) && <span style={metaLine}>{meta(def(w))}</span>}{meaning(w)}</>} />
      ))}
    </div>
  )
  return (
    <>
      {header(<Button icon="plus" onClick={() => setAdding(true)}>{t('Add word')}</Button>)}
      {d.words.length === 0 && <EmptyState style={{ margin: '36px 0' }}>{t('No words yet. Choose Add word to search the dictionary.')}</EmptyState>}
      {d.words.map(w => <WordEntry key={w.id} word={w.word} pos={meta(def(w))} definition={meaning(w)} onRemove={() => d.removeWord(w)} />)}
      {adding && <AddWordDrawer d={d} onClose={() => setAdding(false)} />}
    </>
  )
}

/* The search box in the writing language. Typed for Tamil in English letters, a word is looked up as its likeliest
   Tamil spelling while it is still being typed; the other spellings show as chips under the box. Until a spelling
   has come back nothing is looked up, so English words do not flash past. */
function useWordSearch(setMsg) {
  const [q, setQ] = useState('')
  const [lang] = useWritingLang()
  const qIn = useTyping(v => { setQ(v); setMsg('') })
  const sought = qIn.finish(q)
  const waiting = !!qIn.cur && /[A-Za-z]/.test(sought)
  const set = v => { setQ(v); qIn.clear() }
  return { q, set, qIn, query: waiting ? '' : sought, waiting, speech: speechLang(lang) }
}

function AddWordDrawer({ d, onClose }) {
  const [hot, setHot] = useState(0), [msg, setMsg] = useState('')
  const ws = useWordSearch(setMsg), q = ws.q, setQ = ws.set
  const s = useSuggestions(ws.query, 6)
  const dict = useDictation(t => { setQ(spoken(t)); setHot(0); setMsg('') }, setMsg, ws.speech)
  const have = new Set(d.words.map(w => w.word.toLowerCase()))
  useEffect(() => setHot(0), [s.items.length])
  async function add(word) {
    if (have.has(word)) return
    const e = await d.addWord(word)
    e ? setMsg(e) : (setQ(''), setMsg(''))
  }
  // The arrows and Enter work the list of words; Esc first keeps English letters as typed, then empties the box.
  const onKey = e => {
    if (e.nativeEvent.isComposing || e.keyCode === 229) return
    if (e.key === 'Escape' && ws.qIn.cur) { ws.qIn.props.onKeyDown(e); return }
    if (e.key === 'ArrowDown') { e.preventDefault(); setHot(i => Math.min(i + 1, Math.max(s.items.length - 1, 0))) }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setHot(i => Math.max(i - 1, 0)) }
    else if (e.key === 'Enter') { e.preventDefault(); const r = s.items[hot]; if (r) add(r.word) }
    else if (e.key === 'Escape' && q) { e.preventDefault(); e.stopPropagation(); setQ('') }
  }
  const err = msg || s.err
  return (
    <FormOverlay title={t('Add to {title}', { title: d.book.title })} onClose={onClose}>
      <div style={{ margin: '-8px -24px -28px', display: 'flex', flexDirection: 'column' }}>
        <div className="de-search de-search--lg" style={{ margin: '0 24px 8px', borderColor: dict.listening ? 'var(--accent)' : undefined }}>
          <Icon name="search" size={18} />
          <input aria-label={t('Search for a word')} placeholder={dict.listening ? t('Listening… say one word') : t('Search for a word')} value={q} autoFocus autoCapitalize="none"
            {...ws.qIn.props} onKeyDown={onKey} className="de-search__input" />
          <MicButton on={dict.listening} label={dict.listening ? t('Stop dictation') : t('Say a word to look up')} onClick={dict.toggle} style={{ flex: 'none', marginRight: -10 }} />
        </div>
        <Spellings input={ws.qIn} platform="desktop" keys={false} style={{ margin: '0 24px 8px' }} />
        {err && <ErrorText style={{ margin: '0 24px 8px' }}>{err}</ErrorText>}
        <div style={{ flex: 1, padding: '4px 0 16px' }} role="listbox" aria-label={t('Suggestions')}>
          {s.items.map((r, i) => (
            <Suggestion key={r.word} word={r.word} pos={meta(r)} definition={defText(r.def)} badge={have.has(r.word) ? t('Saved') : ''} hot={i === hot}
              role="option" aria-selected={i === hot} onClick={() => add(r.word)} onMouseEnter={() => setHot(i)} />
          ))}
          {!q.trim() && <HelperText>{t('Start typing to see words and their meanings.')}</HelperText>}
          {ws.query.trim() && s.busy && s.items.length === 0 && <HelperText>{t('Looking up…')}</HelperText>}
          {ws.query.trim() && !s.busy && s.items.length === 0 && <HelperText>{t('No matching words. Try a different spelling.')}</HelperText>}
        </div>
      </div>
    </FormOverlay>
  )
}

function PhoneSearch({ d, toast }) {
  const [msg, setMsg] = useState('')
  const ws = useWordSearch(setMsg), q = ws.q, setQ = ws.set
  const s = useSuggestions(ws.query, 3)
  const dict = useDictation(t => { setQ(spoken(t)); setMsg('') }, setMsg, ws.speech)
  const have = new Set(d.words.map(w => w.word.toLowerCase()))
  async function add(word) {
    if (have.has(word)) return
    const e = await d.addWord(word)
    if (e) return setMsg(e)
    setQ(''); setMsg(''); toast(t('“{word}” added', { word }))
  }
  const err = msg || s.err
  return (
    <Panel platform="mobile" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <Eyebrow style={{ color: dict.listening ? 'var(--accent)' : undefined }}>{dict.listening ? t('Listening… say one word') : t('Look up or add a word')}</Eyebrow>
      <SearchField size="touch" placeholder={t('Search the dictionary')} value={q} onChange={ws.qIn.props.onChange}
        inputProps={{ autoCapitalize: 'none', enterKeyHint: 'search', ...ws.qIn.props }} style={{ borderColor: dict.listening ? 'var(--accent)' : undefined }}
        trailing={<MicButton on={dict.listening} label={dict.listening ? t('Stop dictation') : t('Say a word to look up')} onClick={dict.toggle} style={{ flex: 'none', width: 40, height: 40 }} />} />
      <Spellings input={ws.qIn} platform="mobile" />
      {err && <ErrorText>{err}</ErrorText>}
      {ws.query.trim() && s.busy && s.items.length === 0 && <div className="app-meta">{t('Looking up…')}</div>}
      {ws.query.trim() && !s.busy && s.items.length === 0 && <div className="app-meta">{t('No matching words. Try a different spelling.')}</div>}
      {s.items.map(r => {
        const added = have.has(r.word)
        return (
          <div key={r.word} style={{ display: 'flex', alignItems: 'center', gap: 10, paddingTop: 8, borderTop: '1px solid var(--divider)' }}>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontWeight: 700, fontSize: 15 }}>{r.word}</div>
              <div style={{ fontSize: 13, lineHeight: 1.5, color: 'var(--text-muted)' }}>{meta(r) && <span style={metaLine}>{meta(r)}</span>}{defText(r.def)}</div>
            </div>
            <Button style={{ minHeight: 44, padding: '0 14px' }} disabled={added} onClick={() => add(r.word)}>{added ? t('Added') : t('Add')}</Button>
          </div>
        )
      })}
    </Panel>
  )
}
