import { useEffect, useState } from 'react'

/* The languages a note can be written in. Each is one entry: what the switch shows, the language dictation
   listens for, and, where typing in English letters works, the code of Google's transliteration for it.
   Fonts come from the design system's font stacks (Noto Sans / Serif Tamil sit behind Manrope and Source Serif 4),
   so a new language also needs its Noto faces added there. English dictates in the browser's own English. */
export const LANGUAGES = [
  { id: 'en', label: 'English', speech: null },
  { id: 'ta', label: 'தமிழ்', name: 'Tamil', speech: 'ta-IN', transliterate: 'ta-t-i0-und', example: 'vanakkam' },
]
const byId = id => LANGUAGES.find(l => l.id === id) || LANGUAGES[0]
export const speechLang = lang => lang.speech || (navigator.language?.startsWith('en') ? navigator.language : 'en-US')

/* The language everything is written in, remembered on this device and shared by every text field: the switch in
   the top bar (LanguageMenu) changes it for all of them at once. Choosing the interface language (i18n) sets it too. */
const KEY = 'dogear.writeLang'
let current = (() => { try { return byId(localStorage.getItem(KEY)).id } catch { return 'en' } })()
const listeners = new Set()
export function setWritingLang(id) {
  current = byId(id).id
  try { localStorage.setItem(KEY, current) } catch { /* private mode */ }
  listeners.forEach(f => f(current))
}
export function useWritingLang() {
  const [id, setId] = useState(current)
  useEffect(() => { listeners.add(setId); setId(current); return () => listeners.delete(setId) }, [])
  return [byId(id), setWritingLang]
}
export const currentLang = () => byId(current)
export const nextLang = lang => LANGUAGES[(LANGUAGES.indexOf(lang) + 1) % LANGUAGES.length].id
