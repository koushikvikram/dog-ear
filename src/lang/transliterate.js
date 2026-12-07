/* English letters to another script, through Google Input Tools (the engine behind Google's transliteration
   keyboards). It is not an official API: if it stops answering, typing falls back to leaving the letters as typed.
   Only the word being typed is sent: a run of English letters, never the rest of the note. */
const cache = new Map()

/** Up to five ways to write `word` in the language, likeliest first; [] when there are none. Throws offline. */
export async function suggest(word, lang, signal) {
  const key = lang.transliterate + ':' + word.toLowerCase()
  if (cache.has(key)) return cache.get(key)
  const url = 'https://inputtools.google.com/request?itc=' + lang.transliterate + '&num=5&cp=0&cs=1&ie=utf-8&oe=utf-8&app=dogear&text=' + encodeURIComponent(word.toLowerCase())
  const res = await fetch(url, { signal })
  if (!res.ok) throw new Error('transliteration ' + res.status)
  const j = await res.json()
  const list = j[0] === 'SUCCESS' && j[1]?.[0]?.[1] ? j[1][0][1].filter(Boolean) : []
  cache.set(key, list)
  return list
}
export const cached = (word, lang) => cache.get(lang.transliterate + ':' + word.toLowerCase())
