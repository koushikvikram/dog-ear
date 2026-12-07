/* Scores a Tamil word so the PDF repair (tamilPdf.js) can choose between the readings it cannot tell apart:
   ப or ல, ெ or ே, ொ or ோ. Higher is likelier. Only the parts that differ between readings matter.

   Two sources of evidence:
     - spelling rules: which letters may follow which (after ம், ன், ட்… comes ப, not ல), and how words end
       (a final ே or ோ, the endings -ோம், -ேன், -லாம்);
     - common words and stems, written with the right letters. '^' anchors an entry to the start of a word,
       '$' to its end; an entry with neither may sit anywhere. An entry ending in ் also matches without it (see
   stem below); '!' after one keeps it exact, for a stem that would otherwise swallow other words (பேர் / பெரிய).
   Add to this list when a word comes out wrong. */

const WORDS = `
^பா ^பார் ^பார்வை ^பாட ^பாடு ^பாத ^பால ^பாவ ^பிர ^பிற ^பின் ^பிடி ^பிரி ^பிரச்ச ^பிரம ^பிரமி ^புத ^புரி
^பெரு ^பெரிய ^பெண் ^பெய ^பெற ^பெற் ^பெறு ^பெயர் ^பேச ^பேர்! ^பொழுது ^பொருள் ^பொது ^பொறு ^பொறுப் ^பொய் ^பொன்
^போது ^போல் ^போல ^போன்ற ^போக ^போகு ^போய் ^போன ^போட ^போடு ^போவ ^போர் ^பல ^பலர் ^படை ^படி ^படு ^பத்திரி ^பந்த
^பக்க ^பதி ^பதில் ^பழ ^பழக் ^பழு ^பற்ற ^பற்றி ^பணி ^பணம் ^பயன் ^பயம் ^பரவ ^பரப் ^பக்தி ^பங்கு ^பசி ^பஞ்ச ^பட்ட
^பண்ப ^பாலங் ^பாவனை ^புன் ^பூ ^பை ^பிள்ளை ^புதிய ^புதி ^புது ^பதிப் ^பரம ^பகுதி ^பதை ^பாதி ^பாதை ^பார்த்
^லட்ச ^லண்டன் ^லாப ^லோக ^லீலை
கலை மலை அலை நிலை தலை இலை விலை கலந்து உலக உலவ இலக்க காலம் காலை கால நாலு சில சிலர் மூல கோல கேலி புலி எலி ஒலி
வலி கலவை உலர் அலுவல் ஆவல் விலகி விலக ஆலோச மேலும் மேலே மேல் போல போலி வேலை சாலை கீழ் தாலி வெளி ஒளி களி தொலை
அனுபவ கோப உபயோக ரூபா அபாய தபால் சபை அபி உபதேச தீப ரூப சுபாவ கபட லாப சாப பாப
பலவ பலம் பலன் பலத்த பலவீன
லாம்$ லாமா$ லான லாக லோ$ லே$ லும்$ லில் லின் லிருந்து லை$
^செய் ^செல் ^சென் ^செல்வ ^தெரி ^தெய்வ ^தெளி ^தெறி ^தெரு ^தெற் ^தெலுங் ^மெய் ^மெல்ல ^மெது ^மெல் ^வெளி ^வெறும் ^வெற்றி
^வெட்ட ^வெடி ^வெள்ள ^வெப்ப ^வெண் ^வெவ்வேறு ^வெகு ^கெடு ^நெஞ்ச ^நெருங் ^நெடு ^நெய் ^நெல் ^ஜெர் ^செக் ^ஹென்றி ^தென்
^வேண்டு ^வேண்டி ^வேறு ^வேக ^வேலை ^வேளை ^வேதனை ^வேடிக்கை ^வேர் ^நேர ^நேற்று ^நேர்ம ^மேல் ^மேலே ^மேலும் ^மேதை ^மேடை
^தேவை ^தேவ ^தேடு ^தேர் ^தேச ^கேள் ^கேட் ^கேட்க ^சேர் ^சேர்ந் ^சேர்த் ^பேச ^ரேகை ^சேவை ^தேய் ^ஜேம்ஸ் ^ஏ
^கொண் ^கொள் ^கொடு ^கொடுக் ^கொஞ்ச ^சொல் ^சொல்ல ^சொல்லி ^தொட ^தொடங் ^தொடர் ^தொடு ^தொழில் ^மொழி ^மொத்த ^நொடி
^கொல் ^கொலை ^தொகு ^தொண்ட ^சொந்த ^சொத்து ^பொங் ^கொட்ட
^நோக்க ^நோக்கு ^நோய் ^தோன்று ^தோன்ற ^தோல் ^தோழ ^கோப ^கோடி ^கோவில் ^கோயில் ^சோக ^சோர் ^சோம்ப ^மோச ^ரோஜா ^யோசி
^யோக ^மோப ^ஜோ ^ஷோ ^போ
வேண்டும் வேண்டிய வேறுபா தெரிய செய்ய மெய்ம பொருள் கொண்டு கொள்ள சொல்லி போன்ற போகிற போகும் போது$ போல்$
டே$ தே$ கே$ வே$ யே$ லே$ ளே$ னே$ ரே$ சே$ மே$ ணே$ றே$ ழே$ வோ$ தோ$ கோ$ யோ$ லோ$ ளோ$ னோ$ ரோ$ சோ$ மோ$ டோ$ றோ$
ோம்$ ேன்$ ோடு$ ோர்$ ோடும்$ ேனே$ ோமே$ ேனா$ ோமா$ கிறோம் கிறேன் வோம் வேன் போம் பேன் றோம் றேன் தோம் தேன்
^எல்லோ ^மேலெழு மேலெழு ^மெல்வில் ^தோட்ட ^யோசனை ^தோரணை ^பேசா ^தொல்லை ^ஹோட்டல் ^தோசை ^சோலை ^பரபர
பேர்! பேர்$ பேருக்கு படு படி படை பவ நுபவ னுபவ பெற்ற பெறு போத போதெ போய் போவ போடு போட பொதுவா கேட்க கேட்டா கேட்டு
கேள்வி கேறி கேறு ேறிய நேர் ரோத சிநேக ஞாபக ெல்லா ோட்ட ோசை ோதான் யோச அபார ஆபத்து அபவாத உபசார சந்தேக தேக வென்று
லயிப் லேயே ளேயே னேயே டேயே ேயே$ ேயும்$ ஃப மேற் லோரும் ோரும்$
`.trim().split(/\s+/)

const PREFIX = [], SUFFIX = [], ANY = []
// A stem written with a final ் (பொருள்) also stands for its inflected forms (பொருளின், பொருளை), which drop it.
const stem = w => (w.endsWith('!') ? w.slice(0, -1) : w.length > 2 && w.endsWith('\u0BCD') ? w.slice(0, -1) : w)
for (const w of WORDS) {
  if (w.startsWith('^')) PREFIX.push(stem(w.slice(1)))
  else if (w.endsWith('$')) SUFFIX.push(w.slice(0, -1))
  else ANY.push(stem(w))
}

const PA = 'ப', LA = 'ல', VIRAMA = '்'
const AFTER_STOP_PA = new Set('மறடனணரயழகசதஞ')   // a consonant with ் before plain ப: ம்ப, ற்ப, ன்ப…
const isCons = c => c >= 'க' && c <= 'ஹ'

export function scoreWord(w) {
  let s = 0
  for (const p of PREFIX) if (w.startsWith(p)) s += p.length
  for (const p of SUFFIX) if (w.endsWith(p)) s += p.length
  for (const p of ANY) if (w.includes(p)) s += p.length * 0.8
  for (let i = 0; i < w.length; i++) {
    const c = w[i]
    if (c !== PA && c !== LA) continue
    if (w[i + 1] === VIRAMA) continue                  // ப் and ல் came through the PDF as they were
    const prev = w[i - 1], before = w[i - 2]
    if (i === 0) s += c === PA ? 1 : -1                // few Tamil words start with ல
    else if (prev === VIRAMA && AFTER_STOP_PA.has(before)) s += c === PA ? 2 : -2
    else if (c === LA) s += 0.5                        // between vowels, ல is far more common
  }
  // A word rarely ends in ெ or ொ; ே and ோ end many (emphasis, place, doubt).
  const last = w[w.length - 1]
  if (last === 'ெ' || last === 'ொ') s -= 2
  return s
}
