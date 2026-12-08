# Alex Russell: performance on the phones readers actually have

| | |
|---|---|
| **Perspective** | Alex Russell's "Performance Inequality Gap" series |
| **Focus** | Target devices, JavaScript budgets, keeping pdf.js out of the main bundle, phone processor and memory |
| **Written** | 2026-12-08 |
| **Requirements** | [00-requirements.md](../00-requirements.md) |

Written in the style of his published views; the words are mine. Citations point to [R1] and [R2]. **(my reasoning)** marks my inference.

## Summary

- Test on a Galaxy A-class phone over a throttled 5–9 Mbps connection, not on a Mac.
- Dog-Ear's JavaScript is 171 KB compressed today, in **one file**. Load pdf.js only on the Read screen, and add a size check to the build.
- Draw only what's visible, at lower resolution on phones with little memory. Show download progress, and keep each PDF on the device after the first download.

---

## Step 1: Pick the device and network you test on

**Principle:**
- **Target device and network:** his 2026 update recommends a Samsung Galaxy A24 4G-class phone, on 9 Mbps down, 3 Mbps up and 100 ms round trips. Global or ambitious teams should aim slower, at around 5 Mbps down [R1].
- **The gap:** the phones most people own are far slower than developers'. Building only to what feels fine on a MacBook Pro is, in his words, now active malpractice [R1].

**In Dog-Ear:**
- **Test on that:** a Galaxy A-series phone (or similar) on throttled 5–9 Mbps.
- **Who it's for (my reasoning):** many Tamil readers are likely on budget Android phones with prepaid data.

## Step 2: Measure what Dog-Ear costs today

Measured on 2026-12-08 with `vite build`:

| File | Raw | gzip |
|---|---|---|
| App JavaScript (`index-*.js`) | 604 KB | **171 KB** |
| CSS | 69 KB | 22 KB |
| Fonts (90 Manrope, Source Serif 4 and Noto Tamil files) | — | Most aren't downloaded: the browser fetches only what a page uses |

**The budget:**
- **His 2026 numbers:** a JavaScript-heavy site that's usable in about 3 seconds can afford roughly 0.6 MiB of JavaScript, about 1.2 MiB in total [R1].
- **Why JavaScript costs more:** his 2024 edition says that on slow phones, JavaScript costs at least three times as much per byte as images or CSS, because it has to run on the phone's processor [R2].

**Where Dog-Ear stands:** within budget today, but the whole app is one file, so anything added to it slows every screen.

## Step 3: Keep pdf.js out of the main bundle

pdf.js is large. Version 6.5.438's npm package unpacks to 37 MB, of which only a small part is shipped. The worker is around 1 MB before compression; measure it after installing.

**In Dog-Ear (my reasoning):**
- **Load it on the Read screen only:** a dynamic `import()` behind the Read button. Your books, Notes, Characters and the Lexicon never download it.
- **Don't preload it on mobile data:** that costs prepaid readers money. Load on tap, with a progress bar.
- **`npm run size:check`:** fail the build if the main bundle goes over its budget, say 200 KB compressed.

## Step 4: Phone processor and memory (my reasoning)

- **Draw only what's visible, plus one page ahead.** See [Carmack](02-john-carmack.md): about 33 MB of drawn pages at most.
- **Lower resolution on phones with little memory:** where `navigator.deviceMemory` is 4 GB or less, draw at 2× instead of 3×. That uses less than half the memory, with no visible loss.
- **Extract text off the main thread:** run Dog-Ear's own extraction in a worker too, as pdf.js does, so scrolling never stutters.
- **Load optional pdf.js files only when needed:** its font and character-map files only for PDFs that use them.

## Step 5: The download, as the reader experiences it (my reasoning)

| PDF size | At 9 Mbps | At 5 Mbps |
|---|---|---|
| 2 MB | about 2 s | about 3.5 s |
| 6 MB | about 5.5 s | about 10 s |
| 20 MB | about 18 s | about 33 s |

- **Show progress:** "4.1 of 6 MB".
- **Keep it on the device after the first download:** once per device.
- **Show page 1 early (optional):** pdf.js can draw the first page before the whole file arrives, if the server supports partial downloads. Check that Supabase's download links do before relying on it.
- **With [Kleppmann](05-martin-kleppmann.md)'s local-first approach,** the device that added the PDF never downloads it at all.

## Step 6: Measure real readers (my reasoning)

Record the first open, page turns and right-click response on readers' own devices, broken down by device memory. [Majors](07-charity-majors.md) covers how.

## Takeaways

- **A named test device and network.**
- **A written budget,** with a build that fails when it's exceeded.
- **pdf.js loads only on the Read screen,** never ahead of time on mobile data.
- **Lower resolution on phones with little memory.**
- **Honest download times,** and a copy kept on the device.

## Sources

- **[R1]** Alex Russell, ["The Performance Inequality Gap, 2026"](https://infrequently.org/2025/11/performance-inequality-gap-2026/), infrequently.org, 24 November 2025.
- **[R2]** Alex Russell, ["The Performance Inequality Gap, 2024"](https://infrequently.org/2024/01/performance-inequality-gap-2024/), infrequently.org, 31 January 2024.
