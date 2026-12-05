# RFC 0003: Notes instead of highlights

| | |
|---|---|
| **Status** | Draft |
| **Created** | 2026-12-04 |
| **Last updated** | 2026-12-04 |
| **Estimate** | About 2½–3 days of focused work |
| **Depends on** | Nothing. Should land before RFC 0001 or 0002 are built, since both name the highlight tables. |
| **Reviews** | [UX review](#ux-review-2026-12-04-claude-as-ux-reviewer), 2026-12-04: accept with changes, 15 comments open<br>[Engineering review](#engineering-review-2026-12-04-claude-as-principal-full-stack-engineer), 2026-12-04: accept with changes, 15 comments open (E1–E5 blocking)<br>[Triage](#triage-2026-12-04): the order to address both reviews |

## Contents

1. [Summary](#summary)
2. [Motivation](#motivation)
3. [Goals](#goals)
4. [Non-goals](#non-goals)
5. [How things work today](#how-things-work-today)
6. [Proposed design](#proposed-design)
   1. [What gets renamed](#1-what-gets-renamed)
   2. [The migration](#2-the-migration)
   3. [Notes without a page](#3-notes-without-a-page)
   4. [Character note cards](#4-character-note-cards)
   5. [Offline queue](#5-offline-queue)
   6. [Design system](#6-design-system)
   7. [Copy and docs](#7-copy-and-docs)
7. [Security and privacy](#security-and-privacy)
8. [Alternatives considered](#alternatives-considered)
9. [Effort](#effort)
10. [Rollout](#rollout)
11. [Open questions](#open-questions)
12. [Review comments](#review-comments)
    - [Triage: the order to address them](#triage-2026-12-04)
    - [UX review (2026-12-04, Claude as UX reviewer)](#ux-review-2026-12-04-claude-as-ux-reviewer)
    - [Engineering review (2026-12-04, Claude as Principal Full Stack Engineer)](#engineering-review-2026-12-04-claude-as-principal-full-stack-engineer)

## Summary

Rename Highlights to **Notes** throughout the app, the database and the design system. Make the **page number optional**, so a note can be about the whole book: a character, the story, a theory. Add a choice of **sort order**: by page, for finding a quote again, or by date written, for seeing how a theory changed.

## Motivation

Dog-Ear is for physical books. With a physical book you mark text with a pen or a dog-ear, not with the app. What the app records is your thought about the book, optionally with a quote. The data model already says so: a highlight needs only a thought or a quote, and the quote is optional. But the name "highlight" says the opposite. It suggests every entry starts from a passage on a page.

That mismatch showed up in real use:

- **Short stories.** While reading the books in a collection of short stories, the reader didn't want to highlight anything. They wanted to write observations about the central character and the story as a whole. "Highlight" didn't fit, and the required page number got in the way.
- **What people write depends on the book.** Quotes are useful in a long book. In a short one, the reader's own thoughts matter more.
- **The page is a nuisance for whole-book thoughts.** For notes about a character, a chapter or the story, there is no single page, so the reader has to make one up or not write the note.
- **How notes get used.** The reader goes back to their entries to find a quote again, follow a character, and see how a theory changed. The first two work today. The third has no support, because the list can't be read in the order the entries were written.

## Goals

- The feature is called Notes everywhere a person sees it: tabs, buttons, empty states, the book card, the landing page and the export.
- The database uses the same word. The tables, columns, functions and export keys say `note`, so nobody reading the schema has to remember that "highlight means note".
- A note can be saved without a page. It then reads "Whole book" wherever a page number would show.
- The page field stays visible on every form, labelled optional. It isn't hidden behind a toggle.
- Notes can be listed by page or by date written, on both desktop and phone.
- No note, label or character tag is lost, including notes waiting in the offline queue.

## Non-goals

- **Chapters.** Dog-Ear has no idea what a chapter is. Readers can write "Ch. 4" in a note or use a label. Revisit if that turns into a habit.
- **Linking notes to each other** (for example, "this replaces my earlier theory"). Sorting by date covers most of the need. Revisit if it doesn't.
- **Notes shared across a collection.** The motivating collection doesn't share characters between books, so notes stay per book.
- **Merging character note cards into notes.** See [Character note cards](#4-character-note-cards) and open question 1.
- **Longer, formatted notes** (headings, lists, markdown). A note stays plain text.

## How things work today

- **Schema** ([`20260101000000_schema.sql`](../../supabase/migrations/20260101000000_schema.sql)):
  - `highlights (id, book_id, page int not null check (page > 0), quote, note, label_id, created_at)`, with a check that `quote` or `note` is non-empty;
  - `highlight_labels (id, book_id, name, color_index, sort)`, seeded with Clue, Quote, Question and Theme by the `seed_labels()` trigger on `books`;
  - `highlight_characters (highlight_id, character_id)`;
  - indexes `highlights (book_id, page)`, `highlight_labels (book_id)` and `highlight_characters (character_id)`.
- **Security** ([`20260101000100_rls.sql`](../../supabase/migrations/20260101000100_rls.sql)): the policies `own_labels`, `own_highlights` and `own_hl_chars`, the last of which checks the parent highlight's book.
- **Functions:**
  - `library_books()` returns `last_highlight_at` and `hl`;
  - `export_my_data()` returns a top-level array of books, each with `labels` and `highlights`, and each highlight has `character_ids`.

  Both were last redefined in [`20261203000000_collections.sql`](../../supabase/migrations/20261203000000_collections.sql). `seed_labels()` inserts into `highlight_labels`.
- **Characters** also hold notes of their own:
  - `characters.note_cards` (jsonb `[{ id, text, page }]`), where `page` is already optional;
  - a leftover `characters.notes` text column. The note-cards migration emptied it but kept it "for older app versions".

  In the character drawer, the cards appear under a **Notes** heading, above a **Highlights** section listing the highlights that tag that character.
- **App:**
  - [`Highlights.jsx`](../../src/components/Highlights.jsx) holds quick capture, the list, the form and labels.
  - [`useBookData.js`](../../src/pages/useBookData.js) loads and writes highlights, labels and tags.
  - [`offline.js`](../../src/offline.js) queues rows in IndexedDB as `{ id, row, charIds }`, where `row` has a `note` field.
  - Desktop lists highlights by page. Phone lists them newest first. Neither can switch.
- **Design system:**
  - `HighlightRow` (desktop) and `HighlightCard` (phone) both require `page`;
  - `BookCard` takes `lastHighlight`;
  - the icons `highlight` and `highlight-tab`;
  - token comments mention highlights and "Highlight-label" swatches.
  - A component named `Note` already exists. It is the muted helper line in drawer lists, used three times.

## Proposed design

The SQL below is a sketch written against the current schema. It has not been run. Test it on a copy of the database (`npx supabase start` with the migrations applied, plus some seeded highlights, labels, tags and a queued offline row) before building.

### 1. What gets renamed

Everything, in one release. Half a rename is worse than none.

| Today | After |
|---|---|
| table `highlights` | `notes` |
| column `highlights.note` | `notes.body`, so the table has no column with its own name |
| table `highlight_labels` | `note_labels` |
| table `highlight_characters`, column `highlight_id` | `note_characters`, column `note_id` |
| policies `own_highlights`, `own_hl_chars`, `own_labels` | `own_notes`, `own_note_characters`, `own_note_labels` |
| indexes and constraints named `highlights_*` / `highlight_*` | `notes_*` / `note_*` |
| `library_books()` columns `last_highlight_at`, `hl` | `last_note_at`, `notes` |
| export keys `highlights`, `note` inside each one | `notes`, `body` |
| column `characters.notes` (empty) | dropped, so `notes` means only the table (see §4) |
| `Highlights.jsx`, `addHighlight`, `insertHighlight`, `TaggedHighlights`, `onOpenHighlight`… | `Notes.jsx`, `addNote`, `insertNote`, `TaggedNotes`, `onOpenNote`… |
| `HighlightRow`, `HighlightCard`, `BookCard` prop `lastHighlight`, icons `highlight` / `highlight-tab` | `NoteRow`, `NoteCard`, `lastNote`, icons `note` / `note-tab` (same drawings) |
| design-system `Note` (helper line) | `HelperText`, so it stops clashing with `NoteRow` and `NoteCard` |
| UI copy: "Highlights", "Save highlight", "Highlight labels", "Last highlight…", "No highlights yet"… | "Notes", "Save note", "Note labels", "Last note…", "No notes yet"… |

The tab icon stays the same pencil, which already reads as "note".

### 2. The migration

One file, `supabase/migrations/2026120X000000_notes.sql`, in one transaction. Applied to the same project, `setup.sql` gets the equivalent final-state definitions.

```sql
-- Highlights become notes: same rows, honest names, and the page becomes optional.
begin;

-- Tables and columns. Postgres renames in place: rows, foreign keys, indexes, check constraints,
-- triggers and RLS policies are attached by internal id and follow the rename.
alter table highlights rename to notes;
alter table notes rename column note to body;
alter table highlight_labels rename to note_labels;
alter table highlight_characters rename to note_characters;
alter table note_characters rename column highlight_id to note_id;

-- Names that still say highlight (indexes and constraints keep their old names on a table rename).
alter index highlights_pkey rename to notes_pkey;
alter index highlights_book_id_page_idx rename to notes_book_id_page_idx;
alter index highlight_labels_pkey rename to note_labels_pkey;
alter index highlight_labels_book_id_idx rename to note_labels_book_id_idx;
alter index highlight_characters_pkey rename to note_characters_pkey;
alter index highlight_characters_character_id_idx rename to note_characters_character_id_idx;
-- …and likewise each constraint, e.g.:
alter table notes rename constraint highlights_book_id_fkey to notes_book_id_fkey;
-- (list them with: select conname from pg_constraint where conname like 'highlight%';)

alter policy own_highlights on notes rename to own_notes;
alter policy own_hl_chars on note_characters rename to own_note_characters;
alter policy own_labels on note_labels rename to own_note_labels;

-- The page becomes optional; a page that is given is still 1 or more (the old check already allows null).
alter table notes alter column page drop not null;

-- The character's leftover notes column: anything an older app wrote since the note-cards
-- migration becomes a card again, then the column goes.
update characters
set note_cards = note_cards || jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'text', trim(notes), 'page', null))
where coalesce(trim(notes), '') <> '';
alter table characters drop column notes;

-- Function bodies are stored as text and looked up when they run, so every function that names
-- the old tables must be recreated here or it fails on its next call.
create or replace function seed_labels() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  insert into note_labels (book_id, name, color_index, sort)
  values (new.id, 'Clue', 0, 0), (new.id, 'Quote', 1, 1), (new.id, 'Question', 2, 2), (new.id, 'Theme', 3, 3);
  return new;
end $$;

drop function if exists library_books();   -- its return columns change
create function library_books()
returns table (id uuid, title text, author text, status text, color text, last_opened_at timestamptz,
               last_note_at timestamptz, chars bigint, ties bigint, notes bigint, words bigint, collection_ids uuid[])
language sql stable security invoker as $$
  select b.id, b.title, b.author, b.status, b.color, b.last_opened_at,
    (select max(created_at) from notes where book_id = b.id),
    (select count(*) from characters where book_id = b.id),
    (select count(*) from ties where book_id = b.id),
    (select count(*) from notes where book_id = b.id),
    (select count(*) from words where book_id = b.id),
    (select coalesce(array_agg(bc.collection_id order by bc.added_at), '{}') from book_collections bc where bc.book_id = b.id)
  from books b where b.deleted_at is null order by b.last_opened_at desc
$$;

-- The export now says what it is: { format, exported_at, books: [...] }.
create or replace function export_my_data() returns jsonb
language sql stable security invoker as $$
  select jsonb_build_object('format', 2, 'exported_at', now(), 'books', coalesce(jsonb_agg(to_jsonb(b) || jsonb_build_object(
    'collections', (select coalesce(jsonb_agg(c.name order by c.sort, c.name), '[]')
                    from book_collections bc join collections c on c.id = bc.collection_id where bc.book_id = b.id),
    'tie_types',  (select coalesce(jsonb_agg(t), '[]') from tie_types t where t.book_id = b.id),
    'characters', (select coalesce(jsonb_agg(c), '[]') from characters c where c.book_id = b.id),
    'ties',       (select coalesce(jsonb_agg(x), '[]') from ties x where x.book_id = b.id),
    'words',      (select coalesce(jsonb_agg(w), '[]') from words w where w.book_id = b.id),
    'labels',     (select coalesce(jsonb_agg(l), '[]') from note_labels l where l.book_id = b.id),
    'notes',      (select coalesce(jsonb_agg(to_jsonb(n) || jsonb_build_object('character_ids',
                    (select coalesce(jsonb_agg(nc.character_id), '[]') from note_characters nc
                     where nc.note_id = n.id))), '[]') from notes n where n.book_id = b.id)
  )), '[]'))
  from books b where b.deleted_at is null
$$;

notify pgrst, 'reload schema';   -- let the API see the new names at once
commit;
```

Checks to run on the test copy before applying it for real:

- Row counts in `notes`, `note_labels` and `note_characters` match the old tables.
- `select proname from pg_proc where prosrc ilike '%highlight%'` returns nothing.
- `select conname from pg_constraint where conname like 'highlight%'` returns nothing, and the same goes for `pg_indexes`.
- RLS still holds: README §3.6's second-account test can't see the first account's notes, labels or tags.
- A new book still gets its four labels.

### 3. Notes without a page

**Form (quick capture, desktop drawer, phone sheet).**

- The page field stays where it is, labelled **Page (optional)**, with the placeholder "Whole book".
- The validation message "Add the page number first." goes away. Saving needs only a thought or a quote, as now. A page that is entered must be 1 or more.
- Quick capture keeps the last page between saves, as now. An empty page stays empty.
- The desktop hint reads: "Leave the page empty for a note about the whole book. Press Enter to save, or Shift+Enter for a new line."
- On desktop, the main field is labelled "Your note", replacing "Your thought". The quote stays behind "+ Add quote".

**Lists.**

- A sort control above the list offers **By page** and **Newest first**. Each book remembers its choice on this device. Defaults: by page on desktop, newest first on phone, which match today's behaviour.
- **By page:** notes without a page come first, under a "Whole book" divider, newest first among themselves. Then come notes with a page, in page order.
- **Newest first:** every note shows the date it was written ("4 Dec", or "4 Dec 2025" from another year), and a note without a page shows "Whole book" where its page would be. This order is how you watch a theory change.
- The desktop label filter chips work in both orders.

**Character drawer.** The notes that tag a character are listed by page, with notes about the whole book first, the same way as the main list.

### 4. Character note cards

Characters already have notes: the **Notes** cards in the character drawer, short texts with an optional page, in an order the reader drags. After the rename, the drawer would show two sections both called Notes, holding different things.

**Proposed for this RFC:** keep the cards as they are, and rename only the drawer's second section, from "Highlights" to **Tagged in notes**. Its empty state reads: "No notes tag Thi Ja yet. Choose Thi Ja under Who is in it? when you save a note and it shows up here." The cards keep the "Notes" heading, since they are the character's own notes. The section below is the book's notes that mention them.

**Why not merge the two now?** A card would become a note tagged with one character. That gives one place to search, and the cards would get labels and dates. But the cards have a manual order that notes don't have, they are written from the character drawer rather than from quick capture, and merging them is a data migration with its own design questions. That is a separate RFC, and only if having two places turns out to be confusing in practice (open question 1).

### 5. Offline queue

Rows already queued in IndexedDB look like `{ id, row: { id, book_id, page, quote, note, label_id, created_at }, charIds }`. After the release:

- `insertNote` upserts into `notes` and `note_characters`.
- Before sending, `flush` maps an old-shape row (one that has `note` and no `body`) to the new shape. Nothing in IndexedDB has to be rewritten, and the database version stays at 1.
- New queued rows are written in the new shape.

### 6. Design system

To be changed in the Dog-Ear Design System artifact first, then copied into `src/design-system/` and `docs/design_system.zip`, as for collections:

- `HighlightRow` becomes `NoteRow`, and `HighlightCard` becomes `NoteCard`. In both:
  - `page` becomes optional, and the text "Whole book" replaces it when it's empty;
  - a new optional `date` prop is shown in the meta line, used by "Newest first";
  - `note` becomes `body`.
- `BookCard`'s `lastHighlight` becomes `lastNote`.
- The icons `highlight` and `highlight-tab` become `note` and `note-tab`, with the same drawings.
- `Note` becomes `HelperText`.
- New: a small sort control. This could be the existing `SegmentedControl` at its small size, if it fits. Otherwise it's a new pattern.
- Token comments: "Highlight-label swatch" becomes "Note-label swatch", "Quote in the desktop highlight list" becomes "…note list", and so on.
- The api/ cards and the manifest in the zip are regenerated.

### 7. Copy and docs

- **Landing page:** the feature tile reads "**Notes**: page, quote and thought, or a thought about the whole book; typed or dictated." The intro line ends "…and keep notes by page number or by voice."
- **Library:** the intro reads "…words, characters, ties and notes", the delete dialog says "{n} notes", and the book switcher's detail line uses the same wording.
- **README:** the opening paragraph, §1's file list (`components/ Notes`, `offline.js` "notes captured with no signal") and the table names in §3.
- **RFC 0001 and RFC 0002** both name `highlights` in their sketches. Each gets a one-line note at the top pointing here. Their SQL is updated when they are picked up, not now. RFC 0002's "camera highlights" stays as it is until it's revised.

## Security and privacy

- No policy changes meaning. The renames keep every policy attached to its table, and the policies' conditions are untouched.
- Function security is unchanged: `library_books` and `export_my_data` stay `security invoker`, and `seed_labels` stays `security definer` with a fixed `search_path`, as today.
- Dropping `characters.notes` loses nothing. Any text left in it becomes a card first, in the same transaction.
- The export now carries `format: 2`, so anyone holding old and new exports can tell them apart. Old exports are a top-level array with `highlights`; new ones are an object with `books[].notes`.

## Alternatives considered

| Alternative | Why not |
|---|---|
| Rename only in the UI, keep `highlights` in the database | Leaves a permanent translation layer for anyone reading the schema: queries, migrations, exports and future RFCs. Every future feature makes the rename more expensive. Today the schema has one reader and nothing built on it, so this is the cheapest moment there will be. |
| Two features: Highlights (page and quote required) and Notes (free) | Two lists, two forms, two sets of labels and two places to search. Readers already use both styles, choosing by book, so one kind of note with an optional quote and page fits how it's used. |
| Hide the page behind "+ Add page" | Less visible, so readers of long books would forget it. It was considered and declined: the field stays visible and says it is optional. |
| Keep a `highlights` view over `notes` for a week, for tabs left open on the old version | Saves go through upserts with conflict targets, which would have to work through a view with a renamed column via the API. That is testable, but it's real work to protect a short window for a handful of invited readers. The rollout below handles that window instead. |
| Rename the tables in several releases (add a new table, copy rows, switch, drop) | That's the safe way when many clients run old versions for weeks. Here the site and database deploy minutes apart, so one transaction is simpler and leaves nothing half-done. |

## Effort

| Part | Estimate |
|---|---|
| Migration, `setup.sql`, test copy with seeded data and the checks above | Half a day |
| Data layer: `useBookData`, `offline.js` (including the old-row mapping), Library and switcher counts, export | Half a day |
| Notes screen: optional page in three forms, sort control and dates, Whole book divider, character drawer section | 1 day |
| Design system: renames, optional page, `date`, sort control, artifact, zip regenerated | Half a day |
| Copy, README, RFC notes, mock backend updated, check on desktop and phone | Half a day |
| **Total** | **About 2½–3 days** |

## Rollout

1. **Build and test against the test copy** first, including a highlight queued offline with the old app, then flushed by the new one.
2. **Pick a quiet moment.** Warn invited readers, if any are active, that the app will update and that they should reload.
3. **Apply the migration**, then merge to `main` right away. The site deploys in a minute or two.
4. **While the site is deploying**, the old site talks to the new database:
   - the book list shows missing counts;
   - a save shows "Could not save the highlight. Try again in a moment." The note stays in the form, so nothing is lost silently;
   - rows already in the offline queue fail with a "table not found" error, which is neither a network nor a sign-in error, so they stay queued and the new site sends them.

   Reloading after the deploy fixes all three.
5. **After deploy:**
   - check that the Library counts are right;
   - check that a note can be saved with a page and without one;
   - check that the export downloads with `format: 2`;
   - check that a new book gets its four labels.
6. Mark this RFC Implemented with the pull request linked, and add the pointer notes to RFC 0001 and 0002.

## Open questions

1. **Character note cards and notes.** Keep both (this RFC), or plan a follow-up that turns cards into notes tagged with one character? Proposal: keep both for now, and revisit after a few weeks of use if "where did I write that about Thi Ja?" turns into a real problem.
2. **The default "Quote" label.** With quotes now a field of every note, is a label called Quote still useful for new books? Proposal: keep the four defaults, since readers can rename them and existing books are untouched, and revisit with open question 1.
3. **Remembering the sort choice.** Per book on this device (proposed), or one choice for all books?
4. **Pageless notes in the page order.** First, under "Whole book" (proposed), or last?

## Review comments

### Triage (2026-12-04)

The order for working through both reviews: UX comments 1–15 and engineering comments E1–E15. The comments are ranked by three questions, in this order:

1. Does it change the *shape* of the plan, so that other comments depend on how it's settled?
2. Does it block acceptance?
3. Does it touch the same section as another comment, so they're cheaper to fix together?

**Quickest way forward:** the author decides E3, UX 3, UX 4 and UX 5 (step 1), plus UX 6, UX 9 and UX 11 (step 3). Everything else can then be resolved in one rewrite, with each comment's status updated.

#### Step 1: decisions that shape everything else

Settle these before rewriting anything, because the other comments slot in around them.

| # | Comment | Why first | Author's decision? |
|---|---|---|---|
| [E3](#e3) | Split into PR A (rename only) and PR B (features) | Decides which release every other change goes in, and rewrites §2, Effort and Rollout. | Yes: approve the split |
| [UX 3](#ux-3) | Character drawer: two "Notes" sections | It's the motivating use case. The answer changes §4, the rename table and the design system. | Yes: rename the cards? Add "+ Add note about Thi Ja"? |
| [UX 4](#ux-4) | "Who is in it?" → "Who is it about?" | Wording used across the forms, the drawer and the copy. Decide it alongside UX 3. | Yes, quick |
| [UX 5](#ux-5) | "Whole book" → "No page" | Wording again, and it decides the design-system treatment UX 2 needs. | Yes, quick |
| [E2](#e2) | Expand then contract for `characters.notes` | Decides what goes in PR A (stop writing the column) and what goes later (drop it). | No, it follows from E3 |

#### Step 2: fixes needed before acceptance

Mostly correctness and safety. They need little judgment once step 1 is settled.

| # | Comment | Where | Notes |
|---|---|---|---|
| [E1](#e1) | Offline notes would show blank | §5 | A real bug in the design. Convert old rows in `queued()`. |
| [UX 1](#ux-1) | Remembered page attaches the wrong page | §3 Form | The most likely mistake a reader will make. Needs a clear button and a "Saved on p. 42" confirmation. |
| [UX 2](#ux-2) | Page field too narrow; no design for a missing page | §3, §6 | Depends on UX 5's wording. |
| [E4](#e4) | Rollback plan and backup | Rollout | Write the reverse migration and add a backup step. |
| [E5](#e5) | Write the checks down as a SQL script | §2, Effort | Without it, "verified" just means "looked at". |
| [E6](#e6), [E7](#e7), [E8](#e8) | Rename names with code, explicit `grant`, transaction behaviour | §2 | Not blocking, but they rewrite the same SQL as E3 and E5, so do them in the same pass. |
| [E9](#e9), [E10](#e10) | Real deploy window (about 10 min), README §2.2 and `setup.sql` | Rollout, §7, Effort | Same reason: these sections are being rewritten for E3 anyway. |

#### Step 3: making date sorting useful for following a theory (PR B)

These belong together, because each only half-works without the others. They don't block acceptance, but they decide whether PR B delivers what the Motivation section promises.

| # | Comment | Notes |
|---|---|---|
| [UX 6](#ux-6) | Oldest-first option for date order | Author's decision: a direction toggle, or "By date" with oldest first? |
| [UX 7](#ux-7) | Show dates all the time | Small change to the design system. |
| [E11](#e11) | Add `updated_at` | Cheap in PR B, and makes UX 7 and UX 15 better. |
| [UX 8](#ux-8) | Drawer follows the sort choice; phone label filter as a known gap | The drawer part is small. The phone filter goes under Non-goals. |
| [UX 11](#ux-11) | Sort choice per book, always visible | Answers open question 3. Author's decision. |
| [UX 9](#ux-9) | "Theory" replaces "Quote" as a default label | Answers open question 2. Author's decision. The cheapest theory-tracking feature of all. |
| [UX 10](#ux-10) | One-time "Highlights are now Notes" bar | Ships with whichever PR first shows the new name, which is PR A if A renames the copy too. |

#### Step 4: final pass

Wording and small points that don't affect anything else:

| # | Comment |
|---|---|
| [UX 12](#ux-12) | Landing page copy |
| [UX 13](#ux-13) | Main field placeholder |
| [UX 14](#ux-14) | Accessibility details, a short checklist for the build |
| [UX 15](#ux-15) | Encourage new notes over edits |
| [E12](#e12) | Comment on the `notes` count |
| [E13](#e13) | No action, already checked |
| [E14](#e14) | `HelperText` goes in PR A |
| [E15](#e15) | Name the old export format |

#### Likely outcomes

Most comments are expected to be Accepted, with these exceptions:

- **E13:** already checked, so it only needs marking resolved.
- **UX 8's phone filter:** Deferred.
- **UX 15:** probably Deferred, apart from a hint in the copy.
- **UX 9:** could reasonably be Declined if the defaults are better left alone.

### UX review (2026-12-04, Claude as UX reviewer)

**Verdict: accept with changes.** The direction is right, and the motivation is grounded in real use. But some details still assume a passage on a page, and the motivating case (observations about a character and the story, with no page) isn't yet fully served. Comments 1–4 should be resolved before this RFC is Accepted. Comments 5–10 are needed for sorting by date to actually help follow a theory. None of them change the migration.

Each comment says where it applies and starts as **Open**. When one is resolved, the author marks it **Accepted** (and changes the design above), **Declined** (with a reason) or **Deferred**.

#### Before accepting

<a id="ux-1"></a>**1. The remembered page will attach the wrong page to notes about the whole book.** *Applies to §3, Form.* Status: Open.
Quick capture keeps the last page between saves. Write a note on p. 42, then a thought about the story, and the second note silently gets p. 42. This is the most likely mistake under the new design, and nobody notices it until later.
*Suggestion:* show a clear (×) button in the page field whenever it has a value. Make the confirmation say where the note went ("Saved on p. 42" / "Saved, no page") so a mistake shows up at once.

![Left, as proposed: quick capture still shows page 42 from the previous note, the reader writes a thought about the whole story and saves, and the note is silently saved on page 42. Right, suggested: the page field has a clear button, and the confirmation says "Saved on p. 42" or "Saved, no page".](assets/0003-ux-1.svg)

<a id="ux-2"></a>**2. The page field is too narrow for its new label and placeholder.** *Applies to §3, Form; §6.* Status: Open.
On phone the quick-capture page field is 84px wide, with 22px bold digits. "Whole book" won't fit as a placeholder, and "Page (optional)" will wrap or get cut off as a label. A placeholder also disappears as soon as you type, so it can't serve as a label. On desktop, "Whole book" won't fit in `HighlightRow`'s 26px page-number slot (76px wide) either.
*Suggestion:* keep the label as **Page**, with "Optional" as small helper text under the field (or "Page · optional" in the label's small type), and use "–" as the placeholder. Give `NoteRow` and `NoteCard` a proper design-system treatment for a missing page (for example, a small caption and an empty number slot), not a text swap.

![Left, as proposed: on phone the label "Page (optional)" overflows the 84 px page field and the placeholder "Whole book" is cut off; on desktop "Whole book" in the 26 px page numeral runs into the note text. Right, suggested: the label is "Page" with "Optional" underneath and a dash as placeholder; on desktop a missing page shows a small "No page" caption and an empty number slot.](assets/0003-ux-2.svg)

<a id="ux-3"></a>**3. The character drawer makes the motivating case ambiguous.** *Applies to §4; open question 1.* Status: Open.
The drawer would show **Notes** (cards) above **Tagged in notes** (book notes). That gives two ways to write "an observation about Thi Ja", stored in two places, which is exactly the case this RFC was written for. Deferring it to open question 1 means shipping the confusion and seeing whether anyone complains.
*Suggestion*, with no data migration:
- add **"+ Add note about Thi Ja"** to the drawer's tagged section, opening the normal note form with the character already chosen and the page empty;
- rename the cards to something that says what they are for (for example "Quick facts" or "On the card"), so the Notes tab is clearly where your thinking goes.

![Left, as proposed: the drawer for Thi Ja has a Notes section of cards and a Tagged in notes section, so an observation about her could go in either. Right, suggested: the cards become Quick facts, the second section becomes Notes about Thi Ja, and its "+ Add note about Thi Ja" action opens the normal note form with Thi Ja already chosen and the page empty.](assets/0003-ux-3.svg)

<a id="ux-4"></a>**4. "Who is in it?" assumes a scene from the book.** *Applies to §3; §4.* Status: Open.
That question suits a passage. A note about a character isn't something the character is *in*; it's *about* them. The drawer would also say "Tagged", a third word for the same link.
*Suggestion:* one phrase everywhere. The form asks **"Who is it about?"** and the drawer section reads **"Notes about Thi Ja"**.

![Left, as proposed: the note form asks "Who is in it?" for a note about Thi Ja, and the same link is called "in it", "tagged" and "tag" in different places. Right, suggested: the form asks "Who is it about?" and the drawer heading reads "Notes about Thi Ja".](assets/0003-ux-4.svg)

#### Should fix

<a id="ux-5"></a>**5. "Whole book" claims more than the data knows.** *Applies to §3, Lists; §6.* Status: Open.
A note with no page might be about chapter 4, a theme or one character. The data only says there is no page.
*Suggestion:* use **"No page"** on individual notes. Either drop the divider in page order (an empty page slot reads clearly when every other row has one) or call it something like "Not tied to a page".

![Left, as proposed: notes without a page sit under a "Whole book" divider, including one about chapter 4. Right, suggested: the same notes show a small "No page" caption instead, with no divider.](assets/0003-ux-5.svg)

<a id="ux-6"></a>**6. "Newest first" is backwards for following a theory.** *Applies to §3, Lists.* Status: Open.
A change of mind reads top to bottom from oldest to newest. Newest first is right for capture on phone, but not for review.
*Suggestion:* let the date order switch between newest and oldest, or name the option "By date" with a direction toggle.

![Three notes labelled Theory, written on 12, 18 and 25 November. Left, as proposed: newest first lists the conclusion first, so the theory has to be read bottom to top. Right, suggested: "By date, oldest first" reads top to bottom in the order the thinking happened.](assets/0003-ux-6.svg)

<a id="ux-7"></a>**7. Show dates all the time.** *Applies to §3, Lists; §6.* Status: Open.
Content that appears only in one sort order is disorienting, and a date helps in page order too ("when did I think that?").
*Suggestion:* show a muted date in the details line on every note, shortened on phone ("4 Dec").

![Left, as proposed: notes show their date in newest-first order but not in page order. Right, suggested: every note shows a muted date in both orders.](assets/0003-ux-7.svg)

<a id="ux-8"></a>**8. Following a theory needs filters, and the phone has none.** *Applies to §3, Lists and Character drawer.* Status: Open.
Following a theory means narrowing to one label or one character, then reading in date order. The drawer list sorts only by page, and the phone list can't filter at all.
*Suggestion:* the drawer list follows the same sort choice as the main list. Filtering by label on phone can wait, but list it as a known gap under Non-goals.

![Left, as proposed: the main list can be sorted by date, but the character drawer always sorts by page, and the phone list has no label filter. Right, suggested: filter to the Theory label and Thi Ja, sort by date oldest first, and the drawer follows the same sort; the phone label filter is recorded as a known gap.](assets/0003-ux-8.svg)

<a id="ux-9"></a>**9. Replace the default "Quote" label with "Theory" for new books.** *Applies to open question 2.* Status: Open.
With quotes a field on every note, the "Quote" label mostly repeats information. Meanwhile the reader tracks theories and has no label for them. **Theory**, combined with date order, gives theory tracking with nothing new to build. Existing books keep their labels.

![Left, as proposed: new books get Clue, Quote, Question and Theme, and a note with a quote labelled Quote says the same thing twice. Right, suggested: new books get Clue, Theory, Question and Theme, and Theory notes sorted by date show how a theory changed.](assets/0003-ux-9.svg)

<a id="ux-10"></a>**10. Tell people about the rename once.** *Applies to §7; Rollout.* Status: Open.
Anyone who has used the app will open a book and find Highlights gone.
*Suggestion:* show a one-time dismissible `HintBar` on the Notes tab: "Highlights are now Notes. The page is optional, so you can write about the whole book."

![Left, as proposed: the Highlights tab is silently renamed Notes. Right, suggested: a dismissible tip bar on the Notes tab says "Highlights are now Notes. The page is optional, so you can write about the whole book."](assets/0003-ux-10.svg)

#### Smaller points

<a id="ux-11"></a>**11. Sort choice per book.** *Applies to open question 3.* Status: Open.
Keep it per book, because the reader's habits differ by book length. That only works if the control is always visible above the list and shows the current choice.

![Two books: a long novel listed by page and a short story listed by date. Left, the risk: the choice is hidden in a menu, so the order changes silently between books. Right, suggested: a visible By page / By date control above each list shows the current choice.](assets/0003-ux-11.svg)

<a id="ux-12"></a>**12. Landing page copy.** *Applies to §7.* Status: Open.
"page, quote and thought, or a thought about the whole book; typed or dictated" is clunky. *Suggestion:* "Your thoughts, with a page and a quote when you want them. Typed or dictated."

![Left, as proposed: the landing tile reads "Page, quote and thought, or a thought about the whole book; typed or dictated." and the note field placeholder is "What stuck with you?". Right, suggested: "Your thoughts, with a page and a quote when you want them. Typed or dictated." and "What are you thinking?".](assets/0003-ux-12-13.svg)

<a id="ux-13"></a>**13. Main field placeholder.** *Applies to §3, Form.* Status: Open.
"What stuck with you?" still leans towards a passage. *Suggestion:* something like "What are you thinking?", which fits both kinds of note.

*The image under [UX 12](#ux-12) shows this one too.*

<a id="ux-14"></a>**14. Accessibility.** *Applies to §3; §6.* Status: Open.
- The sort control is a labelled radio group ("Sort notes").
- A missing page reads as text to screen readers, not as an empty cell.
- Each row's opening text says "No page" or "Page 42".

![The sort control is a radio group labelled "Sort notes". A note with no page is read as "No page. Theory. She's protecting her brother. 25 November." and a note with a page as "Page 42. Clue. ...", never as an empty cell.](assets/0003-ux-14.svg)

<a id="ux-15"></a>**15. Editing loses old thinking.** *Applies to §3, Lists.* Status: Open.
If a reader rewrites a note when their theory changes, the old version is gone, and date order can't show the change. This RFC doesn't need to fix it, but the empty state or hint could suggest "Add a new note when your view changes."

![Left, the risk: one note rewritten twice keeps only its last version. Right, suggested: three separate notes, with a tip "Add a new note when your view changes", so date order shows how the theory changed.](assets/0003-ux-15.svg)

### Engineering review (2026-12-04, Claude as Principal Full Stack Engineer)

**Verdict: accept with changes.** Renaming the schema is the right call, and the migration approach is sound. Renaming in place keeps foreign keys, RLS policies, check constraints and triggers attached, and the RFC correctly recreates the functions whose bodies name the old tables. But checked against the code, the design misses three places the change breaks things. It also ships a migration that breaks the old site in the same release as harmless feature work. Comments E1–E5 block acceptance.

The UX comments are numbered 1–15, so these are numbered E1–E15, and they use the same statuses.

#### Blocking

<a id="e1"></a>**E1. Notes waiting offline would show up blank.** *Applies to §5.* Status: Open.
§5 maps old queued rows (`note` to `body`) only when `flush` sends them. But `useBookData` also reads the queue to show waiting notes in the list ([`useBookData.js`](../../src/pages/useBookData.js), the `queued()` call in `reload`). The new list renders `body`, so a note queued before the upgrade appears with no text until it syncs, which could be hours if the reader is still offline.
*Suggestion:* convert old rows inside `queued()` in `offline.js`, so the list and `flush` both only ever see the new shape.

![A note queued by the old app is stored with a note field. Left, as proposed: flush converts note to body before sending, but the notes list reads the queue directly, renders body, and shows the waiting note with no text. Right, suggested: queued() converts old rows as it reads them, so the list and flush both get body.](assets/0003-e1.svg)

<a id="e2"></a>**E2. Dropping `characters.notes` breaks saving character cards.** *Applies to §1; §2; Effort.* Status: Open.
[`Characters.jsx`](../../src/components/Characters.jsx) sends `notes: null` on every card save, and `cardsOf` still falls back to `c.notes`. Once the column is dropped, every card save from a tab running the old site fails with a "column not found" error, and the new code has to stop sending the field. Neither change is in the rename table or the effort table.
*Suggestion:* expand, then contract. The rename release stops writing and reading `characters.notes`, and a later release, a week or so after, drops the column (moving any leftover text into cards first, as §2 does).

![Left, as proposed: one release drops characters.notes, and a tab still running the old app fails every card save with "column notes does not exist". Right, suggested: release A stops the code reading and writing the column; about a week later a second release moves any leftover text into cards and drops it.](assets/0003-e2.svg)

<a id="e3"></a>**E3. Split this into two releases.** *Applies to §2; Effort; Rollout.* Status: Open.
One migration breaks the old site (the renames) and one doesn't (the optional page). Bundling them with all the new interface makes one large PR that is hard to review and hard to roll back.
*Suggestion:*
- **PR A: rename only.** The database rename plus a mechanical code and design-system rename, with no change in behaviour, so "the app works exactly as before" is the test. This release carries all of the deploy-window risk.
- **PR B: features.** The optional page, sorting, the UX changes, `updated_at` (E11) and, later, the column drop (E2). The optional-page migration only relaxes a rule, and old code always sends a page, so applying it first and deploying afterwards breaks nothing.

![PR A renames everything (database, code, design system and copy) and stops using characters.notes, with no change in behaviour; it carries the deploy-window risk. PR B then adds the optional page, sorting, dates, updated_at and the UX changes; its migration only relaxes a rule, so it carries no risk to the old site.](assets/0003-e3.svg)

<a id="e4"></a>**E4. No rollback plan.** *Applies to Rollout.* Status: Open.
The renames can be reversed, but the RFC doesn't say how or whether that has been tried.
*Suggestion:* write the reverse migration alongside the forward one, kept in the RFC or `docs/`, not in `supabase/migrations/`, and try it on the test copy. Right before applying for real, take your own backup (`npx supabase db dump --data-only -f backup.sql`, plus the app's Export). Don't assume the hosting plan's backups cover it.

![Back up with npx supabase db dump and the app's Export, apply the forward migration, run the check script. If it passes, merge and deploy. If it fails, apply the reverse migration, already tried on the test copy; if it is still wrong, restore the backup.](assets/0003-e4.svg)

<a id="e5"></a>**E5. Write the checks down as a script.** *Applies to §2, checks; Effort.* Status: Open.
The repo has no tests, no CI checks and no lint. The "mock backend" in the effort table lives outside the repo. The checks in §2 exist only as prose.
*Suggestion:* commit `supabase/tests/notes_migration_check.sql`, made of `DO` blocks that raise an error when something is wrong. It should cover row counts against counts recorded beforehand, no function body mentioning highlight, no leftover `highlight*` index or constraint names, RLS for a second account, and four labels on a new book. Run it on the test copy before and after the migration, and on the real project right after applying it.

![A committed SQL script made of DO blocks raises an error when the row counts change, when a function still names highlights, or when other checks fail. It runs on the test copy and on the real project: record counts, migrate, run the checks.](assets/0003-e5.svg)

#### Should fix

<a id="e6"></a>**E6. Rename indexes and constraints with code, not a hand-written list.** *Applies to §2.* Status: Open.
The sketch leaves "…and likewise each constraint" to be filled in by hand. A missed name is merely untidy, while a mistyped one fails the whole migration (safely, since it rolls back).
*Suggestion:* use a `DO` block that loops over `pg_constraint` and `pg_indexes` for the three tables and swaps the `highlight` prefix for `note`. E5's script then confirms nothing is left over.

![Left, as proposed: a hand-written list of renames, where a typo fails the migration and a forgotten name is left saying highlight. Right, suggested: a DO block loops over pg_constraint (and pg_indexes) and renames every highlight name to note.](assets/0003-e6.svg)

<a id="e7"></a>**E7. Recreated functions lose their permissions.** *Applies to §2.* Status: Open.
Dropping and recreating `library_books()` relies on Supabase's default permissions to let `authenticated` call it again. That worked for collections, but it should be explicit.
*Suggestion:* add `grant execute on function library_books() to authenticated;` after recreating it.

![library_books() with execute granted to authenticated is dropped, which removes its permissions; the recreated function gets whatever the defaults give; an explicit grant execute to authenticated makes the need visible.](assets/0003-e7.svg)

<a id="e8"></a>**E8. Transactions differ between the two ways of applying migrations.** *Applies to §2.* Status: Open.
The repo's existing migrations don't use `begin`/`commit`, but the sketch does. `npx supabase db push` may wrap each file in its own transaction, which an inner `commit` would end early. The SQL editor behaves differently.
*Suggestion:* on the test copy, check that a failure halfway through leaves nothing applied, for both routes in README §2.2, and match the repo's existing style.

![With npx supabase db push, the CLI may wrap each file in a transaction, so the file's own commit could end it early and leave a later failure half-applied. The SQL editor behaves differently. Suggested: make a statement fail halfway on the test copy and check nothing was applied, for both routes.](assets/0003-e8.svg)

<a id="e9"></a>**E9. The deploy window is longer than "a minute or two".** *Applies to Rollout.* Status: Open.
The Pages build and deploy takes about two minutes. On top of that, Pages lets browsers cache `index.html` for about 10 minutes, so someone opening the app normally, rather than reloading, may get the old site for that long. The app has no service worker, so a normal reload does fix it.
*Suggestion:* the rollout should say "up to about 10 minutes", and the post-deploy checks should use a hard reload.

![A timeline. At 0:00 the migration is applied; until about 2:00 the old site talks to the new database and saves fail. From about 2:00 the new site is live and a reload gets it, but a normal open may serve the cached old page for up to about 10 more minutes. After about 12:00 everyone is on the new site.](assets/0003-e9.svg)

<a id="e10"></a>**E10. README §2.2 and `setup.sql` are missing from the plan.** *Applies to §7; Effort.* Status: Open.
§7 lists README §1 and §3. But §2.2 has the "Check it worked" list of table names, and it needs an "Already set up before notes?" paragraph like the ones for earlier migrations. `setup.sql` is mentioned in §2 but not in the effort table.
*Suggestion:* add both to §7 and to the effort table.

![README §1 and §3 are in §7. README §2.2, with its table list and an "Already set up before notes?" paragraph, is missing. setup.sql is in §2 but not in the effort table. The mock backend lives outside the repo.](assets/0003-e10.svg)

<a id="e11"></a>**E11. Add `updated_at` while the table is being changed anyway.** *Applies to §3, Lists; UX comment 15.* Status: Open.
Sorting by date and UX comment 15 (editing loses old thinking) both get better if the app knows when a note last changed. One column plus a trigger costs almost nothing in PR B. Adding it later means another migration.

![Left, as proposed: a note edited on 3 December still shows 12 November, because only created_at is stored. Right, suggested: an updated_at column set by a trigger lets the note show "Written 12 Nov · edited 3 Dec".](assets/0003-e11.svg)

#### Nits

<a id="e12"></a>**E12. `library_books()` returns `notes` as a count.** *Applies to §1.* Status: Open.
That matches the existing `chars`, `ties` and `words`, so keep it, but add a comment, because `b.notes` reads like a list.

![The library_books() return type lists notes bigint alongside chars, ties and words, with a comment saying it is a count; in the app b.notes is a number, not an array.](assets/0003-e12.svg)

<a id="e13"></a>**E13. Renamed app identifiers are safe.** *Applies to §1.* Status: Open.
`d.highlights` becomes `d.notes`, and the tab key `'hl'` becomes `'notes'`. Neither is stored nor part of a URL, so nothing outside the code depends on them. Checked.

*No image: this comment needs no change.*

<a id="e14"></a>**E14. Renaming `Note` to `HelperText` isn't part of the feature.** *Applies to §6.* Status: Open.
Fine to include, since the design system is being regenerated anyway. Put it in PR A with the other renames.

![HighlightRow becomes NoteRow, HighlightCard NoteCard, lastHighlight lastNote, and the highlight icons note icons. Note becomes HelperText, which is not part of the feature but frees the name. All five go in PR A.](assets/0003-e14.svg)

<a id="e15"></a>**E15. Name the old export format.** *Applies to §7; Security and privacy.* Status: Open.
`format: 2` implies that today's export is format 1. Say so in the README, so old files can be identified.

![Format 1, today: a bare array of books with highlights and note fields. Format 2: an object with format 2, exported_at and books, each with notes and body. The README says a file without "format" is format 1.](assets/0003-e15.svg)

#### Estimate

The RFC's 2½–3 days covers what it describes. Add about half a day for E1, E2, E4 and E5, and about a day for UX comments 1–10. **About 3½–4½ days in total, over two PRs.**
