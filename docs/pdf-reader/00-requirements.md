# What reading the PDF in Dog-Ear needs

The full list of what the feature needs, grouped by kind of work. Every perspective in this folder starts from it.

**The feature:** a reader adds their own PDF of a book, reads it inside Dog-Ear, and right-clicks (or presses and holds) any word to look it up, note it, or add a character. Notes land on the printed page number. See the [prototype canvas](https://claude.ai/artifact/2RG9tiG6RHaUvdKsv1nLDJ) (Main, AddPdf and Phone screens).

## 1. Infrastructure: things you set up, secure and pay for

- **Storage bucket:** a private Supabase Storage bucket, `book-pdfs`, one file per book. It accepts PDFs only, up to a size limit.
- **Access rules on the bucket:** a reader can open only the files in their own folder.
- **Database change:** a `book_pdfs` table, or a few columns on `books`. It holds:
  - file path, size and page count
  - which PDF page is book page 1 (the offset)
  - how many pages have selectable text
  - the last PDF page read
- **How it ships:** all three go in one migration, which the owner applies (see the RFC 0003 runbook). For local development, add a `[storage]` section with the same size limit to `supabase/config.toml`.

## 2. Capacity and cost (Supabase free plan)

| Limit | Free plan | What it means here |
|---|---|---|
| File storage | 1 GB in total | Roughly 100–400 novels at 2–10 MB each |
| File size | 50 MB per file | Text PDFs fit; scanned books often don't |
| Downloads | About 5 GB a month | The copy kept on each device keeps this low |

A paid plan raises all three. Check the [pricing page](https://supabase.com/pricing) before relying on these numbers.

## 3. App dependencies and static files

- **pdf.js** (`pdfjs-dist`, Apache-2.0): an npm package, loaded only when the reader opens a PDF.
- **pdf.js's supporting files:** its worker file, plus the font and character-map files some PDFs need. They're copied to `public/` and served by GitHub Pages like any other file.

## 4. App features to build

- **Reader:** pages drawn with selectable text on top, so right-click, press-and-hold and select all work.
- **Add a PDF:** an upload screen. Files over about 6 MB use resumable uploads.
- **Copy on the device:** the PDF is kept in the browser's storage after the first download. Opening it again is instant and works offline.
- **Page mapping:** a first guess at "book page 1 is PDF page N", read from the PDF's own page labels. The reader can correct it.
- **Deleting files:** when a book is deleted for good, or an admin removes a reader, the file is deleted too. Supabase doesn't do this automatically.

## 5. Already built and reused

- **Right-click actions:** Lexicon lookups (including Tamil Wiktionary), notes and characters.
- **Tamil from Word PDFs:** `src/lang/tamilPdf.js` repairs the scrambled Tamil these PDFs produce. The same fix applies to text selected in the reader.
- **Browser storage:** `src/offline.js` already uses IndexedDB.

## 6. Decisions and policies

- **Scanned PDFs (OCR):** the only item that would need a new service. Leave it out of the first version.
- **On the device only, or synced:** keeping PDFs only on the device removes everything in sections 1 and 2. The cost is that the book has to be added again on each device.
- **Copyright:** files stay private. There's no sharing, and readers add only copies they own.

## Sources

- [Supabase pricing](https://supabase.com/pricing)
- [Storage upload limits](https://supabase.com/docs/guides/storage/uploads/file-limits)
- [Managing download usage](https://supabase.com/docs/guides/platform/manage-your-usage/egress)
