/* Repairs Tamil copied out of a PDF that Microsoft Word made with the Latha font.

   Such a PDF draws the right letters, but the text behind them (what copy and paste gets) is wrong in a
   fixed way, from a bug in the table Word writes to say which letter each shape is:
     - the shapes for the vowel signs ெ and ே both read as வ, and the sign ை reads as ப;
     - the plain letters ப and ல both read as ை, and plain வ reads as ெ;
     - those three vowel signs, drawn before their letter, come before it in the text too (Unicode puts them after).
   ப், ல், வ் and the ு / ூ forms (பு, லு, வு…) have shapes of their own and come through right.

   So most of it can be undone exactly. Two things cannot: a pasted ை was ப or ல, and a pasted வ was ெ or ே
   (ொ or ோ with ா after the letter). Those are chosen by the rules of Tamil spelling and a list of common
   words and endings (tamilWords.js); the rare word they get wrong still needs fixing by hand.

   Real Tamil never has a vowel sign at the start of a word or straight after another sign, and this text has
   them all over, so detection is exact enough to run on every paste. */
import { scoreWord } from './tamilWords.js'

const VIRAMA = '்', AA = 'ா', AU_MARK = 'ௗ', AU = 'ௌ'
const E = 'ெ', EE = 'ே', AI = 'ை', O = 'ொ', OO = 'ோ'
const PA = 'ப', LA = 'ல', VA = 'வ'
const isCons = c => c >= 'க' && c <= 'ஹ'
const isTamil = c => c >= '஀' && c <= '௿'
// What may follow a letter: a sign, the virama, or nothing. A "sign" in the broken text is never followed by one.
const isSign = c => (c >= 'ா' && c <= '்') || c === AU_MARK

/** True when the text looks like Tamil copied from one of these PDFs. */
export function looksBroken(text) {
  if (!text || !/[஀-௿]/.test(text)) return false
  // A sign at the start of a word, or two signs in a row: neither occurs in real Tamil.
  const bad = text.match(/(^|[^஀-௿])[ெை]|[ெை][ா-்]/g)
  return !!bad && bad.length >= 1
}

// Step 1: read the broken text back into what was drawn, keeping the two doubts open.
// A token is { c } for a known run of text, or { pre } for a sign drawn before its letter,
// or { cons } for a plain letter that is ப or ல ('PL').
function tokens(text) {
  const out = []
  for (let i = 0; i < text.length; i++) {
    const c = text[i], next = text[i + 1]
    const ownShape = next === VIRAMA || next === 'ு' || next === 'ூ'
    if (c === VA && !ownShape) out.push({ pre: 'E' })          // ெ or ே
    else if (c === PA && !ownShape) out.push({ pre: AI })
    else if (c === AI) out.push({ cons: 'PL' })                  // ப or ல
    else if (c === E) out.push({ c: VA })
    else out.push({ c })
  }
  return out
}

// Step 2: put each sign after its letter. A letter may be a conjunct drawn as one shape (க்ஷ, ஸ்ரீ).
// Returns a list of slots: strings, or { pick: [..] } where a choice is still open.
function reorder(toks) {
  const out = []
  for (let i = 0; i < toks.length; i++) {
    const t = toks[i]
    if (!t.pre) { out.push(t.cons ? { pick: [PA, LA] } : t.c); continue }
    // The letter: one consonant, or a conjunct (C ் C …) that the PDF wrote as a single shape.
    let j = i + 1, letter = []
    const take = () => { const u = toks[j++]; letter.push(u.cons ? { pick: [PA, LA] } : u.c) }
    if (j < toks.length && (toks[j].cons || isCons(toks[j].c))) {
      take()
      while (j + 1 < toks.length && toks[j].c === VIRAMA && (toks[j + 1].cons || isCons(toks[j + 1].c))) { take(); take() }
    }
    if (!letter.length) { out.push(t.pre === 'E' ? VA : PA); continue }  // not a sign after all: keep what was there
    let sign
    if (t.pre === AI) sign = AI
    else if (toks[j] && toks[j].c === AA) { sign = { pick: [O, OO] }; j++ }
    else if (toks[j] && (toks[j].c === AU_MARK || toks[j].c === AU)) { sign = AU; j++ }
    else sign = { pick: [E, EE] }
    out.push(...letter, sign)
    i = j - 1
  }
  return out
}

// Step 3: within a word, ப்ப and ல்ல settle a plain letter after ப் or ல்; the rest is scored.
function settle(slots) {
  for (let i = 0; i < slots.length; i++) {
    const s = slots[i]
    if (!s.pick || s.pick[0] !== PA) continue
    const prev = slots[i - 1], before = slots[i - 2]
    if (prev === VIRAMA && (before === PA || before === LA)) slots[i] = before
  }
  return slots
}

function resolveWord(slots) {
  const open = slots.map((s, i) => (s.pick ? i : -1)).filter(i => i >= 0)
  if (!open.length) return { word: slots.join(''), unsure: false }
  // Words rarely have more than a few open slots; past 8 (256 ways) the rest take their first choice.
  const free = open.slice(0, 8)
  let best = null, bestScore = -Infinity, second = -Infinity
  for (let m = 0; m < 1 << free.length; m++) {
    const w = slots.map((s, i) => {
      if (!s.pick) return s
      const k = free.indexOf(i)
      return s.pick[k >= 0 ? (m >> k) & 1 : 0]
    }).join('')
    const sc = scoreWord(w)
    if (sc > bestScore) { second = bestScore; bestScore = sc; best = w } else if (sc > second) second = sc
  }
  return { word: best, unsure: bestScore - second < 1 }
}

/** Repairs the text. Returns { text, unsure } where unsure counts words chosen on a close call. */
export function repairBroken(text) {
  const slots = settle(reorder(tokens(text)))
  let out = '', word = [], unsure = 0
  const flush = () => {
    if (!word.length) return
    const r = resolveWord(word)
    out += r.word; if (r.unsure) unsure++
    word = []
  }
  for (const s of slots) {
    if (s.pick || isTamil(s[0])) word.push(s)
    else { flush(); out += s }
  }
  flush()
  // The PDF's spacing sometimes puts a space between a letter and its sign (வ ீரம்); a sign never starts a word.
  out = out.replace(/([\u0B95-\u0BB9]) ([\u0BBE-\u0BCD\u0BD7])/g, '$1$2')
  return { text: out.normalize('NFC'), unsure }
}
