# RFC 0003: Notes instead of highlights

| | |
|---|---|
| **Status** | Accepted (2026-12-05). PR A (the rename) and PR B (the features) are released; PR C (facts become notes) is built; the cleanup follows about a week after PR C. Every review comment is resolved and every open question is answered. |
| **Created** | 2026-12-04 |
| **Last updated** | 2026-12-05 |
| **Estimate** | About 5–5½ days of focused work, over three pull requests: PR A (rename) about 1½ days, PR B (features) about 2½–3 days, PR C (facts become notes) about 1 day |
| **Depends on** | Nothing. Should land before RFC 0001 or 0002 are built, since both name the highlight tables. |
| **Reviews** | [UX review](#ux-review-2026-12-04-claude-as-ux-reviewer), 2026-12-04: accept with changes. All 15 comments Accepted<br>[Engineering review](#engineering-review-2026-12-04-claude-as-principal-full-stack-engineer), 2026-12-04: accept with changes. All 15 comments Accepted<br>[Triage](#triage-2026-12-04): the order to address both reviews |

## Contents

1. [Summary](#summary)
2. [Motivation](#motivation)
3. [Goals](#goals)
4. [Non-goals](#non-goals)
5. [How things work today](#how-things-work-today)
6. [Proposed design](#proposed-design)
   - [Three releases](#three-releases)
   1. [What gets renamed](#1-what-gets-renamed)
   2. [The migration](#2-the-migration)
   3. [Notes without a page](#3-notes-without-a-page)
   4. [Character facts become notes](#4-character-facts-become-notes)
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

It ships in three pull requests. **PR A** is the rename alone, with no change in behaviour. **PR B** adds the optional page, sorting and the other interface changes. **PR C** turns the facts kept on character cards into notes, so there is one place to write about a character.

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
- A note can be saved without a page. It then reads "No page" wherever a page number would show.
- The page field stays visible on every form and is marked optional. It isn't hidden behind a toggle.
- A page remembered from the previous note can't end up on a note by accident: it can be cleared in one tap, and every save says where the note went.
- Notes can be listed by page, or by date written in either direction, on both desktop and phone, and each book remembers its choice.
- There is one place to write about a character: notes. The facts on character cards become notes, and none is lost.
- No note, label or character tag is lost, including notes waiting in the offline queue, and no tab left open on the old version loses work.

## Non-goals

- **Chapters.** Dog-Ear has no idea what a chapter is. Readers can write "Ch. 4" in a note or use a label. Revisit if that turns into a habit.
- **Linking notes to each other** (for example, "this replaces my earlier theory"). Sorting by date covers most of the need. Revisit if it doesn't.
- **Notes shared across a collection.** The motivating collection doesn't share characters between books, so notes stay per book.
- **A manual order for notes.** The cards' drag order survives only as the converted notes' date order (§4). Notes sort by page or by date.
- **Longer, formatted notes** (headings, lists, markdown). A note stays plain text.
- **Earlier versions of a note.** Editing a note replaces it. The app suggests adding a new note when your view changes (§3), and "edited" shows when a note was changed. Keeping old versions would be a later change, if that isn't enough.
- **More filters.** The phone list has no label filter, and no list narrows to one label and one character at once (for example, Theory notes about Thi Ja). Notes about a character are in their drawer, each showing its label, and desktop can filter the main list by label. This is a known gap, for a later change if following a theory on phone needs it.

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
  - a leftover `characters.notes` text column. The note-cards migration emptied it but kept it "for older app versions". [`Characters.jsx`](../../src/components/Characters.jsx) still reads it as a fallback in `cardsOf` and sends `notes: null` on every card save.

  In the character drawer, the cards appear under a **Notes** heading, above a **Highlights** section listing the highlights that tag that character.
- **App:**
  - [`Highlights.jsx`](../../src/components/Highlights.jsx) holds quick capture, the list, the form and labels. The form asks "Who is in it?" to tag characters.
  - [`useBookData.js`](../../src/pages/useBookData.js) loads and writes highlights, labels and tags. When it loads a book, it also reads the offline queue so that waiting highlights show in the list.
  - [`offline.js`](../../src/offline.js) queues rows in IndexedDB as `{ id, row, charIds }`, where `row` has a `note` field. `queued()` returns them as stored, and `flush()` sends them.
  - Desktop lists highlights by page. Phone lists them newest first. Neither can switch.
  - A save shows a confirmation on phone, but on desktop only when the highlight was queued offline.
- **Design system:**
  - `HighlightRow` (desktop) and `HighlightCard` (phone) both require `page`;
  - `Field` takes a label and a control, with no helper line under it;
  - `BookCard` takes `lastHighlight`;
  - the icons `highlight` and `highlight-tab`;
  - token comments mention highlights and "Highlight-label" swatches.
  - A component named `Note` already exists. It is the muted helper line in drawer lists, used three times.
- **Testing:** the repo has no automated tests, CI checks or lint. Changes are checked by hand against a local or test database.

## Proposed design

The SQL below is a sketch written against the current schema. Three parts have been run on Postgres 16, against the highlight tables as `20260101000000_schema.sql` creates them: the `DO` block that renames indexes and constraints, forward and in reverse; PR B's migration, including its triggers and the new labels; and PR C's migration with the cleanup, including a stale list of cards written back by an old tab. Test it on a copy of the database (`npx supabase start` with the migrations applied, plus some seeded highlights, labels, tags and a queued offline row) before building.

### Three releases

The rename, the features and the facts ship separately, so each pull request can be reviewed, tested and rolled back on its own.

| | PR A: rename only | PR B: features | PR C: facts become notes |
|---|---|---|---|
| **Contents** | Every rename in §1: database, code, design system and visible text, including the character drawer's headings (§4). The app stops reading and writing `characters.notes`. The offline queue converts old rows (§5). A one-time tip about the new name (§7). | The optional page and the form changes (§3). Sorting by page or by date either way, remembered per book, and dates on every note (§3). `updated_at` and Theory as a default label (§2). The drawer's "+ Add note about…" action (§4). The design-system additions (§6). A tip about the optional page (§7). | Every character card, and any text left in `characters.notes`, becomes a note about its character with a Fact label. The drawer loses Quick facts, and the app stops reading and writing `note_cards` (§4). |
| **Migrations** | `…_notes_rename.sql` (§2) | `…_notes_features.sql` (§2) | `…_facts_to_notes.sql` (§2) |
| **Behaviour change** | None, apart from the one-time tip. "The app works exactly as before, with the new words" is the test. | Yes: everything this RFC adds to notes. | Yes: Quick facts are gone, and the facts appear as notes in the drawer and the Notes tab. |
| **Risk to tabs open on the old version** | The whole deploy window (see [Rollout](#rollout)). | None. The migration relaxes a rule and adds a column the old code never sends, and old code always sends a page. | Small. A tab still on PR B shows Quick facts empty until it reloads. A card it saves goes back into `note_cards`, and the cleanup converts it, skipping any fact already converted. |
| **Rollback** | Reverse migration, then the backup (§2). | Revert the code. The migration is reversible, except that the page can be made required again only until the first note without a page is saved. | Revert the code, and turn the converted notes back into cards while they are untouched (§2). After that, keep them as notes. |

A last, small step, about a week after PR C, converts anything an old tab wrote to the cards in the meantime, then drops `characters.note_cards` and `characters.notes` (§2). By then no running code uses either column.

### 1. What gets renamed

Everything, in PR A. Half a rename is worse than none.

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
| column `characters.notes` (empty) | no longer read or written in PR A; any text left in it becomes a note in PR C, and the column is dropped about a week after that, so `notes` means only the table |
| `Highlights.jsx`, `addHighlight`, `insertHighlight`, `TaggedHighlights`, `onOpenHighlight`… | `Notes.jsx`, `addNote`, `insertNote`, `TaggedNotes`, `onOpenNote`… |
| `HighlightRow`, `HighlightCard`, `BookCard` prop `lastHighlight`, icons `highlight` / `highlight-tab` | `NoteRow`, `NoteCard`, `lastNote`, icons `note` / `note-tab` (same drawings) |
| design-system `Note` (helper line) | `HelperText`, so it stops clashing with `NoteRow` and `NoteCard` |
| UI copy: "Highlights", "Save highlight", "Highlight labels", "Last highlight…", "No highlights yet"… | "Notes", "Save note", "Note labels", "Last note…", "No notes yet"… |

The tab icon stays the same pencil, which already reads as "note".

PR A also renames the character drawer's headings and their text (§4): the cards become "Quick facts", and the second section becomes "Notes about Thi Ja". This is wording only, but without it PR A would show two sections called Notes in the drawer. The new drawer action and "Who is it about?" (§3) wait for PR B, because they come with the form changes. The Quick facts heading lasts until PR C, which turns the facts into notes (§4).

### 2. The migration

Four files, each applied before its release is deployed. `setup.sql` gets the final-state definitions in the same pull request as each file.

**PR A: [`supabase/migrations/20261205000000_notes_rename.sql`](../../supabase/migrations/20261205000000_notes_rename.sql)**, applied as one transaction (see [Transactions](#transactions) below):

```sql
-- Highlights become notes: same rows, honest names. No change in behaviour.
-- No begin/commit, like the other migrations: both ways of applying it run the file as one transaction.

-- Tables and columns. Postgres renames in place: rows, foreign keys, indexes, check constraints,
-- triggers and RLS policies are attached by internal id and follow the rename.
alter table highlights rename to notes;
alter table notes rename column note to body;
alter table highlight_labels rename to note_labels;
alter table highlight_characters rename to note_characters;
alter table note_characters rename column highlight_id to note_id;

-- Indexes and constraints keep their old names on a table rename. Rename every one that still says
-- highlight, found from the catalog rather than listed by hand: highlights_pkey becomes notes_pkey,
-- highlight_characters_highlight_id_fkey becomes note_characters_note_id_fkey, and so on.
-- Renaming a primary-key or unique constraint renames its index too, so constraints go first
-- and the second loop meets only the plain indexes.
do $$
declare r record;
begin
  for r in
    select conrelid::regclass as tbl, conname
    from pg_constraint
    where conrelid in ('notes'::regclass, 'note_labels'::regclass, 'note_characters'::regclass)
      and conname like '%highlight%'
  loop
    execute format('alter table %s rename constraint %I to %I', r.tbl, r.conname, replace(r.conname, 'highlight', 'note'));
  end loop;

  for r in
    select indexname
    from pg_indexes
    where schemaname = 'public' and tablename in ('notes', 'note_labels', 'note_characters')
      and indexname like '%highlight%'
  loop
    execute format('alter index %I rename to %I', r.indexname, replace(r.indexname, 'highlight', 'note'));
  end loop;
end $$;

alter policy own_highlights on notes rename to own_notes;
alter policy own_hl_chars on note_characters rename to own_note_characters;
alter policy own_labels on note_labels rename to own_note_labels;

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
-- chars, ties, notes and words are counts: in the app, b.notes is a number, not a list of notes.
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
-- Dropping the function dropped its permissions. Say who may call the new one rather than relying on
-- the project's default privileges. (create or replace, used for the other two functions, keeps them.)
grant execute on function library_books() to authenticated;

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

notify pgrst, 'reload schema';   -- let the API see the new names at once (sent when the transaction commits)
```

**PR B: `supabase/migrations/2026120Y000000_notes_features.sql`:**

```sql
-- Notes without a page, when a note last changed, and Theory as a default label. Old code keeps working.

-- The page becomes optional; a page that is given is still 1 or more (the old check already allows null).
alter table notes alter column page drop not null;

-- When the words or the page last changed. Existing notes start at the time they were written.
alter table notes add column updated_at timestamptz;
update notes set updated_at = created_at;
alter table notes alter column updated_at set default now(), alter column updated_at set not null;

-- A new note starts with updated_at = created_at, including a note queued offline, whose created_at
-- the app set hours earlier. An edit sets it to now.
create function touch_note_updated_at() returns trigger
  language plpgsql set search_path = public as $$
begin
  new.updated_at := case when tg_op = 'INSERT' then new.created_at else now() end;
  return new;
end $$;

create trigger notes_updated_at_on_insert before insert on notes
  for each row execute function touch_note_updated_at();

-- Only a change to what the note says counts. Saving it unchanged, changing only its label or who it's
-- about, or an offline retry upserting the same row again leaves updated_at alone.
create trigger notes_updated_at_on_edit before update on notes
  for each row
  when (old.body is distinct from new.body or old.quote is distinct from new.quote or old.page is distinct from new.page)
  execute function touch_note_updated_at();

-- New books start with Theory where they had Quote: every note can carry a quote, so a Quote label
-- repeats it. Existing books keep their labels.
create or replace function seed_labels() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  insert into note_labels (book_id, name, color_index, sort)
  values (new.id, 'Clue', 0, 0), (new.id, 'Theory', 1, 1), (new.id, 'Question', 2, 2), (new.id, 'Theme', 3, 3);
  return new;
end $$;
```

Date order sorts by `created_at`, when a note was written, not by `updated_at`. `updated_at` is shown, not sorted on (§3).

**PR C: `supabase/migrations/2026120Z000000_facts_to_notes.sql`:**

```sql
-- Quick facts become notes. Each card, and any text left in the old characters.notes column, becomes a
-- note about its character with the book's Fact label. The columns stay until the cleanup, so a tab still
-- on the old version can't fail; anything it writes in the meantime is converted then.

-- What to convert. A fact that already has a matching Fact note about its character is skipped, so the
-- cleanup can run the same statements again without making duplicates.
create temporary table facts on commit drop as
select gen_random_uuid() as note_id, c.id as character_id, c.book_id, f.page, f.body, f.ord
from characters c
cross join lateral (
  select case when (card->>'page') ~ '^[1-9][0-9]*$' then (card->>'page')::int end as page,
         trim(card->>'text') as body, ord
  from jsonb_array_elements(c.note_cards) with ordinality as x(card, ord)
  union all
  select null, trim(c.notes), 0          -- leftover text first, then the cards in their dragged order
) f
where coalesce(f.body, '') <> ''
  and not exists (
    select 1 from notes n
    join note_characters nc on nc.note_id = n.id
    join note_labels l on l.id = n.label_id
    where nc.character_id = c.id and l.name = 'Fact' and n.body = f.body and n.page is not distinct from f.page);

-- A Fact label in every book with something to convert: teal, after its other labels. A book that
-- already has a label called Fact uses that one.
insert into note_labels (book_id, name, color_index, sort)
select b.book_id, 'Fact', 6, (select coalesce(max(sort), -1) + 1 from note_labels l where l.book_id = b.book_id)
from (select distinct book_id from facts) b
on conflict (book_id, name) do nothing;

-- The notes, a millisecond apart in card order, so By date, oldest first, keeps the order you dragged.
insert into notes (id, book_id, page, body, label_id, created_at)
select f.note_id, f.book_id, f.page, f.body, l.id, now() + make_interval(secs => f.ord / 1000.0)
from facts f join note_labels l on l.book_id = f.book_id and l.name = 'Fact';

insert into note_characters (note_id, character_id)
select note_id, character_id from facts;

update characters set note_cards = '[]', notes = null
where note_cards <> '[]' or notes is not null;
```

**About a week after PR C: `supabase/migrations/2026120W000000_drop_character_cards.sql`:** the same statements again, to convert anything a tab on an older version wrote since, then:

```sql
alter table characters drop column note_cards, drop column notes;
```

By then no running code reads or writes either column: PR A stopped using `characters.notes`, and PR C stopped using `note_cards`.

#### Transactions

Each migration must apply completely or not at all. The repo's existing migrations have no `begin`/`commit`, and these follow the same style, because the two ways of applying them in README §2.2 each provide the transaction already:

- **SQL editor (route A):** the pasted file goes to Postgres as one request, which should run as a single transaction as long as the file has no `begin` or `commit` of its own.
- **`npx supabase db push` (route B):** the CLI should apply each migration file in a transaction of its own. A `commit` inside the file could end that transaction early and leave a later failure half-applied, which is the main reason the file has none.

Neither is taken on trust. On the test copy, before building, add `select 1/0;` as the last line of a copy of `…_notes_rename.sql`, apply it by each route, and check that `highlights` still exists under its old name and `notes` doesn't. If either route leaves part of it applied, that route isn't used for this migration, and README §2.2 says so.

#### Checks, as a script

The checks are committed as SQL, so "verified" means a script passed rather than someone looked. There are two files in `supabase/tests/`:

- **`notes_migration_before.sql`**, run just before PR A's migration. It records row counts for `highlights`, `highlight_labels` and `highlight_characters` in `migration_check.counts_before`. The `migration_check` schema isn't exposed through the API, so the counts never become readable by the app's users.
- **`notes_migration_check.sql`**, run right after. It is made of `DO` blocks that raise an error, which stops the script, when:
  - the row counts in `notes`, `note_labels` and `note_characters` differ from the recorded ones;
  - any function body still mentions `highlight` (`pg_proc.prosrc`);
  - any index or constraint name on any table still contains `highlight`;
  - a book inserted inside the script, then rolled back, doesn't get four labels;
  - a note belonging to one user is visible to another, checked with two users' JWT claims set inside the script, then rolled back.

  When everything passes, it drops `migration_check`.

Both run on the test copy first, then on the real project, as part of the [Rollout](#rollout). PR B, PR C and the cleanup each add a short check of their own to the same file:

- **PR B:** `notes.page` accepts null; every existing note has `updated_at` equal to `created_at`; changing a note's body moves `updated_at`, while changing only its label, or upserting the same row again, doesn't; a new book gets Clue, Theory, Question and Theme.
- **PR C:** every non-empty card, and any leftover text, has a matching Fact note about its character, with the same text and page; the number of new notes equals the number of facts recorded beforehand; every `note_cards` is empty; each book with facts has exactly one Fact label; a character's facts in date order match the card order.
- **Cleanup:** `note_cards` and `characters.notes` are gone, and nothing in them was left unconverted.

#### Reverse migrations

Written alongside the forward ones and tried on the test copy before the real run. They are kept in `docs/reverse-migrations/`, not in `supabase/migrations/`, so they never run by accident. PR A's is [`20261205000000_notes_rename.reverse.sql`](../reverse-migrations/20261205000000_notes_rename.reverse.sql).

- **PR A:** rename every table, column and policy back, rename the indexes and constraints with the same `DO` block with the replacement reversed (`note` to `highlight`), then recreate `seed_labels()`, `library_books()` (with its `grant`) and `export_my_data()` exactly as in [`20261203000000_collections.sql`](../../supabase/migrations/20261203000000_collections.sql) and [`20260101000000_schema.sql`](../../supabase/migrations/20260101000000_schema.sql). Then redeploy the previous site.
- **PR B:** drop the two triggers, `touch_note_updated_at()` and `updated_at`, and recreate `seed_labels()` with Quote. `alter table notes alter column page set not null` works only while no note lacks a page. After that, keep the page optional and roll back only the app code.
- **PR C:** while the converted notes are untouched, turn each character's Fact notes created by the migration (those dated within its second) back into cards, in date order, then delete them. Once readers edit or add Fact notes, roll back only the app code and keep the notes.
- **Cleanup:** not reversible from SQL. Everything in the columns was converted first, and the backup taken before applying has them as they were.

The last resort for any of them is the backup taken right before applying: `npx supabase db dump --data-only -f backup.sql`, plus the app's own Export. Don't assume the hosting plan's backups cover it.

### 3. Notes without a page

**Form (quick capture, desktop drawer, phone sheet).**

- The page field stays where it is, labelled **Page**. The word **Optional** sits under it in small type, and its placeholder is a dash (–). The quick-capture field is 84 px wide on phone, so neither the label nor the placeholder carries words that don't fit.
- When the page field has a value, it shows a **clear (×) button**. One tap empties it for a note about the whole book.
- Every save confirms **where the note went**, on both platforms: "Saved on p. 42" or "Saved, no page", with Undo. Today desktop confirms only offline saves. A note put on the remembered page by mistake is caught at once.
- The validation message "Add the page number first." goes away. Saving needs only a thought or a quote, as now. A page that is entered must be 1 or more.
- Quick capture keeps the last page between saves, as now, because the next note is often on the same page. The clear button and the confirmation make that safe.
- The desktop hint reads: "Leave the page empty for a note about the whole book. Press Enter to save, or Shift+Enter for a new line."
- On desktop, the main field is labelled "Your note", replacing "Your thought". The quote stays behind "+ Add quote".
- The main field's placeholder is **"What are you thinking?"** on every form, replacing "What stuck with you?", which leans towards a passage.
- **Editing a note** shows a hint above the Save button: "Changed your mind? Add a new note instead, so you can see how your view changed." Editing still works as it does now. A theory that changes over several notes shows up in date order. One note rewritten over and over keeps only its last version.
- **Characters:** the form asks **"Who is it about?"**, replacing "Who is in it?", everywhere it appears:
  - the quick-capture toggle "+ Who is it about?";
  - the chip group's label, and its accessible name "Characters this note is about";
  - the phone sheet;
  - the desktop drawer's "Who is it about? (optional)".

  A note about a character isn't something they are *in*, and this is the same phrase the character drawer uses (§4).

**Lists.**

- **A sort control** sits above the list on both platforms, always visible and showing the current choice: **By page** or **By date**. With By date, a button beside it reads **Newest first** or **Oldest first**, and pressing it flips the order. Each book remembers both choices on this device, because habits differ by book: by page in a long novel, by date in a short story. Defaults: by page on desktop, and by date, newest first, on phone, which match today's behaviour.
- **By page:** notes without a page come first, newest first among themselves, each reading "No page" where its page number would be. There is no divider: a note without a number stands out when every other row has one. Then come notes with a page, in page order.
- **By date:** notes are ordered by when they were written, not when they were last edited, so a theory reads in the order it formed. Oldest first reads like the history of your thinking. Newest first suits a quick look at what you just wrote. A note without a page shows "No page" where its page would be, and sits among the others by its date.
- **Dates on every note,** in both orders: a muted date in the details line ("4 Dec", or "4 Dec 2025" from another year). A note whose words or page changed after it was written adds "· edited 3 Dec", from `updated_at` (§2).
- The desktop label filter chips work in both orders.
- **Empty state:** "No notes yet. Write a thought, with a page or a quote if you like. When your view changes, add a new note rather than editing the old one."

**Character drawer.** The notes about a character use the book's sort choice, with the same control above them. It's one setting: changing it in the drawer changes the main list too. So, in date order, oldest first, the notes about Thi Ja show how your view of her changed.

**Accessibility.**

- The sort control is a radio group labelled "Sort notes", with By page and By date.
- The direction button's accessible name gives the current order and what pressing it does: "Newest first. Switch to oldest first."
- A missing page is text that screen readers read as "No page", never an empty cell.
- Each row's accessible text starts with "No page" or "Page 42", then the label, the note and its date, for example "No page. Theory. She's protecting her brother. 25 November, edited 3 December."

### 4. Character facts become notes

Characters already have notes of their own: cards in the character drawer, short texts with an optional page, in an order the reader drags. After the rename, the drawer would show two sections about notes, kept in two different places. That is exactly where the motivating case happens: writing an observation about the central character.

**Decided ([open question 1](#open-questions)):** one place to write about a character, notes. It arrives in three steps.

**PR A: wording only.**

- **The cards become "Quick facts"** for now. The heading reads "Quick facts", its action "+ Add fact", and the related wording changes to match:
  - the empty state: "No quick facts yet. Add something you know about Thi Ja, like where she works.";
  - the placeholder: "What do you know about Thi Ja?";
  - the messages: "Write the fact first." and "Fact removed".
- **The second section becomes "Notes about Thi Ja"**, so the drawer never shows two sections called Notes.

**PR B: a way to write a note from the drawer.**

- **"Notes about Thi Ja"** gains an action, **"+ Add note about Thi Ja"**, which opens the normal note form (the desktop drawer, or the phone sheet) with Thi Ja already chosen under "Who is it about?" and the page empty. Saving it adds an ordinary note, which shows in the Notes tab and in this section.
- **Empty state,** in PR B: "No notes about Thi Ja yet. Use + Add note about Thi Ja, or choose Thi Ja under Who is it about? when you save a note." Until then (PR A): "No notes about Thi Ja yet. Choose Thi Ja under Who is in it? when you save a note."
- **The phone tip** on the graph reads "Tap a character to see their facts, notes and ties…" in PR A and PR B.

To build it, `NoteForm` is exported from `Notes.jsx` and opened from the character drawer with a draft `{ page: '', mentions: [character.id] }`, the same way the desktop "Capture with details" button opens it with a draft today.

**PR C: the facts become notes.**

- **Every card becomes a note about its character.** The card's text is the note, its page (if any) is the note's page, and its label is **Fact**. Text left in the old `characters.notes` column becomes a Fact note the same way. Nothing is lost.
- **The Fact label.** Each book with facts to convert gets a Fact label, teal, after its other labels. A book that already has a label called Fact uses it. New books still start with Clue, Theory, Question and Theme, and a reader can add Fact to any book.
- **Dates and order.** Cards have no dates, so the converted notes are dated when PR C runs, a millisecond apart in card order. By date, oldest first, lists a character's facts in the order they were dragged. After that, they sort like any other note.
- **The drawer** keeps its other sections and loses Quick facts, so "Notes about Thi Ja" is the one place to write about her. The Quick facts section, its form and its drag-to-reorder code are removed. The facts are listed in the Notes tab too, and the Fact chip filters them on desktop.
- **The phone tip** reads "Tap a character to see their notes and ties…".
- A fact repeated on two characters' cards becomes two notes, one about each. Merging them is left to the reader.

The cards' column, `note_cards`, keeps its name until the cleanup drops it (§2).

### 5. Offline queue

Rows already queued in IndexedDB look like `{ id, row: { id, book_id, page, quote, note, label_id, created_at }, charIds }`. Two places read them: `flush()`, which sends them, and `useBookData`, which shows waiting notes in the list. So in PR A:

- **`queued()` converts old rows as it reads them.** A row with `note` and no `body` is returned with `body` instead. Every reader of the queue sees only the new shape. A note queued before the upgrade shows its text in the list while it waits, and is sent correctly.
- Nothing in IndexedDB has to be rewritten, and the database version stays at 1. An old row is converted each time it's read until it's sent.
- `insertNote` upserts into `notes` and `note_characters`.
- New queued rows are written in the new shape.

### 6. Design system

To be changed in the Dog-Ear Design System artifact first, then copied into `src/design-system/` and `docs/design_system.zip`, as for collections. The design system is regenerated once per pull request.

**PR A: renames only.**

- `HighlightRow` becomes `NoteRow`, `HighlightCard` becomes `NoteCard`, and their `note` prop becomes `body`.
- `BookCard`'s `lastHighlight` becomes `lastNote`.
- The icons `highlight` and `highlight-tab` become `note` and `note-tab`, with the same drawings.
- `Note` becomes `HelperText`.
- Token comments: "Highlight-label swatch" becomes "Note-label swatch", "Quote in the desktop highlight list" becomes "…note list", and so on.

**PR B: additions.**

- **A missing page.** `page` becomes optional in `NoteRow` and `NoteCard`, and a missing page gets a designed treatment rather than a text swap, because neither page slot has room for words:
  - in `NoteRow`, the small caption above the 76 px number column reads "No page" instead of "Page", and the number slot stays empty;
  - in `NoteCard`, "No page" takes the place of "p. N" in the small header type;
  - in both, "No page" is real text, read by screen readers, not an empty slot (§3, Accessibility).

  The wording is "No page" rather than "Whole book", because a note without a page may be about a chapter, a theme or one character. The data only knows there is no page.
- **Dates.** New optional `date` and `edited` props on `NoteRow` and `NoteCard` show a muted date in the meta line, with "· edited …" after it when `edited` is set. The app passes them on every note.
- **Field helper line.** `Field` gains an optional `hint`, a small muted line under the control, used for "Optional" under the page field.
- **Page field clear button.** `TextInput` with `pageNumber` gains an optional clear (×) button, shown when it has a value, labelled "Clear page" for screen readers.
- **Sort control.** By page / By date, which could be the existing `SegmentedControl` at its small size, if it fits, with a `TextButton` beside it for Newest first / Oldest first. Otherwise it's a new pattern.

The api/ cards and the manifest in the zip are regenerated each time.

### 7. Copy and docs

**PR A:**

- **Landing page:** the feature tile is titled **Notes**, and the intro line ends "…and keep notes by page number or by voice."
- **Library:** the intro reads "…words, characters, ties and notes", the delete dialog says "{n} notes", and the book switcher's detail line uses the same wording.
- **README:**
  - the opening paragraph, §1's file list (`components/ Notes`, `offline.js` "notes captured with no signal") and the table names in §3;
  - §6, where Export my data is described: new exports carry `format: 2`. A file without `format` is format 1, from before notes: a bare array of books, each with `highlights`;
  - §2.2: the table names in "Check it worked" (`notes`, `note_labels`, `note_characters`), and an **"Already set up before notes?"** paragraph like the ones for earlier updates. It says to apply `…_notes_rename.sql` by either route, that it renames highlights to notes without changing any data, and to reload the app afterwards.
- **Tip about the new name:** a dismissible `HintBar` at the top of the Notes tab, on both platforms: "Highlights are now Notes: the same entries, with a new name." It shows until dismissed on that device, remembered the same way as the graph tip, and only in a book with a note written before PR A's release (a date fixed in the code), so new readers never see it.
- **RFC 0001 and RFC 0002** both name `highlights` in their sketches. Each gets a one-line note at the top pointing here. Their SQL is updated when they are picked up, not now. RFC 0002's "camera highlights" stays as it is until it's revised.

**PR B:**

- **Landing page:** the feature tile's text reads "Your thoughts, with a page and a quote when you want them. Typed or dictated."
- **Forms and drawer:** the wording in §3 and §4.
- **Tip about the optional page:** the same bar, shown once more to everyone, with new text: "Notes no longer need a page. Leave it empty to write about the whole book, a character or a theory."
- **README §2.2:** an "Already set up before notes without a page?" paragraph for `…_notes_features.sql`. It says the update makes the page optional, records when a note was last edited, and starts new books with a Theory label instead of Quote.

**PR C:**

- **Character drawer and phone tip:** the wording in §4.
- **README §2.2:** an "Already set up before facts became notes?" paragraph for `…_facts_to_notes.sql`. It says each character's quick facts become notes about that character, with a Fact label.

**The cleanup:** README §2.2 gets a short paragraph for `…_drop_character_cards.sql`, saying it converts anything left on the old cards and removes the old columns.

`setup.sql` is updated alongside each of the four migrations, so a new install always gets the current schema (§2).

## Security and privacy

- No policy changes meaning. The renames keep every policy attached to its table, and the policies' conditions are untouched.
- Function security is unchanged: `library_books` and `export_my_data` stay `security invoker`, and `seed_labels` stays `security definer` with a fixed `search_path`, as today. PR B's new `touch_note_updated_at()` is an ordinary `security invoker` trigger function, also with a fixed `search_path`. It only sets a column on the row being written, so RLS applies as before.
- Converting facts stays inside each book: a fact becomes a note in its character's book, with that book's Fact label, so the existing book-ownership policies cover the new rows.
- Dropping `note_cards` and `characters.notes` in the cleanup loses nothing. Anything left in them is converted first, in the same transaction, and only after no running code uses them.
- The check script keeps its recorded counts in a `migration_check` schema that the API doesn't expose, and drops it when the checks pass.
- The export now carries `format: 2`, so anyone holding old and new exports can tell them apart. Old exports are a top-level array with `highlights`; new ones are an object with `books[].notes`.

## Alternatives considered

| Alternative | Why not |
|---|---|
| Rename only in the UI, keep `highlights` in the database | Leaves a permanent translation layer for anyone reading the schema: queries, migrations, exports and future RFCs. Every future feature makes the rename more expensive. Today the schema has one reader and nothing built on it, so this is the cheapest moment there will be. |
| Ship everything in one release (this RFC's first draft) | One large pull request mixing a migration that breaks the old site with all the new interface. Hard to review, and hard to roll back. Splitting it puts all the deploy risk in a release with no behaviour change. |
| Two features: Highlights (page and quote required) and Notes (free) | Two lists, two forms, two sets of labels and two places to search. Readers already use both styles, choosing by book, so one kind of note with an optional quote and page fits how it's used. |
| Hide the page behind "+ Add page" | Less visible, so readers of long books would forget it. It was considered and declined: the field stays visible and says it is optional. |
| Stop remembering the page between saves | Fixes the wrong-page mistake, but makes the common case worse: several notes on the same page in a row. The clear button and the "Saved on p. 42" confirmation keep the convenience and catch the mistake. |
| Keep a `highlights` view over `notes` for a week, for tabs left open on the old version | Saves go through upserts with conflict targets, which would have to work through a view with a renamed column via the API. That is testable, but it's real work to protect a short window for a handful of invited readers. The rollout handles that window instead. |
| Rename the tables in several releases (add a new table, copy rows, switch, drop) | That's the safe way when many clients run old versions for weeks. Here the site and database deploy minutes apart, so one transaction is simpler and leaves nothing half-done. |
| Keep the cards as Quick facts beside notes (option A of open question 1) | Two places to write about a character, and a thought like "She is afraid of her aunt" fits either. One place was chosen, at the cost of the cards' drag order. |
| Turn the facts into notes in a later RFC | The drawer would keep two sections until then. A release of its own after PR B keeps the data migration apart from the rename and the features, without waiting for another RFC. |
| Drop `characters.notes` in the rename release | Every card save from a tab still on the old version would fail with "column not found". Stopping its use first and dropping it a week later costs one small extra migration. |

## Effort

| Part | Release | Estimate |
|---|---|---|
| Rename migration, `setup.sql`, check scripts, reverse migration, a test copy with seeded data | PR A | Half a day |
| Code and copy rename: `useBookData`, `offline.js` (including `queued()` converting old rows), `Characters.jsx` no longer using `characters.notes`, the drawer's Quick facts and Notes about headings, Library and switcher counts, export, the one-time tip | PR A | Half a day |
| Design system renames, artifact and zip regenerated | PR A | A quarter of a day |
| README (including §2.2), RFC 0001 and 0002 notes, check on desktop and phone | PR A | A quarter of a day |
| Features migration (optional page, `updated_at`, Theory label), `setup.sql`, its check and README §2.2 paragraph | PR B | Half a day |
| Form: optional page, clear button, "Saved on p. N" on both platforms, "Who is it about?", the placeholder and the editing hint | PR B | Half a day |
| Lists: By page / By date with its direction, remembered per book; dates and "edited" on every note; notes without a page first; the drawer's sort; the tip | PR B | Three quarters of a day |
| Character drawer: "+ Add note about Thi Ja" and the pre-filled note form | PR B | Half a day |
| Design system additions: missing page, `date` and `edited`, `Field` hint, clear button, sort control | PR B | Half a day |
| Facts-to-notes migration, `setup.sql`, its check and reverse, README §2.2 paragraph | PR C | Half a day |
| Drawer without Quick facts: remove the cards' section, form and reordering; phone tip; check on desktop and phone | PR C | Half a day |
| Cleanup: convert anything left, drop `note_cards` and `characters.notes`, `setup.sql`, its check and README §2.2 paragraph | Later | A quarter of a day |
| **Total** | | **About 5–5½ days** |

## Rollout

**PR A (the rename):**

1. **Build and test against the test copy** first:
   - run the check scripts around the migration;
   - queue a highlight offline with the old app, then open the new one: it shows with its text and is sent;
   - try the reverse migration;
   - check that a deliberate failure leaves nothing applied, for both routes ([Transactions](#transactions)).
2. **Pick a quiet moment.** Warn invited readers, if any are active, that the app will update for about 15 minutes and that they should reload after that.
3. **Back up:** `npx supabase db dump --data-only -f backup.sql`, plus the app's Export.
4. **Run `notes_migration_before.sql`**, apply the migration, then **run `notes_migration_check.sql`**. If it fails, apply the reverse migration, and restore the backup if that isn't enough. Don't deploy.
5. **Merge to `main`** right away. The build and deploy take about two minutes. On top of that, GitHub Pages lets browsers cache `index.html` for about 10 minutes, so someone who opens the app normally, without reloading, may get the old site for that long. Plan for a window of **up to about 12 minutes**.
6. **During that window**, anyone still on the old site talks to the new database:
   - the book list shows missing counts;
   - a save shows "Could not save the highlight. Try again in a moment." The note stays in the form, so nothing is lost silently;
   - rows already in the offline queue fail with a "table not found" error, which is neither a network nor a sign-in error, so they stay queued and the new site sends them;
   - character cards still save, because `characters.notes` is still there.

   Reloading after the deploy fixes all of these. The app has no service worker, so a reload always asks for the new page.
7. **After deploy,** with a hard reload (Cmd+Shift+R) so the checks don't run against a cached page:
   - check that the Library counts are right;
   - check that a note saves, and that a character card saves;
   - check that the export downloads with `format: 2`;
   - check that a new book gets its four labels;
   - check that the tip shows in a book with older notes, and doesn't come back after it's dismissed.

**PR B (the features):**

1. Apply the features migration and its check, then merge. The old site keeps working in between: it always sends a page, never sends `updated_at`, and a book it creates simply starts with Theory.
2. After deploy, hard reload, then check:
   - that a note saves with a page and without one, and that each says where it went;
   - that editing a note's words shows "edited", and changing only its label doesn't;
   - that each book keeps its own sort choice after a reload, and the drawer follows it;
   - that a new book starts with Clue, Theory, Question and Theme.

**PR C (facts become notes):**

1. On the test copy, with characters that have cards (some with a page, one with text left in `characters.notes`):
   - run the migration and its check, then try the reverse;
   - keep a tab open on PR B's version, save a card from it after the migration, and check that the cleanup converts it once, without duplicating facts converted earlier.
2. Back up, apply the migration and its check, then merge. A tab that hasn't reloaded shows Quick facts empty, and nothing is lost.
3. After deploy, hard reload, then check:
   - that Thi Ja's drawer has no Quick facts and lists her facts as Fact notes, in card order under By date, oldest first;
   - that the Notes tab shows them, and the Fact chip filters them;
   - that "+ Add note about Thi Ja" still works.

**About a week after PR C:** apply the cleanup migration and its check.

**Finally:** mark this RFC Implemented with all three pull requests linked, and add the pointer notes to RFC 0001 and 0002.

## Open questions

1. **Character cards and notes.** Keep the cards as Quick facts beside notes about a character, or turn them into notes? **Answered:** turn them into notes, in this RFC, as PR C. Each fact becomes a note about its character with a Fact label ([§4](#4-character-facts-become-notes)). The figure shows both options as they were weighed.

   ![Option A, after PR A and PR B (not chosen): Thi Ja's drawer has Quick facts, short cards saved on her in the order you drag them, with no label or date, shown only in the drawer; and Notes about Thi Ja, ordinary notes with labels and dates that also appear in the Notes tab, so it is not always clear which one to use. Option B, chosen for PR C: each fact becomes a note about her with a Fact label, dated in card order, giving one place to write and search; the drag order is not kept after that, and the facts are also listed in the Notes tab.](assets/0003-oq-1.svg)
2. **The default "Quote" label.** **Answered** ([UX 9](#ux-9)): new books start with Theory instead of Quote, because every note can carry a quote. Existing books keep their labels.
3. **Remembering the sort choice.** **Answered** ([UX 11](#ux-11)): per book on this device, with the control always visible above the list.
4. **Pageless notes in the page order.** **Answered:** first, as proposed.

## Review comments

### Triage (2026-12-04)

The order for working through both reviews: UX comments 1–15 and engineering comments E1–E15. The comments are ranked by three questions, in this order:

1. Does it change the *shape* of the plan, so that other comments depend on how it's settled?
2. Does it block acceptance?
3. Does it touch the same section as another comment, so they're cheaper to fix together?

**Update, 2026-12-05:** all four steps are done. All 30 comments are Accepted and folded into the design.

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

**What happened:** every comment was Accepted. UX 8's phone filter became a Non-goal, as expected. UX 15 was Accepted in full rather than Deferred, and UX 9 was Accepted.

### UX review (2026-12-04, Claude as UX reviewer)

**Verdict: accept with changes.** The direction is right, and the motivation is grounded in real use. But some details still assume a passage on a page, and the motivating case (observations about a character and the story, with no page) isn't yet fully served. Comments 1–4 should be resolved before this RFC is Accepted. Comments 5–10 are needed for sorting by date to actually help follow a theory. None of them change the migration.

Each comment says where it applies and starts as **Open**. When one is resolved, the author marks it **Accepted** (and changes the design above), **Declined** (with a reason) or **Deferred**.

#### Before accepting

<a id="ux-1"></a>**1. The remembered page will attach the wrong page to notes about the whole book.** *Applies to §3, Form.* Status: **Accepted** (2026-12-05).
Quick capture keeps the last page between saves. Write a note on p. 42, then a thought about the story, and the second note silently gets p. 42. This is the most likely mistake under the new design, and nobody notices it until later.
*Suggestion:* show a clear (×) button in the page field whenever it has a value. Make the confirmation say where the note went ("Saved on p. 42" / "Saved, no page") so a mistake shows up at once.

**Resolved in** [§3](#3-notes-without-a-page): a clear (×) button on the page field, and every save says "Saved on p. 42" or "Saved, no page", on both platforms.

![Left, as proposed: quick capture still shows page 42 from the previous note, the reader writes a thought about the whole story and saves, and the note is silently saved on page 42. Right, suggested: the page field has a clear button, and the confirmation says "Saved on p. 42" or "Saved, no page".](assets/0003-ux-1.svg)

<a id="ux-2"></a>**2. The page field is too narrow for its new label and placeholder.** *Applies to §3, Form; §6.* Status: **Accepted** (2026-12-05).
On phone the quick-capture page field is 84px wide, with 22px bold digits. "Whole book" won't fit as a placeholder, and "Page (optional)" will wrap or get cut off as a label. A placeholder also disappears as soon as you type, so it can't serve as a label. On desktop, "Whole book" won't fit in `HighlightRow`'s 26px page-number slot (76px wide) either.
*Suggestion:* keep the label as **Page**, with "Optional" as small helper text under the field (or "Page · optional" in the label's small type), and use "–" as the placeholder. Give `NoteRow` and `NoteCard` a proper design-system treatment for a missing page (for example, a small caption and an empty number slot), not a text swap.

**Resolved in** [§3](#3-notes-without-a-page) and [§6](#6-design-system): the label is "Page" with "Optional" under it and a dash as placeholder, and `NoteRow` and `NoteCard` get a designed missing-page treatment. Its caption says "No page" ([UX 5](#ux-5)).

![Left, as proposed: on phone the label "Page (optional)" overflows the 84 px page field and the placeholder "Whole book" is cut off; on desktop "Whole book" in the 26 px page numeral runs into the note text. Right, suggested: the label is "Page" with "Optional" underneath and a dash as placeholder; on desktop a missing page shows a small "No page" caption and an empty number slot.](assets/0003-ux-2.svg)

<a id="ux-3"></a>**3. The character drawer makes the motivating case ambiguous.** *Applies to §4; open question 1.* Status: **Accepted** (2026-12-05).
The drawer would show **Notes** (cards) above **Tagged in notes** (book notes). That gives two ways to write "an observation about Thi Ja", stored in two places, which is exactly the case this RFC was written for. Deferring it to open question 1 means shipping the confusion and seeing whether anyone complains.
*Suggestion*, with no data migration:
- add **"+ Add note about Thi Ja"** to the drawer's tagged section, opening the normal note form with the character already chosen and the page empty;
- rename the cards to something that says what they are for (for example "Quick facts" or "On the card"), so the Notes tab is clearly where your thinking goes.

**Resolved in** [§4](#4-character-facts-become-notes): the cards become "Quick facts" (chosen over "On the card"), and "Notes about Thi Ja" gets "+ Add note about Thi Ja", which opens the normal note form with Thi Ja chosen and no page.

**Update, 2026-12-05:** [open question 1](#open-questions) went further. PR C turns the quick facts into notes, so the drawer ends with one section, Notes about Thi Ja.

![Left, as proposed: the drawer for Thi Ja has a Notes section of cards and a Tagged in notes section, so an observation about her could go in either. Right, suggested: the cards become Quick facts, the second section becomes Notes about Thi Ja, and its "+ Add note about Thi Ja" action opens the normal note form with Thi Ja already chosen and the page empty.](assets/0003-ux-3.svg)

<a id="ux-4"></a>**4. "Who is in it?" assumes a scene from the book.** *Applies to §3; §4.* Status: **Accepted** (2026-12-05).
That question suits a passage. A note about a character isn't something the character is *in*; it's *about* them. The drawer would also say "Tagged", a third word for the same link.
*Suggestion:* one phrase everywhere. The form asks **"Who is it about?"** and the drawer section reads **"Notes about Thi Ja"**.

**Resolved in** [§3](#3-notes-without-a-page) and [§4](#4-character-facts-become-notes): "Who is it about?" in every form, and "Notes about Thi Ja" in the drawer.

![Left, as proposed: the note form asks "Who is in it?" for a note about Thi Ja, and the same link is called "in it", "tagged" and "tag" in different places. Right, suggested: the form asks "Who is it about?" and the drawer heading reads "Notes about Thi Ja".](assets/0003-ux-4.svg)

#### Should fix

<a id="ux-5"></a>**5. "Whole book" claims more than the data knows.** *Applies to §3, Lists; §6.* Status: **Accepted** (2026-12-05).
A note with no page might be about chapter 4, a theme or one character. The data only says there is no page.
*Suggestion:* use **"No page"** on individual notes. Either drop the divider in page order (an empty page slot reads clearly when every other row has one) or call it something like "Not tied to a page".

**Resolved in** [§3](#3-notes-without-a-page) and [§6](#6-design-system): a note without a page reads "No page" everywhere, and the divider is dropped. Those notes still come first in page order.

![Left, as proposed: notes without a page sit under a "Whole book" divider, including one about chapter 4. Right, suggested: the same notes show a small "No page" caption instead, with no divider.](assets/0003-ux-5.svg)

<a id="ux-6"></a>**6. "Newest first" is backwards for following a theory.** *Applies to §3, Lists.* Status: **Accepted** (2026-12-05).
A change of mind reads top to bottom from oldest to newest. Newest first is right for capture on phone, but not for review.
*Suggestion:* let the date order switch between newest and oldest, or name the option "By date" with a direction toggle.

**Resolved in** [§3](#3-notes-without-a-page): the sort control offers By page and By date, and By date has a button that switches between Newest first and Oldest first.

![Three notes labelled Theory, written on 12, 18 and 25 November. Left, as proposed: newest first lists the conclusion first, so the theory has to be read bottom to top. Right, suggested: "By date, oldest first" reads top to bottom in the order the thinking happened.](assets/0003-ux-6.svg)

<a id="ux-7"></a>**7. Show dates all the time.** *Applies to §3, Lists; §6.* Status: **Accepted** (2026-12-05).
Content that appears only in one sort order is disorienting, and a date helps in page order too ("when did I think that?").
*Suggestion:* show a muted date in the details line on every note, shortened on phone ("4 Dec").

**Resolved in** [§3](#3-notes-without-a-page) and [§6](#6-design-system): every note shows a muted date in both orders, plus "edited" when its words changed later ([E11](#e11)).

![Left, as proposed: notes show their date in newest-first order but not in page order. Right, suggested: every note shows a muted date in both orders.](assets/0003-ux-7.svg)

<a id="ux-8"></a>**8. Following a theory needs filters, and the phone has none.** *Applies to §3, Lists and Character drawer.* Status: **Accepted** (2026-12-05).
Following a theory means narrowing to one label or one character, then reading in date order. The drawer list sorts only by page, and the phone list can't filter at all.
*Suggestion:* the drawer list follows the same sort choice as the main list. Filtering by label on phone can wait, but list it as a known gap under Non-goals.

**Resolved in** [§3](#3-notes-without-a-page) and [Non-goals](#non-goals): the drawer has the same sort control, and it is the same setting as the main list. The missing phone label filter, and narrowing to a label and a character at once, are listed as a known gap.

![Left, as proposed: the main list can be sorted by date, but the character drawer always sorts by page, and the phone list has no label filter. Right, suggested: filter to the Theory label and Thi Ja, sort by date oldest first, and the drawer follows the same sort; the phone label filter is recorded as a known gap.](assets/0003-ux-8.svg)

<a id="ux-9"></a>**9. Replace the default "Quote" label with "Theory" for new books.** *Applies to open question 2.* Status: **Accepted** (2026-12-05).
With quotes a field on every note, the "Quote" label mostly repeats information. Meanwhile the reader tracks theories and has no label for them. **Theory**, combined with date order, gives theory tracking with nothing new to build. Existing books keep their labels.

**Resolved in** [§2](#2-the-migration) and [open question 2](#open-questions): PR B's migration starts new books with Clue, Theory, Question and Theme. Existing books keep their labels, and the quote field stays on every note.

![Left, as proposed: new books get Clue, Quote, Question and Theme, and a note with a quote labelled Quote says the same thing twice. Right, suggested: new books get Clue, Theory, Question and Theme, and Theory notes sorted by date show how a theory changed.](assets/0003-ux-9.svg)

<a id="ux-10"></a>**10. Tell people about the rename once.** *Applies to §7; Rollout.* Status: **Accepted** (2026-12-05).
Anyone who has used the app will open a book and find Highlights gone.
*Suggestion:* show a one-time dismissible `HintBar` on the Notes tab: "Highlights are now Notes. The page is optional, so you can write about the whole book."

**Resolved in** [§7](#7-copy-and-docs) and [Rollout](#rollout): the message is split by release, because the page becomes optional only in PR B. PR A shows "Highlights are now Notes" until dismissed, only in books with older notes. PR B shows the optional page once, to everyone.

![Left, as proposed: the Highlights tab is silently renamed Notes. Right, suggested: a dismissible tip bar on the Notes tab says "Highlights are now Notes. The page is optional, so you can write about the whole book."](assets/0003-ux-10.svg)

#### Smaller points

<a id="ux-11"></a>**11. Sort choice per book.** *Applies to open question 3.* Status: **Accepted** (2026-12-05).
Keep it per book, because the reader's habits differ by book length. That only works if the control is always visible above the list and shows the current choice.

**Resolved in** [§3](#3-notes-without-a-page) and [open question 3](#open-questions): the choice, including its direction, is kept per book on this device, and the control is always visible above the list, showing the current choice.

![Two books: a long novel listed by page and a short story listed by date. Left, the risk: the choice is hidden in a menu, so the order changes silently between books. Right, suggested: a visible By page / By date control above each list shows the current choice.](assets/0003-ux-11.svg)

<a id="ux-12"></a>**12. Landing page copy.** *Applies to §7.* Status: **Accepted** (2026-12-05).
"page, quote and thought, or a thought about the whole book; typed or dictated" is clunky. *Suggestion:* "Your thoughts, with a page and a quote when you want them. Typed or dictated."

**Resolved in** [§7](#7-copy-and-docs): the landing tile uses the suggested text, in PR B.

![Left, as proposed: the landing tile reads "Page, quote and thought, or a thought about the whole book; typed or dictated." and the note field placeholder is "What stuck with you?". Right, suggested: "Your thoughts, with a page and a quote when you want them. Typed or dictated." and "What are you thinking?".](assets/0003-ux-12-13.svg)

<a id="ux-13"></a>**13. Main field placeholder.** *Applies to §3, Form.* Status: **Accepted** (2026-12-05).
"What stuck with you?" still leans towards a passage. *Suggestion:* something like "What are you thinking?", which fits both kinds of note.

**Resolved in** [§3](#3-notes-without-a-page): the placeholder is "What are you thinking?" on every form.

*The image under [UX 12](#ux-12) shows this one too.*

<a id="ux-14"></a>**14. Accessibility.** *Applies to §3; §6.* Status: **Accepted** (2026-12-05).
- The sort control is a labelled radio group ("Sort notes").
- A missing page reads as text to screen readers, not as an empty cell.
- Each row's opening text says "No page" or "Page 42".

**Resolved in** [§3, Accessibility](#3-notes-without-a-page) and [§6](#6-design-system): all three, plus an accessible name for the Newest first / Oldest first button.

![The sort control is a radio group labelled "Sort notes". A note with no page is read as "No page. Theory. She's protecting her brother. 25 November." and a note with a page as "Page 42. Clue. ...", never as an empty cell.](assets/0003-ux-14.svg)

<a id="ux-15"></a>**15. Editing loses old thinking.** *Applies to §3, Lists.* Status: **Accepted** (2026-12-05).
If a reader rewrites a note when their theory changes, the old version is gone, and date order can't show the change. This RFC doesn't need to fix it, but the empty state or hint could suggest "Add a new note when your view changes."

**Resolved in** [§3](#3-notes-without-a-page) and [Non-goals](#non-goals): the empty state suggests a new note when your view changes, and the edit form says "Changed your mind? Add a new note instead, so you can see how your view changed." Keeping earlier versions of a note is a Non-goal.

![Left, the risk: one note rewritten twice keeps only its last version. Right, suggested: three separate notes, with a tip "Add a new note when your view changes", so date order shows how the theory changed.](assets/0003-ux-15.svg)

### Engineering review (2026-12-04, Claude as Principal Full Stack Engineer)

**Verdict: accept with changes.** Renaming the schema is the right call, and the migration approach is sound. Renaming in place keeps foreign keys, RLS policies, check constraints and triggers attached, and the RFC correctly recreates the functions whose bodies name the old tables. But checked against the code, the design misses three places the change breaks things. It also ships a migration that breaks the old site in the same release as harmless feature work. Comments E1–E5 block acceptance.

The UX comments are numbered 1–15, so these are numbered E1–E15, and they use the same statuses.

#### Blocking

<a id="e1"></a>**E1. Notes waiting offline would show up blank.** *Applies to §5.* Status: **Accepted** (2026-12-05).
§5 maps old queued rows (`note` to `body`) only when `flush` sends them. But `useBookData` also reads the queue to show waiting notes in the list ([`useBookData.js`](../../src/pages/useBookData.js), the `queued()` call in `reload`). The new list renders `body`, so a note queued before the upgrade appears with no text until it syncs, which could be hours if the reader is still offline.
*Suggestion:* convert old rows inside `queued()` in `offline.js`, so the list and `flush` both only ever see the new shape.

**Resolved in** [§5](#5-offline-queue): `queued()` converts old rows as it reads them, so the list and `flush()` both see `body`.

![A note queued by the old app is stored with a note field. Left, as proposed: flush converts note to body before sending, but the notes list reads the queue directly, renders body, and shows the waiting note with no text. Right, suggested: queued() converts old rows as it reads them, so the list and flush both get body.](assets/0003-e1.svg)

<a id="e2"></a>**E2. Dropping `characters.notes` breaks saving character cards.** *Applies to §1; §2; Effort.* Status: **Accepted** (2026-12-05).
[`Characters.jsx`](../../src/components/Characters.jsx) sends `notes: null` on every card save, and `cardsOf` still falls back to `c.notes`. Once the column is dropped, every card save from a tab running the old site fails with a "column not found" error, and the new code has to stop sending the field. Neither change is in the rename table or the effort table.
*Suggestion:* expand, then contract. The rename release stops writing and reading `characters.notes`, and a later release, a week or so after, drops the column (moving any leftover text into cards first, as §2 does).

**Resolved in** [Three releases](#three-releases), [§1](#1-what-gets-renamed) and [§2](#2-the-migration): PR A stops reading and writing the column, and a later migration drops it.

**Update, 2026-12-05:** the column is now dropped by the cleanup after PR C, together with `note_cards`, once any text in either has become a note.

![Left, as proposed: one release drops characters.notes, and a tab still running the old app fails every card save with "column notes does not exist". Right, suggested: release A stops the code reading and writing the column; about a week later a second release moves any leftover text into cards and drops it.](assets/0003-e2.svg)

<a id="e3"></a>**E3. Split this into two releases.** *Applies to §2; Effort; Rollout.* Status: **Accepted** (2026-12-05).
One migration breaks the old site (the renames) and one doesn't (the optional page). Bundling them with all the new interface makes one large PR that is hard to review and hard to roll back.
*Suggestion:*
- **PR A: rename only.** The database rename plus a mechanical code and design-system rename, with no change in behaviour, so "the app works exactly as before" is the test. This release carries all of the deploy-window risk.
- **PR B: features.** The optional page, sorting, the UX changes, `updated_at` (E11) and, later, the column drop (E2). The optional-page migration only relaxes a rule, and old code always sends a page, so applying it first and deploying afterwards breaks nothing.

**Resolved in** [Three releases](#three-releases), [§2](#2-the-migration), [Effort](#effort) and [Rollout](#rollout): PR A renames with no change in behaviour, and PR B adds the features.

![PR A renames everything (database, code, design system and copy) and stops using characters.notes, with no change in behaviour; it carries the deploy-window risk. PR B then adds the optional page, sorting, dates, updated_at and the UX changes; its migration only relaxes a rule, so it carries no risk to the old site.](assets/0003-e3.svg)

<a id="e4"></a>**E4. No rollback plan.** *Applies to Rollout.* Status: **Accepted** (2026-12-05).
The renames can be reversed, but the RFC doesn't say how or whether that has been tried.
*Suggestion:* write the reverse migration alongside the forward one, kept in the RFC or `docs/`, not in `supabase/migrations/`, and try it on the test copy. Right before applying for real, take your own backup (`npx supabase db dump --data-only -f backup.sql`, plus the app's Export). Don't assume the hosting plan's backups cover it.

**Resolved in** [§2, Reverse migrations](#reverse-migrations) and [Rollout](#rollout): a reverse migration for each step, tried on the test copy, and a backup taken right before applying.

![Back up with npx supabase db dump and the app's Export, apply the forward migration, run the check script. If it passes, merge and deploy. If it fails, apply the reverse migration, already tried on the test copy; if it is still wrong, restore the backup.](assets/0003-e4.svg)

<a id="e5"></a>**E5. Write the checks down as a script.** *Applies to §2, checks; Effort.* Status: **Accepted** (2026-12-05).
The repo has no tests, no CI checks and no lint. The "mock backend" in the effort table lives outside the repo. The checks in §2 exist only as prose.
*Suggestion:* commit `supabase/tests/notes_migration_check.sql`, made of `DO` blocks that raise an error when something is wrong. It should cover row counts against counts recorded beforehand, no function body mentioning highlight, no leftover `highlight*` index or constraint names, RLS for a second account, and four labels on a new book. Run it on the test copy before and after the migration, and on the real project right after applying it.

**Resolved in** [§2, Checks, as a script](#checks-as-a-script) and [Rollout](#rollout): `notes_migration_before.sql` and `notes_migration_check.sql`, run around the migration on the test copy and the real project.

![A committed SQL script made of DO blocks raises an error when the row counts change, when a function still names highlights, or when other checks fail. It runs on the test copy and on the real project: record counts, migrate, run the checks.](assets/0003-e5.svg)

#### Should fix

<a id="e6"></a>**E6. Rename indexes and constraints with code, not a hand-written list.** *Applies to §2.* Status: **Accepted** (2026-12-05).
The sketch leaves "…and likewise each constraint" to be filled in by hand. A missed name is merely untidy, while a mistyped one fails the whole migration (safely, since it rolls back).
*Suggestion:* use a `DO` block that loops over `pg_constraint` and `pg_indexes` for the three tables and swaps the `highlight` prefix for `note`. E5's script then confirms nothing is left over.

**Resolved in** [§2](#2-the-migration): a `DO` block renames every constraint, then every remaining index, on the three tables, replacing `highlight` with `note`. The reverse migration runs the same block the other way, and the check script looks for leftovers on every table.

![Left, as proposed: a hand-written list of renames, where a typo fails the migration and a forgotten name is left saying highlight. Right, suggested: a DO block loops over pg_constraint (and pg_indexes) and renames every highlight name to note.](assets/0003-e6.svg)

<a id="e7"></a>**E7. Recreated functions lose their permissions.** *Applies to §2.* Status: **Accepted** (2026-12-05).
Dropping and recreating `library_books()` relies on Supabase's default permissions to let `authenticated` call it again. That worked for collections, but it should be explicit.
*Suggestion:* add `grant execute on function library_books() to authenticated;` after recreating it.

**Resolved in** [§2](#2-the-migration): the migration grants execute on `library_books()` to `authenticated` right after recreating it, and so does the reverse migration. The other two functions use `create or replace`, which keeps their permissions.

![library_books() with execute granted to authenticated is dropped, which removes its permissions; the recreated function gets whatever the defaults give; an explicit grant execute to authenticated makes the need visible.](assets/0003-e7.svg)

<a id="e8"></a>**E8. Transactions differ between the two ways of applying migrations.** *Applies to §2.* Status: **Accepted** (2026-12-05).
The repo's existing migrations don't use `begin`/`commit`, but the sketch does. `npx supabase db push` may wrap each file in its own transaction, which an inner `commit` would end early. The SQL editor behaves differently.
*Suggestion:* on the test copy, check that a failure halfway through leaves nothing applied, for both routes in README §2.2, and match the repo's existing style.

**Resolved in** [§2, Transactions](#transactions) and [Rollout](#rollout): the migration has no `begin`/`commit`, like the existing ones, and a deliberate failure is tried by both routes on the test copy before building.

![With npx supabase db push, the CLI may wrap each file in a transaction, so the file's own commit could end it early and leave a later failure half-applied. The SQL editor behaves differently. Suggested: make a statement fail halfway on the test copy and check nothing was applied, for both routes.](assets/0003-e8.svg)

<a id="e9"></a>**E9. The deploy window is longer than "a minute or two".** *Applies to Rollout.* Status: **Accepted** (2026-12-05).
The Pages build and deploy takes about two minutes. On top of that, Pages lets browsers cache `index.html` for about 10 minutes, so someone opening the app normally, rather than reloading, may get the old site for that long. The app has no service worker, so a normal reload does fix it.
*Suggestion:* the rollout should say "up to about 10 minutes", and the post-deploy checks should use a hard reload.

**Resolved in** [Rollout](#rollout): plan for a window of up to about 12 minutes (the deploy plus the cached page), warn readers to reload after about 15, and run the post-deploy checks after a hard reload.

![A timeline. At 0:00 the migration is applied; until about 2:00 the old site talks to the new database and saves fail. From about 2:00 the new site is live and a reload gets it, but a normal open may serve the cached old page for up to about 10 more minutes. After about 12:00 everyone is on the new site.](assets/0003-e9.svg)

<a id="e10"></a>**E10. README §2.2 and `setup.sql` are missing from the plan.** *Applies to §7; Effort.* Status: **Accepted** (2026-12-05).
§7 lists README §1 and §3. But §2.2 has the "Check it worked" list of table names, and it needs an "Already set up before notes?" paragraph like the ones for earlier migrations. `setup.sql` is mentioned in §2 but not in the effort table.
*Suggestion:* add both to §7 and to the effort table.

**Resolved in** [§7](#7-copy-and-docs) and [Effort](#effort): README §2.2 gets its table names and an "Already set up before…" paragraph for each of the three migrations, and `setup.sql` is listed with each migration's row in the effort table.

![README §1 and §3 are in §7. README §2.2, with its table list and an "Already set up before notes?" paragraph, is missing. setup.sql is in §2 but not in the effort table. The mock backend lives outside the repo.](assets/0003-e10.svg)

<a id="e11"></a>**E11. Add `updated_at` while the table is being changed anyway.** *Applies to §3, Lists; UX comment 15.* Status: **Accepted** (2026-12-05).
Sorting by date and UX comment 15 (editing loses old thinking) both get better if the app knows when a note last changed. One column plus a trigger costs almost nothing in PR B. Adding it later means another migration.

**Resolved in** [§2](#2-the-migration) and [§3](#3-notes-without-a-page): PR B adds `updated_at`. Triggers set it to `created_at` on insert, so offline notes start unedited, and to now only when a note's words or page change. Lists show "edited" from it, and date order still sorts by when a note was written.

![Left, as proposed: a note edited on 3 December still shows 12 November, because only created_at is stored. Right, suggested: an updated_at column set by a trigger lets the note show "Written 12 Nov · edited 3 Dec".](assets/0003-e11.svg)

#### Nits

<a id="e12"></a>**E12. `library_books()` returns `notes` as a count.** *Applies to §1.* Status: **Accepted** (2026-12-05).
That matches the existing `chars`, `ties` and `words`, so keep it, but add a comment, because `b.notes` reads like a list.

**Resolved in** [§2](#2-the-migration): a comment under `library_books()`'s return columns says they are counts.

![The library_books() return type lists notes bigint alongside chars, ties and words, with a comment saying it is a count; in the app b.notes is a number, not an array.](assets/0003-e12.svg)

<a id="e13"></a>**E13. Renamed app identifiers are safe.** *Applies to §1.* Status: **Accepted** (2026-12-05).
`d.highlights` becomes `d.notes`, and the tab key `'hl'` becomes `'notes'`. Neither is stored nor part of a URL, so nothing outside the code depends on them. Checked.

**Resolved:** no change needed.

*No image: this comment needs no change.*

<a id="e14"></a>**E14. Renaming `Note` to `HelperText` isn't part of the feature.** *Applies to §6.* Status: **Accepted** (2026-12-05).
Fine to include, since the design system is being regenerated anyway. Put it in PR A with the other renames.

**Resolved in** [§6](#6-design-system): it is already one of PR A's renames.

![HighlightRow becomes NoteRow, HighlightCard NoteCard, lastHighlight lastNote, and the highlight icons note icons. Note becomes HelperText, which is not part of the feature but frees the name. All five go in PR A.](assets/0003-e14.svg)

<a id="e15"></a>**E15. Name the old export format.** *Applies to §7; Security and privacy.* Status: **Accepted** (2026-12-05).
`format: 2` implies that today's export is format 1. Say so in the README, so old files can be identified.

**Resolved in** [§7](#7-copy-and-docs): README §6 says that a file without `format` is format 1, a bare array of books with `highlights`.

![Format 1, today: a bare array of books with highlights and note fields. Format 2: an object with format 2, exported_at and books, each with notes and body. The README says a file without "format" is format 1.](assets/0003-e15.svg)

#### Estimate

The RFC's 2½–3 days covers what it describes. Add about half a day for E1, E2, E4 and E5, and about a day for UX comments 1–10. **About 3½–4½ days in total, over two PRs.**
