# Principal SRE: safe to run

| | |
|---|---|
| **Perspective** | A principal infrastructure / site reliability engineer at a large tech company |
| **Focus** | Risk, security, capacity, data loss, operations |
| **Written** | 2026-12-08 |
| **Requirements** | [00-requirements.md](../00-requirements.md) |

This is a generic role, not a real person, so there are no sources. It's written as the senior engineer who will own the feature in production.

## Summary

- Size the work to Dog-Ear: about 15 trusted readers, no servers of its own, and one person running it.
- Sort the data by how sensitive it is and whether it can be replaced. Notes can't be replaced; PDFs can. That decides backups, security and caching.
- Every step can be undone: a migration that only adds things, a feature flag, and a reverse migration.

---

## Step 0: Size the problem before designing anything

**Principle:** build infrastructure for the load and risk you actually have, not the scale you imagine.

**Dog-Ear today:**
- Invite-only, roughly 10–30 readers.
- A static site on GitHub Pages, with Supabase as the backend.
- The owner applies every migration.

**Goals:**
- No new servers.
- Notes are never lost.
- Stay on the free plan until the numbers say otherwise.
- Every step can be undone.

**Not in scope:** OCR, sharing PDFs, and annotating the PDF itself. Writing these down stops the scope from creeping.

## Step 1: Classify the data

**Principle:** you can't design storage, backups or security until you know what the data is. Ask two questions: how sensitive is it, and can it be replaced?

| Data | Sensitivity | Replaceable? | So… |
|---|---|---|---|
| Notes, characters, Lexicon | Personal | **No.** The reader wrote them. | Database, backed up, with access rules |
| The PDF file | Copyrighted, personal | **Yes.** The reader owns the original. | Private storage; no backup needed |
| Reading position, page offset | Low | Yes | Database |
| The copy on the device | Same as the PDF | Yes | A cache, never the only copy |

**What this decides:**
- **Backups:** Supabase's database backups don't cover Storage files (check the current docs). That's acceptable here because PDFs can be replaced.
- **Sharing:** never public links.
- **The device copy:** a cache. If the browser throws it away, download it again.

## Step 2: Model the threats

**Principle:** list who could do harm and how, and tie each threat to a control.

| Threat | Control |
|---|---|
| Reader A opens reader B's PDF | Access rules on Storage that check the file's folder (Step 4) |
| Someone guesses a file's address | Private bucket: an address is useless without a signed-in session |
| A malicious PDF runs code | Harden pdf.js (Step 7) |
| A 2 GB file, or a file that isn't a PDF | Size limit and PDF-only rule on the bucket, enforced by Supabase |
| One reader fills the 1 GB | A quota per reader (Step 5) |
| Files left behind after a reader is removed | Deleting files when their owner goes (Step 9) |

**Checks in the app give good feedback. The real controls live where the app can't skip them.**

## Step 3: Decide where the files live, and write the decision down

**Principle:** record hard-to-reverse decisions: the options, the trade-offs, the choice, and what would make you change your mind.

| Option | For | Against |
|---|---|---|
| A. On the device only | No infrastructure, no cost | Add the book again on each device; Safari clears site storage after 7 days without a visit |
| **B. Supabase Storage + a copy on each device** | Reuses Dog-Ear's sign-in and access rules | Free-plan limits |
| C. Cloudflare R2 or S3 | Cheap at scale | A new account, new keys, and a function to sign links |

**Decision: B.** Revisit if storage passes about 700 MB, or if scanned books turn out to be common.

## Step 4: Access control, the most important part

**Principle:** deny everything by default, then allow exactly one thing. Lay out the folders so the rule stays simple.

The path is `{user_id}/{book_id}.pdf`:

```sql
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('book-pdfs', 'book-pdfs', false, 52428800, array['application/pdf'])
on conflict (id) do nothing;

create policy "own pdfs" on storage.objects for all to authenticated
using (
  bucket_id = 'book-pdfs'
  and (storage.foldername(name))[1] = (select auth.uid())::text
)
with check (
  bucket_id = 'book-pdfs'
  and (storage.foldername(name))[1] = (select auth.uid())::text
  and exists (select 1 from public.books b
              where b.id::text = split_part(storage.filename(name), '.', 1)
                and b.user_id = (select auth.uid()))
);
```

- **The book check:** a file can only be stored for a book the reader owns.
- **`(select auth.uid())`:** Postgres works out the user once per query instead of once per row.
- **Test it as an attacker would:** as reader A, try to download B's file, upload into B's folder, and upload an `.exe` renamed to `.pdf`. Put these tests in `supabase/tests/`.

## Step 5: The database change and the migration

**Principle:** expand first, contract later. Add new things that the current app simply ignores. Remove old things later, in a separate change.

```sql
create table book_pdfs (
  book_id     uuid primary key references books on delete cascade,
  user_id     uuid not null default auth.uid() references auth.users on delete cascade,
  path        text not null unique,
  size_bytes  bigint not null check (size_bytes between 1 and 52428800),
  sha256      text not null,
  page_count  int not null check (page_count > 0),
  text_pages  int not null default 0,
  page_offset int not null default 0,
  last_pdf_page int,
  created_at  timestamptz not null default now()
);
alter table book_pdfs enable row level security;
create policy "own" on book_pdfs for all to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid())
    and exists (select 1 from books where id = book_id and user_id = (select auth.uid())));
```

- **Why a separate table:**
  - Most books won't have a PDF.
  - Dropping the feature later means dropping one table.
  - One row per book is guaranteed.
- **Quota per reader:** a trigger refuses the upload when a reader's total would go over about 100 MB.
  - The browser reports the file size, so this is a soft limit.
  - The hard limit is 50 MB per file. For trusted readers, that's enough.
- **Shipping it:**
  1. The migration, a script that records the state before it, a check script, and a reverse migration.
  2. Test locally.
  3. The owner applies it.
  4. Then merge.

## Step 6: The upload path and partial failures

**Principle:** writing to two places will sometimes write to only one. Order the writes so that only the harmless half-finished state can happen.

**Upload the file first, then insert the row.**

| Fails after… | Result | Acceptable? |
|---|---|---|
| Uploading the file | A file with no row | Yes. A clean-up job removes it. |
| Inserting the row first | A row pointing at no file | No: a broken book |

- **Retries are safe:** the file's path comes from the book, so uploading again overwrites the same file.
- **Resumable uploads:** use them above about 6 MB.
- **No server needed:** the page count, the pages with text and the page labels are read in the browser with pdf.js. The SHA-256 comes from `crypto.subtle`.

## Step 7: Reading, caching and hardening the viewer

**Principle:** the fastest download is the one you don't make. Label cached copies so a stale one can't be mistaken for current.

**How a PDF opens:**
1. Look for `book_id + sha256` on the device.
2. If it's there, open it, even offline.
3. If not, download it while signed in, store it, then open it.

- **Labelling:** if the PDF is replaced, its fingerprint changes, so a stale copy can never be shown.
- **Storage:** use the Cache API or OPFS for large files, and call `navigator.storage.persist()`.
- **Harden pdf.js:** this matters.
  - Use version 4.2.67 or later. Earlier versions are open to CVE-2024-4367, where a crafted PDF could run code in the page.
  - Set `isEvalSupported: false` and leave scripting off.
  - Never show a PDF in an `<iframe>` or through a direct link to the file.
- **Load pdf.js only on the Read screen.**

## Step 8: Plan capacity with numbers

**Assume:** 15 readers × 10 PDF books × 6 MB, 2 devices each, and 30 book openings per reader per month.

| Resource | Limit | Expected | Without the device copy |
|---|---|---|---|
| Storage | 1 GB | **900 MB** | the same |
| Downloads | 5 GB a month | **1.8 GB, once** | **2.7 GB every month** |
| File size | 50 MB | Text PDFs are 2–10 MB | Scans are 50–300 MB and fail |

**What this means:**
- Storage is the limit you'll hit first.
- The device copy turns downloads from a monthly cost into a one-time one.
- Decide between a quota of about 60 MB per reader and watching usage closely.

## Step 9: Every file needs an end

**When a book is deleted:**
- **Soft delete (Undo still possible):** keep the file.
- **Permanent delete:** remove the file, then the row.

**When an admin removes a reader:**
- **Database rows:** deleting the reader's account removes them automatically.
- **Files:** not removed. Deleting rows from `storage.objects` with SQL leaves the files themselves behind. Use the Storage API, for example from a function beside `invite-user`.

**Monthly check that files and rows match:**

```sql
select o.name from storage.objects o
where o.bucket_id = 'book-pdfs'
  and not exists (select 1 from book_pdfs p where p.path = o.name);
```

## Step 10: Monitoring without a monitoring system

- **Usage query:** `select sum((metadata->>'size')::bigint) from storage.objects where bucket_id='book-pdfs'`. Check it monthly, and act at 70% of the limit.
- **Supabase Usage page:** downloads and storage.
- **Clear error messages:** with 15 trusted readers, "tell me if it breaks" works as alerting.
- **Targets:**
  - A cached PDF opens in under 1 second.
  - A 10 MB PDF opens in under 10 seconds the first time.
  - Uploads succeed 99% of the time.

## Step 11: Rollout and rollback

**Rollout:**
1. Apply the migration. Nothing visible changes.
2. Ship the app with the reader shown to admins only.
3. Test with:
   - the attacker tests from Step 4
   - a Tamil PDF in the Latha font
   - a 45 MB file
   - an interrupted upload
   - Safari and a phone
4. Turn it on for everyone.

**Rollback, in increasing order of effort:**
1. Turn the flag off.
2. Revert the app.
3. Run the reverse migration.

**Notes are never touched.**

## Step 12: Runbook

| Symptom | Likely cause | Fix |
|---|---|---|
| Upload fails for one reader | Their quota, or the 50 MB limit | Check sizes in `book_pdfs` |
| Upload fails for everyone | The bucket is at 1 GB | Run the usage query; delete leftover files; upgrade the plan |
| A PDF opens blank | Scanned book, or a pdf.js font problem | Check `text_pages`; check the console |
| "Not found" | A row with no file | Run the matching check; add the PDF again |
| The PDF downloads every time | The device copy isn't kept | Check `navigator.storage.persisted()` |

## Takeaways

- **Classify the data first:** that's what makes it fine not to back up PDFs.
- **Put controls where the app can't skip them,** and test them as an attacker would.
- **Order writes so failures leave harmless leftovers.**
- **Do the arithmetic:** storage is the limit; the device copy is a cost control.
- **Make every step undoable.**
- **Monitor at a scale that fits:** a monthly SQL query is enough.
