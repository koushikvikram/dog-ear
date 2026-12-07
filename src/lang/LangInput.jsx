import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Chip, Eyebrow } from '../design-system/index.js'
import { LANGUAGES, nextLang } from './languages.js'
import { cached, suggest } from './transliterate.js'
import { looksBroken, repairBroken } from './tamilPdf.js'

const LETTER = /[A-Za-z]/
// Where `word` stands on its own in `x`, nearest to `start`; -1 if nowhere.
function locate(x, word, start) {
  const ok = i => x.slice(i, i + word.length) === word && !LETTER.test(x[i - 1] || '') && !LETTER.test(x[i + word.length] || '')
  if (ok(start)) return start
  let best = -1
  for (let i = x.indexOf(word); i >= 0; i = x.indexOf(word, i + 1)) if (ok(i) && (best < 0 || Math.abs(i - start) < Math.abs(best - start))) best = i
  return best
}

const muted = { fontSize: 13, lineHeight: 1.5, color: 'var(--text-muted)' }
const row = { display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }

/* Everything a note field needs to take words in another language. Spread `props` on the textarea and render
   <Suggestions input={…}/> under it.
     - Writing in a language with transliteration, English letters become that script a word at a time:
       while a word is typed its candidates show under the field; space, punctuation or Enter takes the
       highlighted one (↓ ↑ move it, Esc keeps the letters, a tap takes any). Letters typed in the script itself
       are left alone.
     - Pasting Tamil that a PDF scrambled (tamilPdf.js) puts it right, with Undo in a toast.
     - Enter while a keyboard is still composing a letter belongs to the keyboard (onKeyDown returns true).
     - Ctrl+G switches the writing language.
   setValue must take a value or an updater function, like a useState setter. */
export function useLangInput({ lang, setLang, setValue, toast }) {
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
        setCur(c => (c && c.word === word ? { ...c, error: tr.name + ' typing needs a connection. Your letters stay as typed.' } : c))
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
    if (setLang && e.ctrlKey && !e.metaKey && !e.altKey && (e.key === 'g' || e.key === 'G')) { e.preventDefault(); setLang(nextLang(lang)); return true }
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
    toast && toast('Fixed Tamil copied from a PDF. Check it against the page.', {
      undo: () => setValue(x => (x.slice(a, a + fixed.length) === fixed ? x.slice(0, a) + text + x.slice(a + fixed.length) : x)),
    })
  }

  // Leaving the field takes the highlighted word, as a space would.
  const onBlur = () => { if (cur?.list?.length) choose(cur.hot); else setCur(null) }

  const props = { onChange, onKeyDown, onPaste, onBlur, lang: lang.id }
  // English letters typed for Tamil are not English words: keep phone keyboards from correcting or capitalising them.
  if (tr) Object.assign(props, { autoCorrect: 'off', autoCapitalize: 'none', autoComplete: 'off', spellCheck: false })
  return { props, cur, choose, lang }
}

/** Candidates for the word being typed, under its field. Nothing while no word is being typed. */
export function Suggestions({ input, platform, style }) {
  const { cur, choose, lang } = input
  if (!cur) return null
  const m = platform === 'mobile'
  let body
  if (cur.error) body = <span style={muted}>{cur.error}</span>
  else if (!cur.list) body = <span style={muted}>Finding {lang.name} words for “{cur.word}”…</span>
  else if (!cur.list.length) body = <span style={muted}>No {lang.name} words for “{cur.word}”. It stays as typed.</span>
  else body = (
    <>
      <div role="listbox" aria-label={lang.name + ' words for ' + cur.word} style={row}>
        {cur.list.map((w, i) => (
          <Chip key={w} size={m ? 'touch' : 'md'} role="option" aria-pressed={undefined} aria-selected={i === cur.hot} selected={i === cur.hot}
            lang={lang.id} onMouseDown={e => e.preventDefault()} onClick={() => choose(i)}>{w}</Chip>
        ))}
      </div>
      {!m && <span style={muted}>Space takes the highlighted word; ↓ for the next, Esc keeps “{cur.word}”.</span>}
    </>
  )
  return <div aria-live="polite" style={{ ...row, gap: 8, ...style }}>{body}</div>
}

/** The writing-language choice for note fields, with a line on how typing works in the chosen language. */
export function WriteIn({ lang, setLang, platform, style, hint = true }) {
  const m = platform === 'mobile'
  return (
    <div style={style}>
      <div role="radiogroup" aria-label="Write notes in" style={{ ...row, gap: m ? 6 : 8 }}>
        {m ? <span style={{ fontSize: 12, color: 'var(--text-muted)', marginRight: 4 }}>Write in</span> : <Eyebrow as="span" style={{ marginRight: 4 }}>Write in</Eyebrow>}
        {LANGUAGES.map(l => (
          <Chip key={l.id} size={m ? 'touch' : 'md'} role="radio" aria-pressed={undefined} aria-checked={l.id === lang.id} selected={l.id === lang.id}
            lang={l.id} onClick={() => setLang(l.id)}>{l.label}</Chip>
        ))}
      </div>
      {hint && lang.transliterate && (
        <div style={{ ...muted, marginTop: 6 }}>
          Type {lang.name} in English letters, like {lang.example}. Google converts each word as you type{m ? '.' : ', and dictation listens for ' + lang.name + '. Ctrl+G switches back.'}
        </div>
      )}
    </div>
  )
}
