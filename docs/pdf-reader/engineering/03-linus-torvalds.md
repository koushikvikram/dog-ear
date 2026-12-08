# Linus Torvalds: small, no special cases, don't break users

| | |
|---|---|
| **Perspective** | Linus Torvalds's publicly documented engineering views |
| **Focus** | Starting small, data structures, removing special cases, content addressing, not breaking users |
| **Written** | 2026-12-08 |
| **Requirements** | [00-requirements.md](../00-requirements.md) |

This is written in the style of his published views, without his abrasive tone; the words are mine. Numbered citations point to his own writing. **(my reasoning)** marks my inference.

## Summary

- Start with the smallest useful thing: a PDF on this device, opened at your page, with right-click into Dog-Ear.
- Get the data structure right. A note's page always means the printed page in the book; the PDF adds only an offset. The reader calls existing functions, with no special cases.
- Name files by their content and check them. Don't break existing notes, open tabs or offline queues. For anything that's a guess, warn rather than block.

---

## Step 1: Don't start a big project; start a small one

**Principle:** in a 2004 interview, Torvalds advised against setting out to build a big project. Start with something small and trivial, and never expect it to grow, or you'll overdesign it and overrate how important it is at that stage [1].

**In Dog-Ear:** the smallest useful version:

> Add a PDF to a book on this device, open it at your page, and right-click a word into Dog-Ear.

Uploading, syncing and quotas come later, and only when someone needs the book on a second device.

## Step 2: The data structures come first

**Principle:** his best-known line on design, from 2006: what separates good programmers from bad ones is whether they care more about the code or about the data structures and how they relate [2].

**In Dog-Ear:**

```
book ──1:0..1── pdf { sha256, page_count, page_offset }
note.page   = a printed book page, always (unchanged)
pdf page    = note.page + page_offset
```

- **No new kind of note:** no "PDF note" table, and no stored positions on the page.
- **Store printed pages, never PDF pages:** storing PDF page numbers in notes would mean special cases on every screen **(my reasoning)**.

## Step 3: Good taste means removing the special case

**Principle:** in his 2016 TED talk, he compared two ways of removing an item from a linked list. One needs a special case for the first item; the other writes the code so the first item is just an ordinary case. He called the second one good taste [3].

**In Dog-Ear (my application):**
- **Right-click is just another way in.** It calls the same `addWord`, `saveNote` and `addCharacter` functions as quick capture.
- **A PDF changes nothing about notes.** Books with and without a PDF behave the same.
- **Tamil from the PDF** goes through the same `tamilPdf.js` repair as pasting, with the same toast and Undo.

```js
function actionsFor(text, pdfPage, book) {
  const page = pdfPage - book.pdf.page_offset      // a printed page, same as one typed in
  return {
    lookUp:  () => addWord(text, page),
    note:    () => saveNote({ quote: text, page }),
    person:  () => addCharacter({ name: text, firstPage: page }),
  }
}
```

If the reader seems to need its own versions of these functions, fix the data model instead.

## Step 4: Name the PDF by its content, as git does

**Principle:** git's first README, from 2005, says every object is named by its content, using the SHA-1 hash, and that any object can be checked by hashing it again [4].

**In Dog-Ear:**
- **Store the file at** `{user_id}/{sha256}.pdf`.
- **Each reader stores a given file once,** however many times they add it.
- **Check every copy:** recompute the hash on every read, and fetch the file again if it doesn't match.

```js
async function openPdf(pdf) {
  let bytes = await cache.get(pdf.sha256)
  if (!bytes || await sha256(bytes) !== pdf.sha256) {
    bytes = await download(pdf.path)
    if (await sha256(bytes) !== pdf.sha256) throw new Error('The PDF arrived damaged. Try again.')
    await cache.put(pdf.sha256, bytes)
  }
  return bytes
}
```

Hashing 10 MB with `crypto.subtle` takes a few tens of milliseconds **(my reasoning)**.

## Step 5: Don't break users

**Principle:** from a 2012 kernel thread. If a change breaks the programs people already run, the kernel gets fixed, and keeps getting fixed until nobody uses the old versions. There's no time limit on that promise [5].

**In Dog-Ear (my application):**

| Who | How not to break them |
|---|---|
| Readers' existing notes | `note.page` means the printed page, forever. The migration only adds things. |
| Tabs still open on the old app | The new table and bucket are invisible to them. Apply the migration before shipping the app. |
| The offline database on each device (`offline.js`, version 1) | If you add a store, bump the version with an upgrade that keeps the existing stores. Better still, keep PDFs in separate browser storage. |
| Readers without a PDF | Nothing changes for them |
| The design system's API | Only add to it |

**When notes land on the wrong page,** treat it as an app bug: make the offset easy to correct.

## Step 6: Warn before you block

**Principle:** in a 2017 thread about kernel hardening, he refused patches that kill a process when a new check fires. New checks should report problems first; stronger measures come later, once the normal cases are known to pass. He also said security problems are bugs, and should be treated like any other bug [6].

**In Dog-Ear (my application):**

| Kind of check | Behaviour from day one |
|---|---|
| Checks that protect other readers: the private bucket, the own-folder rule, the 50 MB limit | **Strict.** A reader seeing someone else's PDF is simply wrong. |
| Checks that guess: the page-offset vote, "this looks scanned", the quota per reader, the Tamil repair | **Suggest or warn; never block** |

- **The offset guess** fills in the field, and the reader confirms it.
- **The quota warns** ("80 of 100 MB") and saves anyway. Only the bucket's hard limit refuses a file.

## Step 7: Ship a series of small patches (my reasoning)

Each patch builds and works on its own, so `git bisect` can find the one that broke something. The feature stays switched off until the end.

1. Open a local PDF and draw it (admins only).
2. Right-click → `actionsFor()`.
3. The page offset, as a suggestion the reader can edit.
4. The device copy, with hash checks.
5. A migration that only adds things. The owner applies it, then it's merged.
6. Upload and sync, only once someone needs it.
7. Turn it on.

## Takeaways

- **Data model:** a note's page always means the printed page.
- **No special cases:** the reader calls the existing functions.
- **Content addressing:** files are named and checked by their content.
- **Who must not break:** notes, open tabs, the offline database.
- **Warn before you block:** for anything that's a guess.

## Sources

1. Linus Torvalds, an email interview with Linux Times (2004; some archives say 2002), as excerpted in ["Advice from Linus Torvalds on starting large open source projects: Don't"](https://koldfront.dk/archive/2004/10/25-230115.html), koldfront.dk, 25 October 2004.
2. Linus Torvalds, ["Quote of the week"](https://lwn.net/Articles/193244/), LWN.net, posted 29 July 2006.
3. Linus Torvalds with Chris Anderson, ["The mind behind Linux"](https://www.ted.com/talks/linus_torvalds_the_mind_behind_linux), TED 2016. See also the [Linux Foundation press release](https://www.linuxfoundation.org/press/press-release/linus-torvalds-opens-code-power-session-at-ted2016) and [mkirchner/linked-list-good-taste](https://github.com/mkirchner/linked-list-good-taste).
4. Linus Torvalds, [git's first README](https://github.com/git/git/blob/e83c5163316f89bfbde7d9ab23ca2e25604af290/README), commit `e83c5163`, 7 April 2005.
5. Linus Torvalds, ["Re: OOM changes in Linux 3.7…"](https://lkml.iu.edu/hypermail/linux/kernel/1211.1/02016.html), Linux kernel mailing list, 12 November 2012.
6. Linus Torvalds, ["Re: [GIT PULL] usercopy whitelisting for v4.15-rc1"](https://lkml.iu.edu/hypermail/linux/kernel/1711.2/01701.html), Linux kernel mailing list, 17 November 2017. Coverage: [The Register](https://www.theregister.com/2017/11/20/security_people_are_morons_says_linus_torvalds).
