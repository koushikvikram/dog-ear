// Lists interface text that has no Tamil yet: every t('…') and tx('…') in src/, the design system's own t("…"), and
// the few keys the code builds at run time. Exits 1 if any is missing, so it can run before a release.
//   npm run i18n:check
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'

const root = new URL('../src/', import.meta.url).pathname
const files = []
const walk = dir => readdirSync(dir).forEach(f => {
  const p = join(dir, f)
  if (statSync(p).isDirectory()) { if (f !== 'i18n') walk(p) } else if (/\.(js|jsx)$/.test(f)) files.push(p)
})
walk(root)

const keys = new Set()
for (const f of files) {
  const s = readFileSync(f, 'utf8')
  if (f.endsWith('design-system/bundle.js')) {
    for (const m of s.matchAll(/\bt\("((?:\\.|[^"\\])*)"/g)) keys.add(JSON.parse('"' + m[1].replace(/\\x([0-9a-f]{2})/gi, '\\u00$1') + '"'))
  } else {
    // offline.js has an IndexedDB helper called tx; its arguments are not text.
    if (f.endsWith('offline.js')) continue
    for (const m of s.matchAll(/\btx?\(\s*'((?:\\.|[^'\\])*)'/g)) if (m[1] !== 'in ') keys.add(m[1].replace(/\\'/g, "'"))
  }
}
// Built at run time: language names and "in <language>" (lang/LangInput.jsx), invite statuses (pages/Admin.jsx),
// the dictionaries' parts of speech and the no-definition line (components/Lexicon.jsx).
;['English', 'Tamil', 'in English', 'in Tamil', 'Pending', 'Approved', 'Declined', 'No definition found. You can still add it.',
  'noun', 'verb', 'adjective', 'adverb', 'pronoun', 'preposition', 'conjunction', 'interjection', 'determiner', 'exclamation', 'numeral', 'particle',
].forEach(k => keys.add(k))

// ta.js imports nothing, so it can be read as data.
const src = readFileSync(join(root, 'i18n/ta.js'), 'utf8')
const ta = (await import('data:text/javascript;base64,' + Buffer.from(src).toString('base64'))).default
const missing = [...keys].filter(k => !(k in ta))
const unused = Object.keys(ta).filter(k => !keys.has(k))
if (unused.length) console.log('No longer used (safe to remove from ta.js):\n  ' + unused.join('\n  '))
if (missing.length) {
  console.log('No Tamil yet (add to src/i18n/ta.js):\n  ' + missing.join('\n  '))
  process.exit(1)
}
console.log(`All ${keys.size} texts have Tamil.`)
