# John Carmack: good to use

| | |
|---|---|
| **Perspective** | John Carmack's publicly documented engineering approach |
| **Focus** | The core function, measurement, memory, pure functions, things that never change |
| **Written** | 2026-12-08 |
| **Requirements** | [00-requirements.md](../00-requirements.md) |

This is written in the style of his published views; the words are mine, not his. Numbered citations point to his own writing. **(my reasoning)** marks my inference.

## Summary

- Find the core function: a point on the screen in, a word and its book page out. Storage is plumbing.
- Measure on the slowest phone you have, from outside the software. Work out the memory: one drawn phone page is about 8 MB.
- Make text extraction a pure function, name files by their content, and keep the code to one path.

---

## Step 1: Find out what the problem actually is (my reasoning)

A reader reads a page, points at a word, a name or a sentence, and it goes into Dog-Ear with a page number. So the core is a function: **given a point on the screen, return the word and its book page.** Showing the page is the means to that, and storing the file is a supporting detail.

## Step 2: Do the hardest part first, end to end (my reasoning)

**What nobody knows yet:**
- whether finding the word under a finger is fast enough on a phone
- whether Tamil comes out readable from PDFs set in the Latha font
- how much memory drawing pages uses on an iPhone
- whether the page numbers line up

**So the first build has no storage at all:** a file picker, pdf.js, page drawing, and a right-click that calls the existing Add to Lexicon.

```js
const file = await pick()                                  // <input type="file">
const pdf = await pdfjs.getDocument({ data: await file.arrayBuffer(), isEvalSupported: false }).promise
```

## Step 3: Measure the real thing, from outside if you can

**Principle:** his latency essay is built on measurement.
- **Measure from outside:** the software can't measure the whole delay itself, because the sensors and the display add delay it can't see. He filmed the screen and the physical motion together at 240 frames per second, then counted frames [3].
- **Delay thresholds:** about 50 ms feels responsive but slightly laggy. Under about 20 ms is generally unnoticeable [3].
- **Worst case:** his inlining email says that at 60 frames a second the worst case matters more than the average [2].

**In Dog-Ear:**
- **Timers:** put timers around loading, fetching a page, drawing it and extracting its text, and show them on screen during development.
- **Film it:** record the phone in slow motion while tapping a word, and count frames from tap to card.
- **Targets:** the card appears within about 50 ms, and page turns feel instant.
- **Test on your own books:** an English novel, a Tamil PDF made in Word with the Latha font, a scanned book, and a 600-page doorstop.
- **Test on the slowest device you can find.**

```js
const t0 = performance.now()
const pdf = await load(bytes);            const t1 = performance.now()
const page = await pdf.getPage(n);        const t2 = performance.now()
await page.render({ canvasContext, viewport }).promise; const t3 = performance.now()
const text = await page.getTextContent(); const t4 = performance.now()
```

## Step 4: Work out the memory, the real limit on phones

**Principle:**
- **The frame:** at 60 frames a second, each frame lasts about 16 ms, and syncing to the display means you can never do better [3].
- **Preparing ahead:** work prepared in advance speeds things up overall but adds delay. Do the slow preparation before the time-critical point [3].

**In Dog-Ear (my arithmetic):**

| Screen | Size of one drawn page | Memory |
|---|---|---|
| Phone, 390 pt at 3× density, 6×9 page | 1,170 × 1,755 px | **about 8.2 MB** |
| Desktop, 800 px wide at 2× density | 1,600 × 2,400 px | **about 15 MB** |

- **What that rules out:** all 388 pages would need about 3 GB. iOS Safari also caps total canvas memory, and above the cap pages draw blank.
- **Keep a fixed window of four pages:** one behind, the current page and two ahead. That's about 33 MB on a phone.
- **Draw ahead:** draw the next pages before the reader turns to them.
- **Keep it small on phones:** in his 2014 note, he says his advice to do the same work every frame suits phones less well, because they're limited by battery and heat [2].

```js
const drawn = new Map()   // pageNo -> canvas
function evict(cur) {
  for (const [n, c] of drawn) if (n < cur - 1 || n > cur + 2) { c.width = c.height = 0; drawn.delete(n) }
}
```

## Step 5: Make text extraction a pure function

**Principle:** from his functional-programming article [1]:
- **The cause of many bugs:** programmers not knowing every state their code can be in.
- **Functional style:** makes the state explicit.
- **Pure functions:** easy to test.
- **Purity is a scale:** moving part of the way towards it still helps.
- **His habit:** split the fiddly code into pure functions, and test those.

**In Dog-Ear:**
- **One pure function:** PDF bytes go in; the words and their boxes for each page come out. The Latha repair (`tamilPdf.js`) runs inside it.
- **Compute it once,** when the PDF is added **(my extension: the article doesn't cover caching, but purity is what makes caching safe)**.
- **Size:** about 116,000 words. At 16 bytes per box that's about 1.9 MB, plus about 700 KB of text.
- **Finding the word under a finger:** look up the line, then the word in it.
- **Start with pdf.js's own text layer.** Replace it only if the timers show it's costing too much **(my reasoning)**.

```js
pages[i] = { words: ['The','tide',...], boxes: Float32Array([x,y,w,h, ...]) }
```

## Step 6: Guess the page offset with a small pure function

1. **Ask the PDF first:** use `pdf.getPageLabels()` if the PDF has page labels.
2. **Otherwise, vote:** each standalone number in a page's header or footer votes for an offset. The most common one wins **(my reasoning)**.

```js
function guessOffset(pages) {                    // pages[i].edgeText: header + footer lines
  const votes = new Map()
  pages.forEach((p, i) => {
    for (const m of p.edgeText.matchAll(/\b(\d{1,4})\b/g)) {
      const off = (i + 1) - Number(m[1])
      votes.set(off, (votes.get(off) || 0) + 1)
    }
  })
  const [best, n] = [...votes].sort((a, b) => b[1] - a[1])[0] || [0, 0]
  return n >= pages.length * 0.3 ? best : null   // no clear winner: ask the reader
}
```

It's pure, so every book in the test set becomes a test case [1].

## Step 7: Storage that never changes

**Principle:**
- **The real enemy:** in his 2014 note, unexpected dependence on state, and unexpected changes to it [2].
- **Shared data:** changing it gives up the thread-safety a pure function guarantees [1].

**In Dog-Ear (my application):**
- **Name each file by its content:** store it at `{user_id}/{sha256}.pdf`. A given name always holds the same bytes, so a cached copy is valid forever and retries are always safe.
- **Fingerprints stay inside each reader's folder:** shared across readers, they'd reveal who else owns a book.
- **The only data that changes:** the last page read and the page offset, where the latest write wins.

```sql
create policy "own folder" on storage.objects for all to authenticated
using      (bucket_id = 'book-pdfs' and (storage.foldername(name))[1] = (select auth.uid())::text)
with check (bucket_id = 'book-pdfs' and (storage.foldername(name))[1] = (select auth.uid())::text);
```

## Step 8: Fewer moving parts, and one path through the code

**Principle:** from his inlining email [2]:
- **Inline functions with one caller:** a function used in only one place belongs in that place.
- **Keep branching to a minimum.**
- **Route work through one place.**
- **Run the same steps every time** rather than skipping some, because skipped steps miss updates.
- **Where bugs come from:** most come from the state the program is in.

**In Dog-Ear:**
- **One way to open a PDF:** `openPdf(book)` checks the device copy, downloads if it's missing, checks the fingerprint and returns the bytes. It's the only route.
- **One way to add a PDF:** fingerprint, extract, guess the offset, upload, save the row. Every time, in that order.

| Item | Verdict (my reasoning) |
|---|---|
| A server to process PDFs | No. The device extracts the text once. |
| OCR | Only if the test books show scans are common |
| A quota per reader | Not for 15 trusted readers |
| A copy of the extracted text in the cloud | No. It can be rebuilt from the PDF in seconds. |

## Step 9: Let tools find bugs

**Principle:**
- **Static analysis:** in 2011 he called aggressively pursuing static code analysis the most important thing he'd done as a programmer in recent years [4].
- **Tests:** he admits he's not diligent about writing tests, and tests the pure parts instead [1].

**In Dog-Ear:**
- **Type checking and ESLint:** the repo has no ESLint config today. Turn on `// @ts-check` or `tsc --checkJs`, and set up basic ESLint for the new PDF modules.
- **Golden tests:** run the pure functions over the test books in Node, and commit the results. Run it as `npm run pdf:check`, next to `i18n:check`.

## Step 10: Ship in order of risk (my reasoning)

1. **Day 1:** open a local file, draw it, look up a word. Timers on, on the cheapest phone, and film one tap.
2. **Day 2:** the fixed page window and drawing ahead.
3. **Day 3:** pure extraction, the Latha repair, the offset vote, the test run, and static checks.
4. **Then:** the bucket, the access rule, the table, the device copy and the migration. Admins only.
5. **Then:** decide on OCR, quotas or a paid plan from real use.

## Takeaways

| Idea | Source |
|---|---|
| Measure from outside; human delay thresholds; the 16 ms frame | [3] |
| Worst case over average; the same timing every run | [2] |
| Bugs come from state; pure functions are easy to test | [1], [2] |
| Unexpected changes to state are the enemy | [2] |
| Minimal branching; one path through the code | [2] |
| Static analysis | [4] |
| Core function, hardest part first, files named by content | My reasoning |

## Sources

1. John Carmack, ["In-depth: Functional programming in C++"](https://www.gamedeveloper.com/programming/in-depth-functional-programming-in-c-), Game Developer, 30 April 2012, first published on #AltDevBlogADay. Also on [isocpp.org](https://isocpp.org/blog/2014/11/functional-carmack).
2. John Carmack, ["John Carmack on Inlined Code"](http://number-none.com/blow/john_carmack_on_inlined_code.html), an email from 13 March 2007 with a preface added 26 September 2014.
3. John Carmack, ["Latency Mitigation Strategies"](https://danluu.com/latency-mitigation/), February 2013, archived by Dan Luu. Coverage: [Road to VR](https://roadtovr.com/john-carmack-talks-virtual-reality-latency-mitigation-strategies/).
4. John Carmack, ["In-Depth: Static Code Analysis"](https://www.gamedeveloper.com/programming/in-depth-static-code-analysis), Game Developer, 2011.

Not used: his 2022 Lex Fridman interview (no transcript could be reached).
