# RFC 0004: Read the book's PDF in Dog-Ear

| | |
|---|---|
| **Status** | Draft |
| **Created** | 2026-12-08 |
| **Last updated** | 2026-12-08 |
| **Estimate** | About 7–9 days of focused work, over four pull requests: PR A (reader on this device) about 3 days, PR B (page sync and measurement) about 1 day, PR C (margin, Text view, recall) about 2 days, PR D (optional sync of the file) about 1½–2 days |
| **Depends on** | Nothing. Builds on RFC 0003: `notes.page` is already optional and means the printed page. |
| **Research** | [docs/pdf-reader](../pdf-reader/README.md): 13 engineering and UX perspectives, combined into this design |
| **Prototype** | [Reader canvas](https://claude.ai/artifact/2RG9tiG6RHaUvdKsv1nLDJ) (Main, AddPdf, Phone) |

## Contents

1. [Summary](#summary)
2. [Motivation](#motivation)
3. [Goals](#goals)
4. [Non-goals](#non-goals)
5. [How things work today](#how-things-work-today)
6. [Proposed design](#proposed-design)
   - [Four releases](#four-releases)
   - [1. Data model: the printed page stays the truth](#1-data-model-the-printed-page-stays-the-truth)
   - [2. The reader](#2-the-reader)
   - [3. Capturing from the page](#3-capturing-from-the-page)
   - [4. Tamil text](#4-tamil-text)
   - [5. Page mapping](#5-page-mapping)
   - [6. The copy on the device](#6-the-copy-on-the-device)
   - [7. Performance budget](#7-performance-budget)
   - [8. Measurement](#8-measurement)
   - [9. Margin, Text view and recall](#9-margin-text-view-and-recall)
   - [10. Optional sync of the file](#10-optional-sync-of-the-file)
   - [11. Migrations](#11-migrations)
   - [12. Design system](#12-design-system)
7. [Security and privacy](#security-and-privacy)
8. [Cost](#cost)
9. [Alternatives considered](#alternatives-considered)
10. [Effort](#effort)
11. [Rollout](#rollout)
12. [Open questions](#open-questions)

## Summary

A reader adds their own PDF of a book and reads it inside Dog-Ear. Selecting any word or passage brings up a small toolbar: **Look up · Note · Character**. The same three actions are on right-click, on Shift+F10 and on press-and-hold. Each one calls the function Dog-Ear already uses for quick capture, and lands on the **printed** page number.

The PDF stays **on the reader's device** by default. Turning on sync for a book uploads it, so the reader can open it on their other devices. Only books with sync turned on use Supabase Storage.

## Motivation

Today readers switch between their e-reader or PDF viewer and Dog-Ear. Each time, they type the page number, then retype or paste the word or quote. Pasting Tamil from a PDF made in Word with the Latha font gives scrambled text, which `tamilPdf.js` has to repair. Reading in Dog-Ear removes those steps. It also lets notes, characters and words sit beside the page they belong to ([Tufte](../pdf-reader/ux/03-edward-tufte.md)).

## Goals

- A reader can add a PDF to a book, open it at the page they were on, and read it on desktop and phone.
- Every capture action is discoverable without instructions, and works with a mouse, a keyboard, touch or a screen reader.
- Notes and characters captured from the page land on the right printed page. When the page mapping is wrong, it's easy to notice and to correct.
- Tamil text from the page is correct: whole letters are selected, words are looked up by their root, and Latha PDFs are repaired.
- Opening a PDF the reader has opened before is instant, and works offline.
- Only the Read screen gets heavier: pdf.js never loads on any other screen.
- No existing note, word, character or offline-queue entry changes meaning. No tab left open on the old version breaks.
- Nobody can read another reader's PDF.

## Non-goals

- **Scanned PDFs (OCR).** Scanned pages can be read but not selected; a badge says why. Revisit if events show more than about 1 in 5 PDFs are scans (§8).
- **EPUB and other formats.** PDF only.
- **Drawing on the PDF, or saving highlights into it.** Notes stay in Dog-Ear; the file is never modified.
- **Sharing PDFs** between readers, or into RFC 0001's share links.
- **End-to-end encryption of synced files.** Safely sharing the key between devices is the hard part ([Kleppmann](../pdf-reader/engineering/05-martin-kleppmann.md), [Vogels](../pdf-reader/engineering/04-werner-vogels.md)). Revisit if a reader asks.
- **A quota for each reader.** The bucket's 50 MB limit per file is enough for about 15 trusted readers. Storage is watched monthly instead (§10).
- **A full spaced-repetition scheduler.** §9 adds a light recall card. A real scheduler would need its own RFC.

## How things work today

- **Schema** ([`20260101000000_schema.sql`](../../supabase/migrations/20260101000000_schema.sql), [`20261206000000_notes_features.sql`](../../supabase/migrations/20261206000000_notes_features.sql)):
  - **`books`:** `id, user_id, title, author, status, color, last_opened_at, created_at, deleted_at`.
  - **`notes`:** `page` is optional and is 1 or more when given. It always means the printed page.
  - **`characters`:** `first_page`.
  - **`words`:** `id, book_id, word, created_at`. There's **no page**.
- **Export:** `export_my_data()` serialises whole rows (`jsonb_agg(w)`), so a new column appears in the export automatically.
- **App:**
  - [`useBookData.js`](../../src/pages/useBookData.js) exposes `addNote({ page, body, quote, labelId, mentions })`, `addCharacter(c, at)` and `addWord(word)`.
  - [`offline.js`](../../src/offline.js) queues note rows in IndexedDB database `dogear`, version 1, store `queue`.
  - [`tamilPdf.js`](../../src/lang/tamilPdf.js) provides `looksBroken()` and `repairBroken()`, used by `LangInput` when text is pasted.
  - `isAdmin` comes from `SessionCtx`.
- **Bundle:** one JavaScript file, 604 KB raw and 171 KB gzip; CSS 22 KB gzip (measured 2026-12-08).
- **Storage:** Dog-Ear uses no Supabase Storage today.
- **Testing:** there are no automated tests, CI checks or lint. Changes are checked by hand against a local database.

## Proposed design

### Four releases

| PR | What readers get | Migration? |
|---|---|---|
| **A. Reader on this device** | Add a PDF, read it, capture from the page. The file and its page mapping stay on this device. Admins only. | **None** |
| **B. Page sync and measurement** | The page mapping and reading position follow the reader to devices that have the same file. Events for §8. | Adds `book_pdfs`, `app_events` and `words.page` |
| **C. Margin, Text view, recall** | Notes beside each page; a reflowing Text view; Dim page; recall card | None |
| **D. Optional sync of the file** | "Also read this on my other devices" uploads the file | Adds the bucket and its access rules |

PR A needs no database change, so it can ship and be judged before anything that's hard to undo ([Torvalds](../pdf-reader/engineering/03-linus-torvalds.md), [Kleppmann](../pdf-reader/engineering/05-martin-kleppmann.md)). Rollout is in §11.

### 1. Data model: the printed page stays the truth

```
book ──1:0..1── book_pdf { sha256, page_count, text_pages, page_offset, last_pdf_page, path? }

notes.page            = printed book page (unchanged)
PDF page for a note   = notes.page + page_offset
printed page of a PDF page = pdf_page − page_offset
```

- **No new kind of note,** and no positions on the page are stored. Captures from the reader call the existing `addNote`, `addCharacter` and `addWord` ([Torvalds](../pdf-reader/engineering/03-linus-torvalds.md)).
- **A PDF page outside the book** (a cover, or front matter before page 1) has a printed page of 0 or less. Notes from there are saved with **no page**, which RFC 0003 already supports. The toast says "Saved without a page".
- **`words.page`:** a new optional column (PR B), so words looked up from the reader can show in the margin. Words added elsewhere keep no page. It's not shown in the Lexicon yet.
- **Interfaces fixed from the first release** ([Vogels](../pdf-reader/engineering/04-werner-vogels.md)):
  - The fingerprint is a lowercase hex SHA-256 of the file.
  - The storage path is `{user_id}/{sha256}.pdf`.
  - `page_offset` means book page 1 = PDF page `1 + page_offset`.

### 2. The reader

- **Where:** a **Read** tab on the book screen, shown only when the book has a PDF on this device, or one synced in PR D.
- **Loading:** pdf.js loads with a dynamic `import()` when Read is opened, never before ([Russell](../pdf-reader/engineering/06-alex-russell.md)).
- **The pdf.js version:** `pdfjs-dist` at **4.2.67 or later**, to avoid CVE-2024-4367.
  - Its worker, character-map and font files are copied to `public/pdfjs/`.
  - It's called with `isEvalSupported: false`, and scripting stays off.
  - A PDF is never shown in an `<iframe>` or opened by a direct link ([SRE](../pdf-reader/engineering/01-principal-sre.md)).
- **Drawing pages:** each page is drawn to a canvas with pdf.js's text layer on top, so the browser's own selection works.
- **A fixed window of four drawn pages:** one behind, the current page and two ahead. Pages outside it free their canvas (`width = height = 0`). The next pages are drawn before they're needed ([Carmack](../pdf-reader/engineering/02-john-carmack.md)).
  - That's about 33 MB of drawing on a phone at 3× density.
  - On devices with `navigator.deviceMemory` of 4 GB or less, pages are drawn at 2× density ([Russell](../pdf-reader/engineering/06-alex-russell.md)).
- **One thin toolbar:** "**Book p. 142** · PDF p. 156", Previous and Next, zoom, Notes in margin, Text view and Dim page. Nothing floats over the text except the selection toolbar ([Tufte](../pdf-reader/ux/03-edward-tufte.md), [Norman](../pdf-reader/ux/01-don-norman.md)).
- **Reading position:** saved to the device on every page turn. In PR B it's also sent to Supabase, at most every 10 seconds and when the page is hidden.
- **Crash containment:** an error boundary wraps the reader. If pdf.js fails, the Notes, Characters and Lexicon tabs keep working, and so does saving notes ([Vogels](../pdf-reader/engineering/04-werner-vogels.md)).
- **Pages with no text:** they get a small badge, "Picture of text: words can't be selected" ([Norman](../pdf-reader/ux/01-don-norman.md)).

### 3. Capturing from the page

**Ways in.** Each one opens **the same menu, with the same items in the same order** ([Raskin](../pdf-reader/ux/04-jef-raskin.md)):

| Input | Trigger |
|---|---|
| Any device | Selecting text shows the **selection toolbar**, triggered by `selectionchange` and placed above or below the selection |
| Mouse | Right-click on a word or a selection |
| Keyboard | Shift+F10 or the context-menu key, after selecting with Shift and the arrow keys |
| Touch | Press and hold. Dog-Ear's toolbar sits beside the system's own text menu, not on top of it |
| Mouse, quick | Alt-click a word to look it up straight away, without a menu |

- **The menu pattern:** a proper menu button with `role="menu"` and `role="menuitem"`.
  - Up and Down move between items, and Enter chooses one.
  - Escape closes the menu and puts focus back where it was ([Pickering](../pdf-reader/ux/05-heydon-pickering.md)).
- **Gestures follow the pointer type:** they're chosen with `(any-pointer: fine)` and `(any-pointer: coarse)`, never by screen width.
- **A hover cue on fine pointers:** the cursor changes and the word gets a faint underline.
- **First-time hint:** shown once, then never again on that device. The toolbar teaches from then on.

**The actions:**

| Item | Calls | Page |
|---|---|---|
| **Look up** | `addWord(word, page)`, then shows the Lexicon card | The printed page (stored from PR B) |
| **Note** | Opens the note form with the quote attached and the cursor in the reader's own text field ([Matuschak](../pdf-reader/ux/02-andy-matuschak.md)); `addNote` | The printed page, or none (§1) |
| **Character** | Opens the add-character form with the name filled in; `addCharacter` | `first_page` = the printed page |

- **Feedback where the reader acted:** every action shows the existing toast with Undo. It also leaves a small dot in the margin beside that line ([Norman](../pdf-reader/ux/01-don-norman.md)).
- **No confirmations:** nothing asks "Are you sure?" ([Raskin](../pdf-reader/ux/04-jef-raskin.md)).

### 4. Tamil text

- **Finding words:** `Intl.Segmenter('ta', { granularity: 'word' })` finds the word under the pointer. This replaces the prototype's regular expression ([Ishida](../pdf-reader/ux/06-richard-ishida.md)).
- **Whole letters:** selection edges snap to grapheme clusters (`granularity: 'grapheme'`), and to whole syllables around conjuncts such as க்ஷ. A highlight never separates a vowel sign from its consonant.
- **Repair at extraction:** text from each page goes through `looksBroken()` / `repairBroken()` once, when it's extracted. Every selection, lookup and note then gets correct Tamil.
- **Looking up the root:** if the whole word isn't found on Tamil Wiktionary, common suffixes are stripped one at a time until a lookup matches. The suffixes are இல், ஐ, உம், கள், ஆல், க்கு and the like. The card says "On the page as கடற்கரையில்".
- **Language tags:** text-layer spans whose text is Tamil get `lang="ta"`.
- **Line breaking:** Tamil text in Dog-Ear's own panels never uses `line-break: anywhere`. `overflow-wrap: break-word` is the last resort.

### 5. Page mapping

1. **Use the PDF's page labels:** if `pdf.getPageLabels()` returns labels, the offset comes from the first numeric label.
2. **Otherwise, vote:** each standalone number in a page's header or footer lines votes for `pdf_page − number`. The most common offset wins if at least 30% of pages agree ([Carmack](../pdf-reader/engineering/02-john-carmack.md)).
3. **Otherwise, ask:** offset 0, with the field highlighted.

- **On the add screen,** the guess fills in the field "Book page 1 is PDF page \_\_" with a small preview of that page. The reader confirms or changes it. **It's a suggestion, never a block** ([Torvalds](../pdf-reader/engineering/03-linus-torvalds.md)).
- **Correcting it later:** the header "Book p. 142 · PDF p. 156" opens the same field in a popover at any time.
- **Notes already saved stay put:** changing the offset doesn't move them. Their printed pages are what the reader meant.

### 6. The copy on the device

- **Where:** the file is stored in the browser's private file system (OPFS), at `pdfs/{sha256}.pdf`. Browsers without OPFS fall back to the Cache API.
  - It's kept **apart** from the `dogear` IndexedDB database, which stays at version 1, so the offline note queue is untouched.
- **Ask to keep it:** Dog-Ear asks for `navigator.storage.persist()` the first time a PDF is added.
- **PR A metadata:** the page offset, reading position, page count and number of pages with text are stored per book in `localStorage` under `dogear.pdf.{book_id}`. PR B moves them into `book_pdfs`.
- **Opening a PDF, always by one route:** `openPdf(book)`.
  1. Read the device copy.
  2. If it's missing (PR D), download it.
  3. Check its SHA-256.
  4. Open it.
  5. If the check fails, fetch it again once. If it fails again, show an error ([Torvalds](../pdf-reader/engineering/03-linus-torvalds.md), [Carmack](../pdf-reader/engineering/02-john-carmack.md)).
- **The add screen says plainly:** "Your PDF stays on this device. Keep your original." ([Kleppmann](../pdf-reader/engineering/05-martin-kleppmann.md))
- **Removing a PDF from a book** deletes the device copy, unless another book on this device uses the same file.
- **Export:** "Export this book" downloads a zip:
  - `notes.md` (by printed page)
  - `lexicon.csv`
  - `characters.json`
  - `pdf.json`, with the fingerprint and offset, so the notes still line up with the reader's own file

  It never includes the PDF.

### 7. Performance budget

**Measured on a Galaxy A24-class phone, on a 9 Mbps connection throttled down to 5 Mbps** ([Russell](../pdf-reader/engineering/06-alex-russell.md)):

| Measure | Budget |
|---|---|
| Main bundle (all screens except Read) | **200 KB gzip** at most. `npm run size:check` fails above it. |
| A cached PDF, from tap to first page | Under 1 s |
| Turning a page | Under 100 ms, with the next pages already drawn |
| From selecting text to the toolbar appearing | Under 50 ms |
| Memory used by drawn pages | Under 40 MB on a phone |

- **On-screen timers during development:** load, fetching a page, drawing it and extracting its text, behind `?debug=pdf`. Film one tap in slow motion before PR A merges ([Carmack](../pdf-reader/engineering/02-john-carmack.md)).
- **Extraction runs in a Web Worker,** so scrolling never stutters.
- **`npm run pdf:check`:** runs the pure functions (extraction, the Tamil repair, the offset vote) over a small committed set of test PDFs in Node, and compares the results with expected output files. The set:
  - a short English text PDF
  - a Latha Tamil PDF
  - a scan
  - a PDF with page labels

### 8. Measurement

From PR B, a small `emit(name, fields)` helper batches events and sends them when the page is hidden ([Majors](../pdf-reader/engineering/07-charity-majors.md)):

| Event | Fields |
|---|---|
| `pdf.add` | Size, pages, pages with text, whether it's scanned, where the offset came from (labels, vote or manual), extraction time, browser, device memory, app version |
| `pdf.open` | Found on the device or not, download time, parse time, time to first page, error type |
| `pdf.capture` | Action (word, note or character), time from selection to toolbar, whether the Tamil repair ran |
| `pdf.offset_changed` | Old and new offset, days since the PDF was added |
| `pdf.sync` (PR D) | Direction, size, attempts, result |

- **Never recorded:** file names, titles, selected words or any text from the PDF.
- **Sampling:** page-turn timings are recorded for 1 in 10 turns.
- **Retention:** events older than 30 days are deleted monthly.
- **Saved queries:** these live in `supabase/tests/pdf-queries.sql`. They answer:
  - Are opens failing?
  - Is it slow on low-memory phones?
  - How often is the offset corrected?
  - What share of PDFs are scans?
  - How often is the device copy found?

### 9. Margin, Text view and recall

PR C adds these.

- **Margin column (desktop):** beside the page, it lists:
  - this page's notes
  - characters whose `first_page` is this page
  - words looked up on this page

  Every page uses the same layout. It's switched with the toolbar's Notes in margin button ([Tufte](../pdf-reader/ux/03-edward-tufte.md)).
- **Edge strip (phone):** a few pixels wide at the page edge, with a dot in the label's colour for each note. Tapping a dot opens the note in a sheet.
- **Note-density strip:** a thin bar beside the page scroller shows which pages have notes ([Matuschak](../pdf-reader/ux/02-andy-matuschak.md)).
- **Text view:** the current page's extracted words shown as ordinary reflowing text.
  - It follows the reader's text size and works with screen readers.
  - Tamil gets `lang="ta"`.
  - Every capture action works there too ([Pickering](../pdf-reader/ux/05-heydon-pickering.md)).
- **Dim page:** lowers the brightness of the drawn page in dark mode, without inverting images.
- **Recall card:** an optional, quiet card on the book screen. It's never a pop-up, and it can be dismissed for good.
  - It asks about three words looked up in the last 7 days, or one character ("Who is Teodor Brack?"). Tapping shows the answer.
  - **Questions come back:** notes labelled Question come back once the reader is 20 or more pages past them: "You asked on p. 98: … Answered yet?" ([Matuschak](../pdf-reader/ux/02-andy-matuschak.md)).
- **Writing-language marker:** a small "த" or "EN" at the end of each `LangInput` field. It pulses on Ctrl+G ([Raskin](../pdf-reader/ux/04-jef-raskin.md)). It helps everywhere in Dog-Ear, not only the reader.

### 10. Optional sync of the file

PR D adds this.

- **The switch:** a toggle for each book, "Also read this on my other devices".
  - Turning it on uploads the file to the private bucket at `{user_id}/{sha256}.pdf`. Files over 6 MB use resumable uploads. Then it fills in `book_pdfs.path`.
  - **Order: upload first, then write the row.** A failure leaves at worst a file with no row, which the monthly check cleans up ([SRE](../pdf-reader/engineering/01-principal-sre.md)).
- **Another device** sees the Read tab and downloads the file on first open, with progress ("4.1 of 6 MB"), then keeps it.
- **Turning sync off** deletes the cloud file, unless another of the reader's books uses the same fingerprint, then clears `path`. The device copy stays.
- **Deleting for good:**
  - When a book is deleted for good (after Undo is no longer possible), its row goes with it (`on delete cascade`). The app also deletes the file if no other row uses it.
  - When an admin removes a reader, the invite-user edge function, or a sibling function, also deletes that reader's folder **through the Storage API**. Deleting rows in `storage.objects` leaves the files behind.
- **Monthly checks** (in `supabase/tests/pdf-queries.sql`):
  - files with no row
  - rows with a `path` but no file
  - total size against 1 GB

  Act at 70% of the limit.
- **A way out:** all file access goes through one `pdfStore` module (`get`, `put`, `remove`). Supabase Storage speaks the S3 protocol, so moving to S3 or R2 changes only that module ([Vogels](../pdf-reader/engineering/04-werner-vogels.md)).

### 11. Migrations

Both migrations only add things. Each has a check script and a reverse migration in `docs/reverse-migrations/`, like RFC 0003's. **The owner applies them to the live database, then the PR is merged.**

**PR B: `2026121x000000_book_pdfs.sql`**

```sql
create table book_pdfs (
  book_id       uuid primary key references books on delete cascade,
  user_id       uuid not null default auth.uid() references auth.users on delete cascade,
  sha256        text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  size_bytes    bigint not null check (size_bytes between 1 and 52428800),
  page_count    int not null check (page_count > 0),
  text_pages    int not null default 0 check (text_pages >= 0),
  page_offset   int not null default 0,
  last_pdf_page int check (last_pdf_page > 0),
  path          text,          -- set only while synced (PR D)
  updated_at    timestamptz not null default now(),
  created_at    timestamptz not null default now()
);
alter table book_pdfs enable row level security;
create policy own_book_pdfs on book_pdfs for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and exists (select 1 from books b where b.id = book_id and b.user_id = (select auth.uid())));

alter table words add column if not exists page int check (page > 0);

create table app_events (
  id      bigint generated always as identity primary key,
  at      timestamptz not null default now(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name    text not null check (name ~ '^[a-z_.]{1,40}$'),
  fields  jsonb not null default '{}'
);
alter table app_events enable row level security;
create policy insert_own_events on app_events for insert to authenticated
  with check (user_id = (select auth.uid()));
-- No select policy: readers can't read events. The owner queries them in the SQL editor.
```

- **Matching a device's file to a row:** a device that has the file checks the fingerprint against `book_pdfs.sha256`. On a match, it uses the synced `page_offset` and `last_pdf_page`, even before PR D.
- **Reading position across devices:** the latest `updated_at` wins. When a newer position arrives from another device, the reader offers "Continue at p. 142 (from your other device)" rather than jumping.
- **Older app versions** never read the new tables or `words.page`, so tabs left open keep working.

**PR D: `2026121y000000_book_pdf_storage.sql`**

```sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('book-pdfs', 'book-pdfs', false, 52428800, array['application/pdf'])
on conflict (id) do nothing;

create policy own_pdf_files on storage.objects for all to authenticated
  using      (bucket_id = 'book-pdfs' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'book-pdfs' and (storage.foldername(name))[1] = (select auth.uid())::text);
```

- **Local development:** `supabase/config.toml` gets a matching `[storage]` file size limit.
- **Tests:** `supabase/tests/book_pdfs.sql` runs as reader A and tries to:
  - read B's `book_pdfs` row
  - download B's file
  - upload into B's folder
  - upload a non-PDF

  Every attempt must fail.

### 12. Design system

These are additions only; nothing existing changes.

- **`ReaderToolbar`:** the page label, navigation and toggles.
- **`SelectionToolbar`:** the menu button pattern from §3.
- **`MarginColumn`** and **`EdgeStrip`.**
- **`PageBadge`:** the "Picture of text" badge.
- **`OffsetField`:** "Book page 1 is PDF page", with a preview.
- **`RecallCard`.**
- **Icons:** `read`, `pdf`, `dim`, `text-view`.

All Interface text goes through `t()`, with Tamil strings added to `src/i18n/ta.js`. `npm run i18n:check` must pass. The design-system artifact and `docs/design_system.zip` are updated with each PR.

## Security and privacy

- **What the data is:** PDFs are copyrighted and personal, but **replaceable**, because the reader owns the original. They're never public, never shared and never backed up by Dog-Ear. Notes remain the data that matters most, and nothing in this RFC changes how they're stored ([SRE](../pdf-reader/engineering/01-principal-sre.md)).
- **Where PDFs live:** on the device by default. A synced file sits in a private bucket, and each reader can reach only their own folder. Access is enforced by Supabase's row-level security, not by the app.
- **Fingerprints:** they live only inside each reader's own folder and rows. They're never compared across readers, so they can't reveal who else owns a book.
- **pdf.js hardening:** version 4.2.67 or later, `isEvalSupported: false`, scripting off, and no `<iframe>` (§2).
- **Events:** sizes, timings and categories only (§8). Readers can't read `app_events`.
- **The privacy promise:** "Your notes are stored privately in your account. Nobody else can read them." This still holds. The add screen adds: "Your PDF stays on this device unless you turn on sync."

## Cost

**Supabase free plan:** 1 GB of storage, 50 MB per file, about 5 GB of downloads a month. Check the current [pricing](https://supabase.com/pricing).

- **PRs A–C** use no Storage at all.
- **PR D**, assuming 15 readers, half the books synced, 10 PDF books each at 6 MB and 2 devices each:
  - about **450 MB of storage**;
  - about 0.9 GB of downloads, **once**, because each device keeps its copy.
  - Storage is the limit that will be hit first. Review at 700 MB: either a paid plan or R2 through `pdfStore`.
- **`app_events`:** about 15 readers × a few hundred events a month, deleted after 30 days. That's negligible.

## Alternatives considered

| Alternative | Why not |
|---|---|
| **The cloud copy as the main one** (the [SRE](../pdf-reader/engineering/01-principal-sre.md) and [Vogels](../pdf-reader/engineering/04-werner-vogels.md) plans) | Costs storage and downloads for every book, needs a migration before anything works, and makes the reader depend on Supabase. Kept as the optional sync in PR D. |
| **Storing PDF page numbers in notes** | Every screen would then need two kinds of page ([Torvalds](../pdf-reader/engineering/03-linus-torvalds.md)) |
| **Showing the PDF in the browser's own viewer** (`<iframe>`, `<embed>`) | The page's text can't be reached, so right-click capture is impossible, and it isn't safe |
| **Building our own text layer** | pdf.js's text layer is good enough to start. Replace it only if the timers show it costs too much ([Carmack](../pdf-reader/engineering/02-john-carmack.md)) |
| **OCR with a hosted service** | It's a new service, costs money, and sends book pages elsewhere. Wait for the scan share from §8. |
| **Cloudflare R2 or S3 from the start** | A new account and keys, plus a function to sign links. The way out through `pdfStore` keeps this option open. |
| **CRDTs for the data that syncs** | One person writes each book's data. Taking the latest timestamp is enough ([Kleppmann](../pdf-reader/engineering/05-martin-kleppmann.md)). |

## Effort

| PR | Work | Estimate |
|---|---|---|
| A | pdf.js loading and hardening, the page window, the text layer, the selection toolbar and menu, keyboard and touch paths, `Intl.Segmenter`, the Tamil repair at extraction, the offset guess and field, OPFS, `openPdf`, export, timers, `size:check`, `pdf:check` and test PDFs, Tamil strings | About 3 days |
| B | Migration, check script and reverse migration; `emit`; offset and position sync; `words.page`; saved queries | About 1 day |
| C | Margin column, edge strip, density strip, Text view, Dim page, recall card, Questions coming back, writing-language marker | About 2 days |
| D | Bucket migration, attacker tests, upload and download with progress, sync toggle, deletion, a function for removing a reader, `pdfStore`, monthly checks | About 1½–2 days |

## Rollout

**PR A goes to admins only,** behind `isAdmin`. Before merging, test on:
- desktop Chrome and Safari, and an iPhone;
- a low-memory Android phone;
- an English PDF, a Latha Tamil PDF, a scan, a PDF with page labels, and a 45 MB file;
- with the network turned off.

**PR B:**
1. The owner applies the migration. Nothing visible changes.
2. Merge.
3. Check that events arrive.

**PR C** stays admin-only.

**Turn it on for two trusted readers.** For a week:
- watch §8's queries;
- check the budgets in §7 on their devices;
- check how often offsets are corrected (the target is fewer than 1 in 10 PDFs).

**Then everyone.**

**PR D:**
1. The owner applies the bucket migration.
2. Run the attacker tests against the live database.
3. Merge.
4. Sync is offered to everyone. It's opt-in for each book.

**Rolling back, in increasing order of effort:**
1. Hide the Read tab again.
2. Revert the app.
3. Run the reverse migration.

Notes are never touched.

## Open questions

1. **Lexicon page:** should the Lexicon show `words.page` ("first seen on p. 87"), or should it only feed the margin?
2. **Recall:** is a light recall card welcome at all, or should it wait for a reader to ask?
3. **Scans:** what share of scans would justify OCR, and should it run on the device (Tesseract in WebAssembly) or as a service?
4. **Two PDFs for one book:** should a book ever have two PDFs (for example, two editions)? This design allows one per book.
5. **Alt-click:** should Alt-click be configurable, given that Alt-click means something else to some screen readers and window managers?
