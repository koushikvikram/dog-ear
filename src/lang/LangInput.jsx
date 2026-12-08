import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Chip, Icon, Menu, MenuItem, SwatchRow } from '../design-system/index.js'
import { useDismiss } from '../ui/overlays.jsx'
import { useToast } from '../util.jsx'
import { LANGUAGES, currentLang, nextLang, useWritingLang } from './languages.js'
import { cached, suggest } from './transliterate.js'
import { looksBroken, repairBroken } from './tamilPdf.js'
import { INTERFACES, setInterfaceLang, t, useInterfaceLang } from '../i18n/index.js'

// A language's name in the interface language: Tamil, or தமிழ் when Dog-Ear is in Tamil. inLang is "in Tamil" as one
// phrase, since Tamil writes it as one word with its ending (தமிழில், ஆங்கிலத்தில்).
const langName = l => t(l.name || l.label)
const inLang = l => t('in ' + (l.name || l.label))

const LETTER = /[A-Za-z]/
// Where `word` stands on its own in `x`, nearest to `start`; -1 if nowhere.
function locate(x, word, start) {
  const ok = i => x.slice(i, i + word.length) === word && !LETTER.test(x[i - 1] || '') && !LETTER.test(x[i + word.length] || '')
  if (ok(start)) return start
  let best = -1
  for (let i = x.indexOf(word); i >= 0; i = x.indexOf(word, i + 1)) if (ok(i) && (best < 0 || Math.abs(i - start) < Math.abs(best - start))) best = i
  return best
}

/* Whether a mouse button or finger is down. Leaving a field by clicking a button takes the highlighted word, and
   the candidates under the field go away: if they went at once, the button would move out from under the pointer
   before the click lands, and the click would be lost. So they stay until the pointer comes up. */
let pointerDown = false
if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', () => { pointerDown = true }, true)
  window.addEventListener('pointerup', () => setTimeout(() => { pointerDown = false }, 0), true)
  window.addEventListener('pointercancel', () => { pointerDown = false }, true)
}
const afterPointer = f => {
  if (!pointerDown) return f()
  const up = () => { window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true); setTimeout(f, 0) }
  window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true)
}

const muted = { fontSize: 13, lineHeight: 1.5, color: 'var(--text-muted)' }
const row = { display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }

/* Everything a text field needs to take words in another language. Spread `props` on the input or textarea and
   render <Suggestions input={…}/> under it. Most fields want useTyping below, which follows the writing language
   chosen in the top bar.
     - Writing in a language with transliteration, English letters become that script a word at a time:
       while a word is typed its candidates show under the field; space, punctuation or Enter takes the
       highlighted one (↓ ↑ move it, Esc keeps the letters, a tap takes any). Letters typed in the script itself
       are left alone.
     - Pasting Tamil that a PDF scrambled (tamilPdf.js) puts it right, with Undo in a toast.
     - Enter while a keyboard is still composing a letter belongs to the keyboard (onKeyDown returns true).
   A field with keys of its own calls props.onKeyDown first and stops when it returns true. A field that saves on
   blur or Enter saves finish(value): the value with the word being typed already converted.
   setValue must take a value or an updater function, like a useState setter. */
export function useTyping(setValue) {
  const [lang] = useWritingLang()
  const toast = useToast()
  return useLangInput({ lang, setValue, toast })
}

export function useLangInput({ lang, setValue, toast }) {
  const el = useRef(null), caretTo = useRef(null), prev = useRef(''), skip = useRef(null), req = useRef(null)
  const [cur, setCur] = useState(null)   // the English word at the caret: { word, start, list, hot, error }
  const tr = lang.transliterate ? lang : null

  useEffect(() => setCur(null), [lang.id])
  useEffect(() => () => req.current?.abort(), [])
  // After a word is replaced, put the caret back where the person was typing.
  useLayoutEffect(() => {
    if (el.current) prev.current = el.current.value
    if (caretTo.current != null && el.current && document.activeElement === el.current) el.current.setSelectionRange(caretTo.current, caretTo.current)
    caretTo.current = null
  })

  // Replace `word` with `pick`: at `start`, or, when text before it changed meanwhile, where it is nearest.
  const place = (word, start, pick) => setValue(x => {
    start = locate(x, word, start)
    if (start < 0) return x
    // Several replacements can land in one render: count from the caret the previous one left.
    const at = el.current && document.activeElement === el.current ? caretTo.current ?? el.current.selectionStart : null
    if (at != null && at >= start + word.length) caretTo.current = at + pick.length - word.length
    return x.slice(0, start) + pick + x.slice(start + word.length)
  })
  // Take a candidate now, or the first one once it arrives.
  const take = (word, start, list, i = 0) => {
    if (list) { if (list.length) place(word, start, list[i] ?? list[0]) }
    else suggest(word, tr).then(l => l.length && place(word, start, l[0])).catch(() => {})
  }

  const lookup = (word, start) => {
    const have = cached(word, tr)
    setCur(c => ({ word, start, list: have || null, hot: c && c.word === word ? c.hot : 0, error: '' }))
    if (have) return
    req.current?.abort()
    const ac = new AbortController(); req.current = ac
    suggest(word, tr, ac.signal)
      .then(list => setCur(c => (c && c.word === word && c.start === start ? { ...c, list } : c)))
      .catch(e => {
        if (e.name === 'AbortError') return
        setCur(c => (c && c.word === word ? { ...c, error: t('{lang} typing needs a connection. Your letters stay as typed.', { lang: langName(tr) }) } : c))
      })
  }

  const onChange = e => {
    const t = e.target, v = t.value, caret = t.selectionStart
    el.current = t
    const added = v.length - prev.current.length
    prev.current = v
    setValue(v)
    if (!tr) return
    const before = v.slice(0, caret)
    // Words finished by what was just typed: a space or a mark right after them. A key adds one character, but a
    // phone keyboard may add a word and its space at once. Pasted English stays English.
    const typed = !/^insertFrom/.test(e.nativeEvent?.inputType || '')
    const done = []
    if (added >= 1 && typed) for (const m of before.matchAll(/[A-Za-z]+(?=[^A-Za-z])/g)) if (m.index + m[0].length >= caret - added) done.push({ word: m[0], start: m.index })
    if (done.length) {
      // Right to left, so a replacement does not move the words still to come.
      for (const { word, start } of done.reverse()) {
        const c = cur && cur.word === word ? cur : null
        if (skip.current !== word) take(word, start, c?.list || cached(word, tr), c?.hot)
      }
      skip.current = null
    }
    const run = before.match(/[A-Za-z]+$/)
    if (run && !/[A-Za-z]/.test(v[caret] || '') && skip.current !== run[0]) lookup(run[0], caret - run[0].length)
    else setCur(null)
  }

  const choose = i => {
    const c = cur
    setCur(null)
    if (c) take(c.word, c.start, c.list, i)
  }

  const onKeyDown = e => {
    el.current = e.target
    if (e.nativeEvent.isComposing || e.keyCode === 229) return true
    if (!cur) return false
    const n = cur.list?.length || 0
    if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && n > 1) {
      e.preventDefault()
      setCur({ ...cur, hot: (cur.hot + (e.key === 'ArrowDown' ? 1 : n - 1)) % n })
      return true
    }
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); choose(cur.hot); return true }
    if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation()
      skip.current = cur.word   // until that word is finished
      setCur(null)
      return true
    }
    return false
  }

  const onPaste = e => {
    const text = e.clipboardData?.getData('text/plain')
    if (!looksBroken(text)) return
    e.preventDefault()
    const t = e.target, a = t.selectionStart, b = t.selectionEnd
    const fixed = repairBroken(text).text
    el.current = t
    caretTo.current = a + fixed.length
    setValue(x => x.slice(0, a) + fixed + x.slice(b))
    toast && toast(t('Fixed Tamil copied from a PDF. Check it against the page.'), {
      undo: () => setValue(x => (x.slice(a, a + fixed.length) === fixed ? x.slice(0, a) + text + x.slice(a + fixed.length) : x)),
    })
  }

  // Leaving the field takes the highlighted word, as a space would.
  const onBlur = () => {
    const c = cur
    if (!c) return
    // Candidates still on their way: the first one replaces the word when it comes.
    if (!c.error) take(c.word, c.start, c.list, c.hot)
    afterPointer(() => setCur(x => (x === c ? null : x)))
  }

  // The value as it will read once the word being typed is converted, for a field that saves now.
  const finish = v => {
    const c = cur, w = c?.list?.[c.hot]
    if (!w) return v
    const at = locate(v, c.word, c.start)
    return at < 0 ? v : v.slice(0, at) + w + v.slice(at + c.word.length)
  }

  const props = { onChange, onKeyDown, onPaste, onBlur, lang: lang.id }
  // English letters typed for Tamil are not English words: keep phone keyboards from correcting or capitalising them.
  if (tr) Object.assign(props, { autoCorrect: 'off', autoCapitalize: 'none', autoComplete: 'off', spellCheck: false })
  // Forget the word being typed, for a field emptied by code (after adding what was searched for).
  const clear = () => { setCur(null); skip.current = null }
  return { props, cur, choose, finish, clear, lang }
}

/** A field's own key handler, run after the typing keys: f runs only when typing did not take the key. */
export const keysAfter = (input, f) => e => { if (!input.props.onKeyDown(e) && f) f(e) }

/* SwatchRow (a label, collection or tie type you can rename) keeps its input to itself, so typing listens around
   it: keys, paste and leaving bubble up from the input to this wrapper. `onValue` gets the new name. */
export function TypedSwatchRow({ value, onValue, platform, ...rest }) {
  const latest = useRef(value); latest.current = value
  const t = useTyping(v => onValue(typeof v === 'function' ? v(latest.current) : v))
  const on = f => e => { if (/^(INPUT|TEXTAREA)$/.test(e.target.tagName)) f(e) }
  return (
    <div style={{ display: 'contents' }} onKeyDown={on(t.props.onKeyDown)} onPaste={on(t.props.onPaste)} onBlur={on(t.props.onBlur)}>
      <SwatchRow platform={platform} name={value} onRename={t.props.onChange} {...rest} />
      <Suggestions input={t} platform={platform} style={{ padding: '6px 0' }} />
    </div>
  )
}

/** Candidates for the word being typed, under its field. Nothing while no word is being typed. */
export function Suggestions({ input, platform, style, keys = true }) {
  const { cur, choose, lang } = input
  if (!cur) return null
  const m = platform === 'mobile'
  let body
  if (cur.error) body = <span style={muted}>{cur.error}</span>
  else if (!cur.list) body = <span style={muted}>{t('Finding {lang} words for “{word}”…', { lang: langName(lang), word: cur.word })}</span>
  else if (!cur.list.length) body = <span style={muted}>{t('No {lang} words for “{word}”. It stays as typed.', { lang: langName(lang), word: cur.word })}</span>
  else body = (
    <>
      <div role="listbox" aria-label={t('{lang} words for {word}', { lang: langName(lang), word: cur.word })} style={row}>
        {cur.list.map((w, i) => (
          <Chip key={w} size={m ? 'touch' : 'md'} role="option" aria-pressed={undefined} aria-selected={i === cur.hot} selected={i === cur.hot}
            lang={lang.id} onMouseDown={e => e.preventDefault()} onClick={() => choose(i)}>{w}</Chip>
        ))}
      </div>
      {!m && keys && <span style={muted}>{t('Space takes the highlighted word; ↓ for the next, Esc keeps “{word}”.', { word: cur.word })}</span>}
    </>
  )
  return <div aria-live="polite" style={{ ...row, gap: 8, ...style }}>{body}</div>
}

/* The language button in the top bar of every screen. Its menu has two choices: the language Dog-Ear is shown in,
   and the language notes are written in. Choosing an interface language sets the writing language to match; the
   writing language can then be changed on its own, so the button names both when they differ. Every text field
   follows the writing language (useTyping). Ctrl+G switches the writing language from anywhere; switching to a
   language typed in English letters says how, once per switch. */
export function LanguageMenu({ platform }) {
  const [lang, setLang] = useWritingLang()
  const [ui] = useInterfaceLang()
  const [open, setOpen] = useState(false)
  const ref = useRef()
  const toast = useToast()
  const m = platform === 'mobile'
  useDismiss(ref, open, () => setOpen(false))
  const howTo = l => t('Type it in English letters, like {example}, and each word turns into {lang}.', { example: l.example, lang: langName(l), inLang: inLang(l) })
  const pick = id => {
    setOpen(false)
    if (id === lang.id) return
    setLang(id)
    const l = LANGUAGES.find(x => x.id === id)
    toast(t('Writing {inLang}.', { inLang: inLang(l) }) + (l.transliterate ? ' ' + howTo(l) + (m ? '' : ' ' + t('Ctrl+G switches back.')) : ''))
  }
  const pickUi = id => {
    setOpen(false)
    if (id === ui.id && id === lang.id) return
    setInterfaceLang(id)
    setLang(id)
    const l = LANGUAGES.find(x => x.id === id)
    toast(t('Dog-Ear is now {inLang}.', { inLang: inLang(l) }) + (l?.transliterate ? ' ' + t('Notes are written {inLang} too.', { inLang: inLang(l) }) + ' ' + howTo(l) : ''))
  }
  const pickRef = useRef(pick); pickRef.current = pick
  useEffect(() => {
    const onKey = e => {
      if (!e.ctrlKey || e.metaKey || e.altKey || (e.key !== 'g' && e.key !== 'G') || e.isComposing) return
      e.preventDefault()
      pickRef.current(nextLang(currentLang()))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])  // eslint-disable-line
  const short = l => (m && l.id === 'en' ? 'EN' : l.label)
  const item = (l, on, onPick) => (
    <MenuItem key={l.id} role="menuitemradio" aria-checked={on} onClick={() => onPick(l.id)} style={{ gap: 10 }}>
      <span lang={l.id} style={{ flex: 1 }}>{l.label}{l.name && <span lang="en" style={{ color: 'var(--text-muted)' }}> · {l.name}</span>}</span>
      {on && <Icon name="check" size={16} />}
    </MenuItem>
  )
  return (
    <div ref={ref} style={{ position: 'relative', flex: 'none' }}>
      <button type="button" className="de-acct" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(o => !o)}
        aria-label={t('Dog-Ear {inUi}, writing {inLang}. Change the language', { inUi: inLang(ui), inLang: inLang(lang) })} style={m ? { padding: '0 10px', gap: 6 } : null}>
        <span lang={ui.id}>{short(ui)}</span>
        {lang.id !== ui.id && <span lang={lang.id} style={{ color: 'var(--text-muted)' }}>/ {short(lang)}</span>}
        <Icon name="chevron-down" size={12} />
      </button>
      {open && (
        <Menu header={t('Show Dog-Ear in')} style={{ minWidth: 220 }}>
          {INTERFACES.map(l => item(l, l.id === ui.id, pickUi))}
          <div className="de-menu__head" style={{ borderTop: '1px solid var(--divider)', marginTop: 4 }}>{t('Write in')}</div>
          {LANGUAGES.map(l => item(l, l.id === lang.id, pick))}
          {lang.transliterate && (
            <div style={{ ...muted, fontSize: 12, padding: '8px 12px 6px', borderTop: '1px solid var(--divider)', marginTop: 4, maxWidth: 240 }}>
              {t('Type {lang} in English letters, like {example}. Google converts each word as you type.', { lang: langName(lang), example: lang.example })}{m ? '' : ' ' + t('Ctrl+G switches the writing language.')}
            </div>
          )}
        </Menu>
      )}
    </div>
  )
}
