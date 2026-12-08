import React, { useEffect, useState } from 'react'
import { setStrings } from '../design-system/index.js'
import TA, { TA_NOUNS, TA_STORED } from './ta.js'

/* The language Dog-Ear itself is shown in: every screen, message, menu and label, the design system's own text
   included. It is a separate choice from the language notes are written in (lang/languages.js), so a reader can
   use Dog-Ear in Tamil and write about an English book in English, or the other way round. Picking an interface
   language also switches writing to it; the writing language can then be changed on its own.

   Text is written in English in the code and looked up here: t('Your books') is the Tamil for it when Tamil is
   on, and the English itself otherwise, so a missing translation shows English rather than nothing. {name} in a
   text stands for a value filled in when shown, so a translation can put it where its grammar needs it. */
export const INTERFACES = [
  { id: 'en', label: 'English', locale: 'en-GB' },
  { id: 'ta', label: 'தமிழ்', name: 'Tamil', locale: 'ta-IN' },
]
const CATALOGS = { ta: { text: TA, nouns: TA_NOUNS, stored: TA_STORED } }
const byId = id => INTERFACES.find(l => l.id === id) || INTERFACES[0]

const KEY = 'dogear.uiLang'
let current = (() => {
  try { const v = localStorage.getItem(KEY); if (v) return byId(v).id } catch { /* private mode */ }
  return typeof navigator !== 'undefined' && navigator.language?.startsWith('ta') ? 'ta' : 'en'
})()
const listeners = new Set()

// Text this build has no translation for, collected while developing so it can be checked in the browser.
const missing = import.meta.env?.DEV ? (window.__untranslated = new Set()) : null

function apply() {
  document.documentElement.lang = current
  setStrings(CATALOGS[current]?.text || null)
}
apply()

export function setInterfaceLang(id) {
  current = byId(id).id
  try { localStorage.setItem(KEY, current) } catch { /* private mode */ }
  apply()
  listeners.forEach(f => f(current))
}
export const interfaceLang = () => byId(current)

/** The interface language, and a setter. App calls it once so every screen redraws when it changes. */
export function useInterfaceLang() {
  const [id, setId] = useState(current)
  useEffect(() => { listeners.add(setId); setId(current); return () => listeners.delete(setId) }, [])
  return [byId(id), setInterfaceLang]
}

const fill = (s, vals) => {
  if (vals) for (const k in vals) s = s.split('{' + k + '}').join(vals[k])
  return s
}

/** The text in the interface language, with {name} filled in from vals. A note after | tells two uses of the same
    English apart where another language needs different words: t('Saved|phone header') is "Saved" in English. */
export function t(text, vals) {
  const cat = CATALOGS[current]
  let s = text.split('|')[0]
  if (cat) {
    if (text in cat.text) s = cat.text[text]
    else if (missing) missing.add(text)
  }
  return fill(s, vals)
}

/** Like t, for text with a React element in it: tx('{n} books in {name}', { n, name: <b>{c}</b> }). */
export function tx(text, vals) {
  const parts = t(text).split(/\{(\w+)\}/)
  return React.createElement(React.Fragment, null, ...parts.map((p, i) => (i % 2 ? (vals[p] ?? '') : p)))
}

/* Counts: "1 note", "3 notes", "3 குறிப்புகள்". Each noun is listed once with its English and Tamil forms. */
const EN_NOUNS = {
  book: ['book', 'books'], note: ['note', 'notes'], word: ['word', 'words'], character: ['character', 'characters'],
  tie: ['tie', 'ties'], 'tie type': ['tie type', 'tie types'], change: ['change', 'changes'],
}
export function plural(n, noun) {
  const forms = CATALOGS[current]?.nouns[noun] || EN_NOUNS[noun] || [noun, noun + 's']
  return n + ' ' + (n === 1 ? forms[0] : forms[1])
}

/* Names Dog-Ear gave things in the database, shown in the interface language until the reader renames them: the
   starting note labels (Clue, Theory, Question, Theme, and Quote and Fact from earlier versions) and the reading
   statuses. A name the reader typed is shown as typed. */
export function shown(name) {
  return CATALOGS[current]?.stored[name] ?? name
}

/** The locale for dates in the interface language: "4 Dec", "டிச. 4". */
export const dateLocale = () => byId(current).locale
