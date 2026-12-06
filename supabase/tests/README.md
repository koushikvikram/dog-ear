# Trying the notes migrations on a local test copy

RFC 0003 asks for each migration to be tried on a test copy before the real project ([Rollout](../../docs/rfcs/0003-notes-instead-of-highlights.md#rollout), step 1). The free plan has no room for a second hosted project, so the test copy is the **local Supabase stack** in Docker: the same Postgres, Auth and Studio, on your machine only.

| File | What it's for |
|---|---|
| `notes_test_copy.sh` | Resets the local database to just before the rename and loads the sample data. Run it before each test. With `--after-rename` it also applies the rename, so the database is where the real project is before PR B; with `--after-features` it applies PR B's migration as well, which is where PR C starts. |
| `notes_test_seed.sql` | The sample data: two readers, five books (one deleted), highlights with and without labels and tags, a custom label, character cards, leftover `characters.notes` text, a tie, words and a collection. |
| `notes_migration_before.sql`, `notes_migration_check.sql` | The checks to run around the rename (PR A), here and on the real project. |
| `facts_to_notes_before.sql`, `facts_to_notes_check.sql` | The checks to run around `20261207000000_facts_to_notes.sql` (PR C): every quick fact, and any leftover `characters.notes` text, becomes a Fact note about its character, in card order. |
| `notes_features_check.sql` | The check to run after `20261206000000_notes_features.sql` (PR B): notes without a page, `updated_at`, Theory for new books. It needs nothing recorded beforehand. |

## Setting up

The local stack needs Docker running. These commands run from the repo root.

```bash
supabase start
```

```bash
supabase/tests/notes_test_copy.sh
```

To run SQL files against the local database (there's no `psql` on this Mac, so this uses the one inside the container):

```bash
alias localsql='docker exec -i supabase_db_dog-ear psql -U postgres -d postgres -v ON_ERROR_STOP=1'
```

To run the app against the local stack instead of the real project (the variables take priority over `.env.local`):

```bash
eval "$(supabase status -o env | grep -E '^(API_URL|ANON_KEY)=')" && VITE_SUPABASE_URL=$API_URL VITE_SUPABASE_ANON_KEY=$ANON_KEY npx vite --port 5173 --strictPort
```

Sign in as `reader-a@example.test` or `reader-b@example.test` with **I have an invite**. The sign-in email lands in Mailpit, at http://127.0.0.1:54324. Keep the app on port 5173 for both versions: the redirect after sign-in expects it, and the offline queue lives in the browser's storage for that address.

## The tests

### 1. The migration and its checks, with an old offline queue

1. `supabase/tests/notes_test_copy.sh`
2. Start the **old** app (on `main`), from a separate checkout so this branch stays as it is. The first time:
   ```bash
   git worktree add ../dog-ear-main main && cd ../dog-ear-main && npm ci
   ```
   Then start it with the command under [Setting up](#setting-up), from `../dog-ear-main`.
3. Sign in as reader A and open *The Left Hand of Darkness*. In the browser's developer tools, set the network to **Offline**, save a highlight (say page 250, "Queued before the rename"), and check that it shows as waiting. Close the tab and stop the old app.
4. Record the counts, apply the migration, and check it:
   ```bash
   localsql < supabase/tests/notes_migration_before.sql
   ```
   ```bash
   supabase db push
   ```
   ```bash
   localsql < supabase/tests/notes_migration_check.sql
   ```
   The last one should end with `notes rename: all checks passed`. `supabase db push` with no flags applies to the local stack; the real project needs `--remote`. From PR B on, `db push` here applies the PR B migration as well; the check accepts that (a new book then gets Theory rather than Quote), and `localsql < supabase/tests/notes_features_check.sql` checks the rest.
5. Start the **new** app (this branch), with the network back online, and sign in as reader A. Check that:
   - Your books shows 7 notes for *The Left Hand of Darkness*, 2 for *Piranesi* and none for *Middlemarch*;
   - the queued note shows with its text and is then sent:
     ```bash
     echo "select page, body from notes where page = 250;" | localsql
     ```
   - the tip shows on the Notes tab and stays away after you close it and reload;
   - Genly's drawer has Quick facts (2) and Notes about Genly (2), and Argaven's leftover text isn't shown;
   - the export downloads with `"format": 2`.

### 2. The reverse migration

Straight after test 1:

```bash
localsql < docs/reverse-migrations/20261205000000_notes_rename.reverse.sql
```

```bash
echo "select to_regclass('public.highlights') as old_name, to_regclass('public.notes') as new_name, (select count(*) from highlights) as rows;" | localsql
```

Expect `highlights`, an empty `new_name` and 13 rows (12 seeded plus the queued one). The CLI still lists the migration as applied, so reset before the next test.

### 3. A failure halfway, through `supabase db push`

This uses a copy of the `supabase/` folder, so the real migration file is never edited:

```bash
supabase/tests/notes_test_copy.sh
```

```bash
rm -rf /tmp/notes-fail && mkdir /tmp/notes-fail && cp -R supabase /tmp/notes-fail/ && printf '\nselect 1/0;\n' >> /tmp/notes-fail/supabase/migrations/20261205000000_notes_rename.sql
```

```bash
supabase db push --workdir /tmp/notes-fail
```

It should fail with `division by zero`. Then:

```bash
echo "select to_regclass('public.highlights') as old_name, to_regclass('public.notes') as new_name;" | localsql
```

Expect `highlights` and an empty `new_name`, and `supabase migration list` should still show `20261205000000` as not applied. If any part of the rename stuck, don't use `db push` for this migration, and README §2.2 should say so.

### 4. A failure halfway, through the SQL editor

The hosted SQL editor can only be tried on the real project, so try it with a probe that touches no app data. Paste this into the SQL editor at supabase.com and run it:

```sql
create table _tx_probe (x int);
select 1/0;
```

Then run `select to_regclass('public._tx_probe');`. If it's empty, the editor rolled back the whole paste, and it's safe for the migration. If the table is there, drop it with `drop table _tx_probe;`, and don't use the SQL editor for this migration.

### 5. Notes without a page, sorting and dates (PR B)

1. Start from where the real project is now, after the rename:
   ```bash
   supabase/tests/notes_test_copy.sh --after-rename
   ```
2. Apply the migration and check it:
   ```bash
   supabase db push
   ```
   ```bash
   localsql < supabase/tests/notes_features_check.sql
   ```
   It should end with `notes features: all checks passed`.
3. Start the app (this branch) and sign in as reader A. On the desktop and at phone size (375 × 812), check that:
   - a note saved with no page shows "Saved, no page" with Undo, is stored with an empty page, and is listed as "No page";
   - Undo takes the note away again and puts its words back in the form;
   - a note with a page shows "Saved on p. 142" and the page stays in the field; the × clears it;
   - By date with Newest first / Oldest first is remembered after a reload, separately for each book;
   - editing a note's words shows "edited" next to its date, and changing only its label doesn't;
   - "+ Add note about Genly" in Genly's drawer (or sheet) opens the note form with Genly chosen.
   ```bash
   echo "select page, body, created_at = updated_at as unedited from notes order by updated_at desc limit 5;" | localsql
   ```

### 6. The PR B reverse

While any note has no page, the reverse should stop at its first statement and change nothing:

```bash
localsql --single-transaction < docs/reverse-migrations/20261206000000_notes_features.reverse.sql
```

Expect `column "page" of relation "notes" contains null values`. To see it go all the way, give every note a page first (`update notes set page = 1 where page is null;`), run it again, and `select column_name from information_schema.columns where table_name = 'notes' and column_name = 'updated_at';` should return nothing. Reset before the next test.

### 7. Facts become notes (PR C)

1. Start from where the real project is before PR C:
   ```bash
   supabase/tests/notes_test_copy.sh --after-features
   ```
2. Record the facts, apply the migration, and check it:
   ```bash
   localsql < supabase/tests/facts_to_notes_before.sql
   ```
   ```bash
   supabase db push
   ```
   ```bash
   localsql < supabase/tests/facts_to_notes_check.sql
   ```
   The first prints 5 facts on 4 characters in 2 books; the last should end with `facts to notes: all checks passed`.
3. Start the app (this branch) and sign in as reader A. In *The Left Hand of Darkness*, check that:
   - the Notes tab has a teal **Fact 4** chip, and choosing it lists "Envoy of the Ekumen" (p. 1), "Left his ship in orbit", "Exiled for treason" (p. 92) and "Mad, and afraid of the Envoy", each with its character;
   - Genly's drawer (and, at phone size, his sheet) has no Quick facts, and Notes about Genly lists his two facts; By date, oldest first, has "Envoy of the Ekumen" before "Left his ship in orbit";
   - the phone tip on the graph reads "Tap a character to see their notes and ties…".

### 8. The PR C reverse, and the cleanup's second run

Straight after test 7, the reverse puts every card back:

```bash
localsql --single-transaction < docs/reverse-migrations/20261207000000_facts_to_notes.reverse.sql
```

```bash
echo "select name, note_cards, notes from characters order by name;" | localsql
```

Genly has his two cards again, Estraven and Sethe one each, and Argaven his text; there are no Fact notes or labels. Applying the migration again (`localsql --single-transaction < supabase/migrations/20261207000000_facts_to_notes.sql`, with the before-script first) converts them again.

To see the cleanup's second run skip what it has already converted, put a stale copy of a card back, the way a tab on the previous version could, and run the migration's statements again:

```bash
echo "update characters set note_cards = jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'text', 'Exiled for treason', 'page', 92), jsonb_build_object('id', gen_random_uuid(), 'text', 'A new fact', 'page', null)) where name = 'Estraven';" | localsql
```

```bash
localsql --single-transaction < supabase/migrations/20261207000000_facts_to_notes.sql
```

Estraven should have two Fact notes: "Exiled for treason" once, and "A new fact".

The reverse refuses, and changes nothing, once any converted note has been edited, relabelled, retagged or deleted. Try it by editing one in the app, then running the reverse: it stops with `… have been edited, relabelled, retagged or deleted since`.

## Afterwards

`supabase stop` stops the local stack and keeps its data. `git worktree remove ../dog-ear-main` removes the old app's checkout.
