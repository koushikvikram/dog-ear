/* Tamil words and their meanings, in Tamil, from Tamil Wiktionary (ta.wiktionary.org), which lets any site ask.

   Its entries are written by hand and laid out in many ways, so the meaning is found by looking, not by a fixed
   format: the lines of a list (# or *) under the meaning marker ({{பொருள்}} or a ==பொருள்== heading), or, when an
   entry has no marker, under a part-of-speech heading. Translations, usage, word families and pictures are left
   out. An entry it cannot read gives no meaning, and the word can still be saved. Entries come back in the same
   shape as the English dictionary's: { word, phonetic, meanings: [{ pos, defs: [{ d, e }] }] }. */

const API = 'https://ta.wiktionary.org/w/api.php?origin=*&format=json&formatversion=2&'
// Bump when the reading below changes, so entries cached by an older reading can be told apart.
export const SOURCE = 'ta.wiktionary/1'

const TA = /\p{Script=Tamil}/u
export const isTamil = w => TA.test(w)

/** Up to `limit` Tamil Wiktionary headwords that start with `prefix`, likeliest first. */
export async function taPrefix(prefix, limit = 10) {
  const r = await fetch(API + 'action=opensearch&namespace=0&limit=' + limit + '&search=' + encodeURIComponent(prefix))
  if (!r.ok) throw new Error('wiktionary ' + r.status)
  const [, titles] = await r.json()
  return (titles || []).filter(t => isTamil(t) && t.startsWith(prefix))
}

/** Entries for up to 50 words at once: { word: entry | null }. A word with no page, or none we can read, is null. */
export async function taEntries(words) {
  if (!words.length) return {}
  const r = await fetch(API + 'action=query&prop=revisions&rvprop=content&rvslots=main&redirects=1&titles=' + encodeURIComponent(words.join('|')))
  if (!r.ok) throw new Error('wiktionary ' + r.status)
  const q = (await r.json()).query || {}
  // A redirect or a normalised title points a word at a page under another name.
  const alias = {}
  for (const x of [...(q.normalized || []), ...(q.redirects || [])]) alias[x.to] = [...(alias[x.to] || []), x.from]
  const out = Object.fromEntries(words.map(w => [w, null]))
  for (const p of q.pages || []) {
    if (p.missing || !p.revisions) continue
    const entry = readEntry(p.title, p.revisions[0].slots.main.content)
    if (!entry) continue
    const names = [p.title, ...(alias[p.title] || [])]
    for (const n of names) for (const a of [n, ...(alias[n] || [])]) if (a in out) out[a] = entry
  }
  return out
}

// Parts of speech, from the templates and headings entries use.
const POS = [
  [/பெயர்ச்சொல்|^பெ\.?$|பெயர்/, 'பெயர்ச்சொல்'],
  [/வினைச்சொல்|^வி\.?$|^வினை$|வினை/, 'வினைச்சொல்'],
  [/பெயரடை|^பெ\.அ\.?$/, 'பெயரடை'],
  [/வினையடை|^வி\.அ\.?$/, 'வினையடை'],
  [/இடைச்சொல்|^இ\.சொ\.?$/, 'இடைச்சொல்'],
  [/உரிச்சொல்/, 'உரிச்சொல்'],
]
const posOf = s => (POS.find(([re]) => re.test(s.trim())) || [])[1] || ''

// Markers that start the meaning, and sections that end it.
const MEANING = /^\{\{\s*பொருள்\s*\}\}$|^=+\s*\[*பொருள்\]*\s*=+$/
const STOP = /மொழிபெயர்ப்பு|விளக்கம்|பயன்பாடு|சொல்வளம்|சொல் வளப்பகுதி|இலக்கணம|இலக்கியம|ஆதாரங்கள்|ஒத்த சொற்கள்|தொடர்புடைய|உசாத்துணை|காண்க|சொற்பிறப்பு|பலுக்கல்|ஒலிப்பு/
// Where an entry has no meaning section, its explanation (விளக்கம்) is the next best thing.
const EXPLAIN = /^\{\{\s*விளக்கம்\s*\}\}$|^=+\s*\[*விளக்கம்\]*\s*=+$/
// Templates that name another language: a line with one is a translation.
const OTHER_LANG = /\{\{\s*(ஆங்கி|ஆங்|இந்தி|இந்|பிரா|எசு|இடா|மலை|கன்|தெலு|உரு|சிங்|அரபி|சிறு-மொழி|மொழி\|(?!ta))/

/** The meanings in one page's wikitext; null when none can be found. Exported for tests. */
export function readEntry(word, text) {
  return read(word, text, false) || read(word, text, true)
}

function read(word, text, explain) {
  // Put each marker template on its own line: some entries write {{பொருள்}}{{பெ}}* … on one.
  const lines = text
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<ref[\s\S]*?(<\/ref>|\/>)/g, '')
    .replace(/(\{\{\s*(?:பொருள்|மொழிபெயர்ப்பு|விளக்கம்|பயன்பாடு|இலக்கணமை|இலக்கியமை|சொல்வளம்)[^}]*\}\})/g, '\n$1\n')
    .split('\n').map(l => l.trim()).filter(Boolean)

  const meanings = []
  const add = (pos, d) => {
    let m = meanings.find(x => x.pos === pos)
    if (!m) meanings.push(m = { pos, defs: [] })
    if (!m.defs.some(x => x.d === d)) m.defs.push({ d, e: '' })
  }
  const starts = l => MEANING.test(l) || (explain && EXPLAIN.test(l))
  const marked = lines.some(starts)
  if (explain && !marked) return null
  let on = !marked, pos = '', inTable = 0, plain = false
  for (const l of lines) {
    if (l.startsWith('{|')) { inTable++; continue }
    if (l.startsWith('|}')) { inTable = Math.max(0, inTable - 1); continue }
    if (inTable) continue
    // Right after the marker some entries give the meaning as a plain line, not a list.
    if (starts(l)) { on = true; plain = marked; continue }
    const heading = l.match(/^=+\s*(.+?)\s*=+$/)
    if (heading) {
      const h = heading[1].replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1')
      if (STOP.test(h) && !(explain && /விளக்கம்/.test(h))) { on = false; continue }
      const p = posOf(h.replace(/\s*\d+$/, ''))
      if (p) { pos = p; if (!marked) on = true }
      continue
    }
    // A line that is only templates: a part of speech sets it, a section marker may end the meaning.
    if (/^(\{\{[^{}]*\}\}\s*)+$/.test(l)) {
      const names = [...l.matchAll(/\{\{\s*([^|}]+)/g)].map(x => x[1].trim().replace(/-பகுப்பு$/, ''))
      if (names.some(n => STOP.test(n) && !(explain && /விளக்கம்/.test(n)))) { on = false; continue }
      const p = names.map(n => posOf(n.replace(/-பகுப்பு$/, ''))).find(Boolean)
      if (p) pos = p
      continue
    }
    // '''{{PAGENAME}}''' , {{பெயர்ச்சொல்}}. — the headword with its part of speech.
    if (/^'*\{\{PAGENAME\}\}'*\s*[,.]?\s*(\{\{[^}]*\}\}\s*[,.]?\s*)*$/.test(l) || l.replace(/'/g, '') === word) {
      const p = [...l.matchAll(/\{\{\s*([^|}]+)/g)].map(x => posOf(x[1])).find(Boolean)
      if (p) pos = p
      continue
    }
    const listed = /^[#*:]/.test(l)
    if (!on || OTHER_LANG.test(l) || !(listed || (plain && !/^(\{\{|\[\[[^\]]*:|\||__)/.test(l)))) continue
    if (/^[#*:]+\s*(\[\[(படிமம்|File|Image|படிமப்|கோப்பு):|\{\{படம்)/i.test(l)) continue
    if (listed) plain = false
    const d = clean(l, word)
    if (!d) continue
    // (பெ) or (வி) before a meaning names its part of speech.
    const abbr = d.match(/^\((பெ|வி|பெ\.அ|வி\.அ)\.?\)\s*[-–]?\s*/)
    const rest = abbr ? d.slice(abbr[0].length) : d
    if (rest && rest !== word) add(abbr ? posOf(abbr[1]) : pos, rest)
    else if (abbr) pos = posOf(abbr[1])
  }
  const kept = meanings.map(m => ({ ...m, defs: m.defs.slice(0, 3) })).filter(m => m.defs.length).slice(0, 4)
  return kept.length ? { word, phonetic: '', meanings: kept, source: SOURCE } : null
}

// A definition line as plain text.
function clean(l, word) {
  let s = l.replace(/^[#*:]+\s*/, '')
  for (let i = 0; i < 3; i++) s = s.replace(/\{\{\s*PAGENAME\s*\}\}/g, word).replace(/\{\{[^{}]*\}\}/g, '')
  s = s
    .replace(/\[\[(?:[^|\]]*\|)?([^\]]*)\]\]/g, '$1')     // [[page|text]] and [[page]]
    .replace(/\[https?:\S+\s([^\]]*)\]/g, '$1')            // [url text]
    .replace(/'{2,}/g, '')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/g, ' ')
    .replace(/^\s*=\s*/, '')                               // '''word''' = meaning
    .replace(new RegExp('^' + word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '\\s*[=:–-]\\s*'), '')
    .replace(/\s+/g, ' ')
    .replace(/^[\s,;.:-]+/, '')
    .trim()
  s = s.replace(/\s*\(\s*\)|\s*\[\s*\]/g, '').trim()              // brackets a template was in
  if (!TA.test(s.replace(/\([^)]*\)/g, ''))) return ''           // no Tamil outside brackets: a translation
  if (s.length > 220) s = s.slice(0, 217).replace(/\s+\S*$/, '') + '…'
  return s
}
