# Werner Vogels: work backwards, design for cost and failure

| | |
|---|---|
| **Perspective** | Werner Vogels's (Amazon CTO) publicly documented views |
| **Focus** | Working backwards from the reader, cost, trade-offs, interfaces, consistency, failure |
| **Written** | 2026-12-08 |
| **Requirements** | [00-requirements.md](../00-requirements.md) |

Written in the style of his published views; the words are mine. Numbered citations point to sources. **(my reasoning)** marks my inference.

## Summary

- Write the press release and FAQ first. Each answer becomes a requirement.
- Treat cost as a requirement: costs should grow with the number of PDFs, not with how often they're opened. Make the trade-offs explicit, and assume everything fails.
- Choose a consistency model for each kind of data. Fix the interfaces once. Keep failures contained so the reader can never stop notes from saving. Keep a way out to S3.

---

## Step 1: Work backwards: write the press release first

**Principle:** Amazon's Working Backwards process starts from the customer. Write the press release, then the FAQ, then the customer experience, then the user manual, all before building, so everyone shares one clear picture [1].

> **Read your book in Dog-Ear.** Add your own PDF of a book and read it right next to your notes. Right-click any word to look it up, note it, or add a character. Every note lands on the right printed page. Your PDF stays private to you.

| FAQ | Answer | Forces |
|---|---|---|
| Who can see my PDF? | Only you | A private bucket and access rules for each reader's folder |
| Can I read it on my phone too? | Yes, after it syncs once | Storage plus a copy on the device |
| What if I'm offline? | Books you've opened before work | The device copy |
| Will notes land on the right page? | Yes; check the page match once | The page offset and a field to correct it |
| What if my PDF is a scan? | You can read it, not select words yet | A check for "pictures of text"; no OCR |
| Is there a size limit? | 50 MB per book | The bucket limit |

## Step 2: Cost is a requirement

**Principle:** the Frugal Architect laws treat cost like availability and security, from the start. Costs should line up with what actually drives the business [2].

**In Dog-Ear (my application):** costs should grow with the number of PDFs, not with how often they're opened.

| What drives cost | Grows with | Control |
|---|---|---|
| Storage (1 GB free) | Number of PDFs | 50 MB per file; an optional quota per reader |
| Downloads (about 5 GB a month free) | Openings, if nothing is cached | The device copy |
| Database writes | Page turns | Save the reading position at most every 10 s, and when the page is hidden |

**Budget:** stay on the free plan for 15 readers; review if storage passes about 700 MB.

## Step 3: Architecture is trade-offs, and everything fails

**Principle:** the third Frugal Architect law says you trade cost, resilience and performance against each other, and pick the balance you can afford. The same page reminds you that everything fails, all the time [2].

| Trade-off | Choice | Why |
|---|---|---|
| Durability vs cost | **No backups of PDFs** | The reader owns the original; the notes are what can't be replaced |
| Storage vs downloads | **Keep a copy on each device** | Uses the reader's storage, not the download quota |
| Freshness vs working offline | **Let the reading position lag** | See Step 7 |
| Features vs shipping | **No OCR, sharing or annotations** | Nobody asked for them in the FAQ |

## Step 4: Building blocks, not frameworks

**Principle:** offer small building blocks that combine, not one framework that does everything, and launch with only a few features [3].

**In Dog-Ear (my application):** a bucket, a table, an access rule, pdf.js, and the existing `addWord` / `saveNote` / `addCharacter`. No hosted viewer or PDF service. Each part can be replaced on its own.

## Step 5: Interfaces are forever

**Principle:** once people build on an interface, changing it is practically impossible, so you get one chance to design it [3].

| Interface (my application) | Decide once |
|---|---|
| File path | `{user_id}/{sha256}.pdf`, with the hash in lowercase hex |
| `note.page` | Always the printed page |
| `page_offset` | Book page 1 = PDF page `1 + page_offset` |
| `book_pdfs` columns | Only ever add |
| Design-system exports | Only ever add |

## Step 6: Evolvable systems, with a way out

**Principle:** architecture has to keep changing as you grow, and new parts must go in without taking the service down [3].

- **One storage module:** all storage goes through a single `pdfStore` module (`get`, `put`, `remove`) **(my reasoning)**.
- **A way out:** Supabase Storage speaks the S3 protocol [4]. If the free plan is outgrown, moving to S3 or R2 means copying files and re-pointing `pdfStore`. The file paths and the table stay the same.

## Step 7: A consistency model for each kind of data

**Principle:** "Eventually Consistent" defines several consistency models [5]:
- **Eventual:** with no new updates, every read eventually returns the last value. The gap before then is the inconsistency window.
- **Read-your-writes:** after you change something, you always see your change.
- **Session:** read-your-writes within one session.
- **Monotonic reads:** you never see an older value after a newer one.

Many applications can live with slightly stale data; the designer decides which ones can [5].

| Data (my application) | Model | How |
|---|---|---|
| The PDF file | Never changes, so consistency is free | Named by its hash |
| Reading position | Read-your-writes on each device; eventual across devices | Saved on the device first, synced in the background; the latest timestamp wins |
| Page offset | Read-your-writes | Saved immediately |
| Notes | Unchanged | Existing behaviour |

**What the window looks like:** the phone may still show p. 140 a minute after you read p. 142 on the laptop. When the newer position arrives, offer "Continue at p. 142 (from your other device)".

## Step 8: Expect failure, and contain it

**Principle:** everything fails eventually. Design for it, and limit how much each failure takes down with it [3].

| Failure | Response |
|---|---|
| Upload interrupted | Resumable uploads. Supabase also supports multipart uploads through S3 [4]. |
| Download corrupted | Check the hash and fetch again |
| The browser clears the device copy | Download it again |
| Offline | Use the device copy; queue reading-position updates |
| Supabase unreachable or paused | The reader works from the device copy; notes use the existing offline queue |
| pdf.js crashes | An error boundary around the reader. **Notes keep working.** |

**Rule (my reasoning):** nothing in the reader can stop a note from saving.

## Step 9: Security from the start; encryption by default

**Principle:** build security in from the start, not bolted on at the end, and encrypt by default [3].

- **In the first migration:** a private bucket, the own-folder rule, PDF-only uploads and the size limit.
- **In transit:** HTTPS everywhere. Check Supabase's current security docs for encryption at rest.
- **Encrypt in the browser before upload? (my reasoning)** Possible, but the key has to live somewhere. Stored in Supabase, it gains nothing; as a passphrase, readers forget it. **Not now**: record that as a deliberate trade-off.

## Step 10: Know what it costs; unobserved systems have unknown costs

**Principle:** know your real resource usage; S3 learned that request counts mattered as much as storage. Unobserved systems have unknown costs. Cost-aware systems have controls, grouped by how critical each part is [2], [3].

- **Admin page:** PDF storage against 1 GB, the largest files, and the total per reader. One SQL query on `storage.objects`.
- **Monthly:** downloads and request counts on the Supabase Usage page.
- **Tiers (my application):**
  - Notes are essential and never limited.
  - Reading the device copy is always on.
  - Upload and sync can be switched off while readers keep reading their cached books.

## Step 11: Automate, and run what you build

**Principle:** automate operations; if you still have to log in to a server by hand, there's more to automate [3].

- **In the migration:** create the bucket and its access rules there, never by clicking in the dashboard.
- **As scripts in `supabase/tests/`:** the migration checks, the leftover-file check and the usage report.
- **"You build it, you run it"** is widely attributed to his 2006 ACM Queue interview with Jim Gray [6]. I couldn't open that page to check it. It fits Dog-Ear either way: keep the runbook next to the code.

## Step 12: Optimise in steps; question assumptions

**Principle:** keep revisiting systems after they launch, and keep questioning what past success has led you to assume [2].

**After a month, check:**
- the average PDF size, and how many are scans
- whether anyone reads on two devices (if not, device-only may be simpler and free)
- downloads against the quota
- storage against 1 GB, which decides paid plan vs R2

## Takeaways

- **The FAQ is the requirements.**
- **Cost is designed in.**
- **A consistency model for each kind of data.**
- **Contained failures:** the reader never blocks notes.
- **A way out through S3.**

## Sources

1. Werner Vogels, ["Working Backwards"](https://www.allthingsdistributed.com/2006/11/working_backwards.html), All Things Distributed, 1 November 2006.
2. Werner Vogels, [The Frugal Architect](https://thefrugalarchitect.com/): [the laws](https://thefrugalarchitect.com/laws/).
3. Werner Vogels, ["10 Lessons from 10 Years of Amazon Web Services"](https://www.allthingsdistributed.com/2016/03/10-lessons-from-10-years-of-aws.html), All Things Distributed, 11 March 2016.
4. Supabase, ["Supabase Storage: now supports the S3 protocol"](https://supabase.com/blog/s3-compatible-storage), 18 April 2024. [S3 compatibility docs](https://supabase.com/docs/guides/storage/s3/compatibility).
5. Werner Vogels, ["Eventually Consistent – Revisited"](https://www.allthingsdistributed.com/2008/12/eventually_consistent.html), All Things Distributed, 23 December 2008.
6. ["A Conversation with Werner Vogels"](https://queue.acm.org/detail.cfm?id=1142065), ACM Queue, 2006, interviewed by Jim Gray. **Not read** (access blocked), so the attribution is unverified.
