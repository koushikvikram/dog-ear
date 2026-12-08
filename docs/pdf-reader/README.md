# Reading the book's PDF in Dog-Ear: perspectives

Research behind [RFC 0004](../rfcs/0004-read-the-book-pdf.md). A reader adds their own PDF of a book, reads it in Dog-Ear, and right-clicks (or presses and holds) any word to look it up, note it, or add a character. Notes land on the printed page.

| | |
|---|---|
| **Status** | Research; turned into [RFC 0004](../rfcs/0004-read-the-book-pdf.md) (Draft) |
| **Written** | 2026-12-08 |
| **Prototype** | [Reader canvas](https://claude.ai/artifact/2RG9tiG6RHaUvdKsv1nLDJ) (Main, AddPdf, Phone) |
| **RFC** | [0004: Read the book's PDF in Dog-Ear](../rfcs/0004-read-the-book-pdf.md) |

Each document takes one perspective on the same problem. The engineering ones focus on how to build and run it; the UX ones focus on what readers see and do. Persona documents are written in the style of each person's published views, but the words are mine. Every claim attributed to them is cited, and my own inferences are marked **(my reasoning)**.

## Start here

- [00-requirements.md](00-requirements.md): everything the feature needs, grouped as infrastructure, capacity and cost, dependencies, app features, what's reused, and decisions.

## Engineering

| # | Perspective | Focus | Signature contribution |
|---|---|---|---|
| 01 | [Principal SRE](engineering/01-principal-sre.md) | Risk, security, operations | Data classification, attacker tests, write ordering, rollback, runbook |
| 02 | [John Carmack](engineering/02-john-carmack.md) | Usability, measurement | The core function, measuring from outside, the ~8 MB-per-page memory ceiling, pure extraction |
| 03 | [Linus Torvalds](engineering/03-linus-torvalds.md) | Simplicity, compatibility | `note.page` always means the printed page, no special cases, files named by content, warn before blocking |
| 04 | [Werner Vogels](engineering/04-werner-vogels.md) | Working backwards, cost, failure | The press release and FAQ, cost tiers, a consistency model for each kind of data, a way out to S3 |
| 05 | [Martin Kleppmann](engineering/05-martin-kleppmann.md) | Local-first | The device copy is the main one; sync is optional per book; "Export this book" |
| 06 | [Alex Russell](engineering/06-alex-russell.md) | Performance on real phones | Galaxy A-class test device, pdf.js only on the Read screen, a size check in the build |
| 07 | [Charity Majors](engineering/07-charity-majors.md) | Observability | Five wide events, questions written first, offset corrections as a correctness signal |

## UX

| # | Perspective | Focus | Signature contribution |
|---|---|---|---|
| 01 | [Don Norman](ux/01-don-norman.md) | Discoverability | The selection toolbar as the signifier; feedback where the action happened |
| 02 | [Andy Matuschak](ux/02-andy-matuschak.md) | Understanding | Recall cards, open Questions coming back, a note-density strip |
| 03 | [Edward Tufte](ux/03-edward-tufte.md) | Layout | A margin column of notes, characters and words beside each page |
| 04 | [Jef Raskin](ux/04-jef-raskin.md) | Modes | The writing-language marker inside each field; one menu for every trigger; undo |
| 05 | [Heydon Pickering](ux/05-heydon-pickering.md) | Accessibility | A keyboard path, menu semantics, a reflowing Text view |
| 06 | [Richard Ishida](ux/06-richard-ishida.md) | Tamil text | `Intl.Segmenter`, selections kept to whole letters, root lookup, repair at extraction time |

## Where they agree and where they differ

| | SRE | Carmack | Torvalds | Vogels | Kleppmann | Russell | Majors |
|---|---|---|---|---|---|---|---|
| **Starts with** | Risk | The hardest part | Data structures | The reader's FAQ | Who owns the data | The phone in hand | The questions to ask |
| **Main copy of the PDF** | Cloud | Cloud | Cloud, later | Cloud | **Device** | — | — |
| **Files named by content** | No (by book) | Yes | Yes, and checked | Yes | Yes | — | — |
| **Measurement** | Monthly query | On-screen timers, filming the screen | — | Usage page and admin panel | — | Size budget | Wide events |

They all agree that PDFs stay private, that the migration only adds things, and that you start small and roll out gradually.

They differ mainly on where the PDF's main copy lives: Kleppmann argues for the device; the others assume the cloud.

## Combined recommendation

This is the outline that [RFC 0004](../rfcs/0004-read-the-book-pdf.md) turns into a design.


1. **Start device-only** ([Kleppmann](engineering/05-martin-kleppmann.md), [Torvalds](engineering/03-linus-torvalds.md)).
   - Open a local file.
   - Keep a fixed window of drawn pages ([Carmack](engineering/02-john-carmack.md)).
   - Right-click into the existing functions.
   - Load pdf.js only on the Read screen ([Russell](engineering/06-alex-russell.md)).
2. **Make discovery and access work from day one:**
   - The selection toolbar ([Norman](ux/01-don-norman.md)).
   - One menu reachable by keyboard ([Raskin](ux/04-jef-raskin.md), [Pickering](ux/05-heydon-pickering.md)).
   - `Intl.Segmenter` and the Tamil repair at extraction time ([Ishida](ux/06-richard-ishida.md)).
3. **Measure from the first commit:** events plus the on-screen timers ([Majors](engineering/07-charity-majors.md), [Carmack](engineering/02-john-carmack.md)).
4. **Fix the interfaces:** `note.page` always means the printed page; files are named by content ([Torvalds](engineering/03-linus-torvalds.md), [Vogels](engineering/04-werner-vogels.md)).
5. **Add the margin column and optional recall** ([Tufte](ux/03-edward-tufte.md), [Matuschak](ux/02-andy-matuschak.md)).
6. **Then add optional sync per book:**
   - The bucket.
   - The access rules.
   - A migration that only adds things, applied by the owner ([SRE](engineering/01-principal-sre.md), [Vogels](engineering/04-werner-vogels.md)).
7. **Roll out gradually** (you, then two readers, then everyone).
   - Warn rather than block on anything that's a guess ([Majors](engineering/07-charity-majors.md), [Torvalds](engineering/03-linus-torvalds.md)).
   - Decide on OCR, quotas and a paid plan from the data ([Vogels](engineering/04-werner-vogels.md)).

## Gaps in the sources

- **Carmack:** his 2022 Lex Fridman interview couldn't be reached; nothing is cited from it.
- **Vogels:** the "you build it, you run it" source (ACM Queue, 2006) couldn't be opened.
- **Raskin:** cited through Wikipedia's summaries of *The Humane Interface*, not the book itself.
- **Norman:** the 2008 essay is cited from its listing and summaries; its full text wasn't read.
