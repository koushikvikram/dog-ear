# Richard Ishida: Tamil text done right

| | |
|---|---|
| **Perspective** | Richard Ishida's Tamil orthography notes and the W3C's Tamil Script Resources |
| **Focus** | Finding words, keeping selections on whole letters, looking up word roots, the scrambled-Tamil repair, line breaking |
| **Written** | 2026-12-08 |
| **Prototype** | [Reader canvas](https://claude.ai/artifact/2RG9tiG6RHaUvdKsv1nLDJ) (the Tamil line on p. 143) |

Written in the style of his published work; the words are mine. Citations point to [I1] and [I2]. **(my reasoning)** marks my inference.

## Summary

- Find words with `Intl.Segmenter`, and snap selections to whole letters, so a highlight never splits a letter from its vowel sign.
- Look up the root of long Tamil words by stripping common suffixes.
- The Latha-font repair fixes visual order versus Unicode order; run it when text is extracted. Avoid `line-break: anywhere` in Tamil.

---

## The principle

From his Tamil orthography notes and the W3C's Tamil Script Resources [I1, I2]:
- **Pre-base vowel signs** (ெ, ே, ை) are drawn to the **left** of the consonant, but stored after it.
- **Two-part vowel signs** (ொ, ோ, ௌ) are drawn on both sides of the consonant.
- **The pulli** (்) is a visible mark that removes the vowel.
- **Grapheme clusters** (a consonant plus its marks) are usually enough to split words. Conjuncts such as க்ஷ span several clusters and mustn't be split.
- **Words** are separated by spaces, and are often long because they join many parts.
- **Browser gaps:**
  - Some browsers move the cursor oddly through conjuncts.
  - Backspace removes one code point at a time.
  - Blink and WebKit can break a conjunct across lines.
  - Tamil has no standard hyphenation [I1].

## 1. Find words with `Intl.Segmenter`, not a regex

The prototype finds the word under the cursor with a letters-and-marks regex. Use `new Intl.Segmenter('ta', { granularity: 'word' })` for words, and `granularity: 'grapheme'` to snap selection edges. It's built into modern browsers and follows Unicode's rules.

## 2. Never let a highlight cut a letter in half

- **The problem:** a highlight that ends between a consonant and its vowel sign can leave the sign looking detached, because it's drawn on the left.
- **The fix:** snap selection edges to whole clusters, and to whole syllables around conjuncts [I1].

## 3. Look up the root of long Tamil words (my application)

- **The problem:** கடற்கரையில் ("on the beach") needs to be looked up as கடற்கரை ("beach").
- **What the prototype does:** uses a fixed table.
- **The real version:**
  1. Look up the whole word on Wiktionary.
  2. If that fails, strip common suffixes one at a time (இல், ஐ, உம், கள், ஆல்…) until a lookup matches.
  3. Show "On the page as கடற்கரையில்", as the prototype already does.

## 4. Why the scrambled-Tamil repair works

- **The cause:** PDFs made in Word with the Latha font store pre-base vowel signs in the order they're **drawn**, before the consonant. Unicode stores them **after** it [I1].
- **The repair:** `tamilPdf.js` undoes that.
- **When to run it:** at extraction time, so selections, lookups and notes all get correct Tamil.

## 5. Line breaking in Dog-Ear's own panels (my reasoning)

- **Avoid `line-break: anywhere` on Tamil text:** Blink and WebKit can split conjuncts with it [I1].
- **Break inside a word only as a last resort,** with `overflow-wrap: break-word`. Tamil has no standard hyphenation.

## Changes to the prototype

| Change | Where |
|---|---|
| `Intl.Segmenter` for words and grapheme snapping | Reader word lookup |
| Selections snap to whole letters and syllables | Reader |
| Suffix-stripping lookup of the root | Lexicon lookup from the reader |
| Tamil repair at extraction time | PDF text extraction |
| No `line-break: anywhere` on Tamil | Notes margin, cards |

## Sources

- **[I1]** Richard Ishida, ["Tamil orthography notes"](https://r12a.github.io/scripts/taml/ta), updated 28 April 2026.
- **[I2]** Richard Ishida (editor), ["Tamil Script Resources"](https://www.w3.org/TR/taml-lreq/), W3C Group Note Draft, 20 March 2026. See also [Character encodings: essential concepts](https://www.w3.org/International/articles/definitions-characters/) (W3C).
