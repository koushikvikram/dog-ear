# Martin Kleppmann: local-first

| | |
|---|---|
| **Perspective** | Martin Kleppmann and co-authors' "local-first software" ideals |
| **Focus** | Which copy is the main one, ownership, offline, longevity, export |
| **Written** | 2026-12-08 |
| **Requirements** | [00-requirements.md](../00-requirements.md) |

Written in the style of the paper's published views; the words are mine. Citations point to [K1]. **(my reasoning)** marks my inference.

## Summary

- The reader's PDF is already on their disk. Make the copy on the device the main one, and the cloud copy an optional extra for reaching other devices.
- Score the design against the seven ideals. Sync is a switch on each book, and encryption can come later.
- One reader per book means the latest write can win; CRDTs aren't needed. Add "Export this book" so readers keep what they wrote.

---

## Step 1: Decide which copy is the main one

**Principle:** in cloud apps, the server's copy is the main one and the device's copy is a cache that defers to it. Local-first software swaps the roles: the copy on the device is the main one, and servers keep secondary copies to help with multiple devices [K1, §2]. The paper's comparison scores backend-as-a-service apps (the category Supabase falls into) poorly on longevity, privacy and user control [K1, Table 1].

**In Dog-Ear:** the reader already has the PDF on disk. The [SRE](01-principal-sre.md) and [Vogels](04-werner-vogels.md) plans make the cloud copy the main one. This plan makes the **device copy the main one**, with an optional cloud copy. Notes are unchanged; this is only about the PDF.

## Step 2: Score the design against the seven ideals

The seven ideals are from [K1, §2.1–2.7].

| Ideal | Cloud-first plan | Local-first plan |
|---|---|---|
| 1. Fast: no waiting on a server | The first open waits for a download | Opens from the disk at once |
| 2. Multiple devices | Yes | If the reader turns on sync for that book |
| 3. Works offline | After the first download | Always, on the device that added it |
| 4. Collaboration | Not needed: one reader per book | Not needed |
| 5. Longevity | Depends on Supabase and Dog-Ear surviving | The file is on the reader's disk |
| 6. Private by default | Private bucket, but Supabase can read the file | Stays on the device unless synced; can be encrypted end to end |
| 7. The user stays in control | Dog-Ear's limits apply | The reader keeps their own file |

## Step 3: Make the cloud copy optional

1. **Add a PDF:** it's saved to the browser's private file storage (OPFS), named by its hash. **No upload.**
2. **Sync is a switch on each book:** "Also read this on my other devices" uploads it. The device copy stays the main one.
3. **End-to-end encryption, later and optional:** servers can hold encrypted copies they can't read [K1, §2.6].
   - **The hard part is sharing the key between devices (my reasoning):** a passphrase, or a key shown once as a QR code. Not for the first version.

**Effect on infrastructure:** for readers who never turn on sync, the bucket, the quotas and download costs don't apply. Supabase only has to cover the books people choose to sync.

## Step 4: A small conflict policy for the little data that changes

**Principle:** the paper looks at conflicts when several people edit at once [K1, §2.4]. It proposes CRDTs, data structures that merge everyone's edits automatically, as a foundation for local-first apps [K1, abstract].

**In Dog-Ear (my reasoning):**
- **Only one person writes a book's PDF data:** the reader, on their own devices. The only values that change are the reading position and the page offset.
- **The latest timestamp wins for each value.** CRDTs would be overkill.
- **Revisit if** Dog-Ear ever adds shared books.

## Step 5: Let readers leave with their data

**Principle:** your work should stay usable long after the company behind the software is gone [K1, §2.5]. A good starting point is exporting to widely supported formats [K1, §3.1.1]. The paper lists PDF among the formats likely to stay readable for centuries [K1, §2.5].

**In Dog-Ear: "Export this book"** downloads a zip:
- `notes.md`, with printed page numbers
- `lexicon.csv` and `characters.json`
- the page offset, so the notes still line up with the reader's own PDF

**Why it matters (my reasoning):** if Dog-Ear or its Supabase project disappears, readers keep what they wrote. Today their notes exist only in Dog-Ear's database.

## Step 6: Say plainly who's responsible for what

**Principle:** ownership brings responsibility, such as backups. For work that matters to them, many people will accept that in return for control [K1, §2.7].

**On the add screen:** "Your PDF stays on this device. Keep your original. Turn on sync to read it on other devices."

## Takeaways

- **The device copy is the main one;** cloud sync is an option on each book.
- **The seven ideals as a checklist.**
- **The latest write wins;** CRDTs only if books are ever shared.
- **"Export this book."**
- **Be honest about responsibility.**

## Sources

- **[K1]** Martin Kleppmann, Adam Wiggins, Peter van Hardenberg and Mark McGranaghan, ["Local-First Software: You Own Your Data, in spite of the Cloud"](https://martin.kleppmann.com/papers/local-first.pdf), Onward! '19, Athens, October 2019, [doi:10.1145/3359591.3359737](https://doi.org/10.1145/3359591.3359737). Also an [Ink & Switch essay](https://www.inkandswitch.com/local-first/).
