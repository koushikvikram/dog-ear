# Trying the notes rename on a local test copy

RFC 0003 asks for PR A's migration to be tried on a test copy before the real project ([Rollout](../../docs/rfcs/0003-notes-instead-of-highlights.md#rollout), step 1). The free plan has no room for a second hosted project, so the test copy is the **local Supabase stack** in Docker: the same Postgres, Auth and Studio, on your machine only.

| File | What it's for |
|---|---|
| `notes_test_copy.sh` | Resets the local database to just before the rename and loads the sample data. Run it before each test. |
| `notes_test_seed.sql` | The sample data: two readers, five books (one deleted), highlights with and without labels and tags, a custom label, character cards, leftover `characters.notes` text, a tie, words and a collection. |
| `notes_migration_before.sql`, `notes_migration_check.sql` | The checks to run around the migration, here and on the real project. |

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
   The last one should end with `notes rename: all checks passed`. `supabase db push` with no flags applies to the local stack; the real project needs `--remote`.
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

## Afterwards

`supabase stop` stops the local stack and keeps its data. `git worktree remove ../dog-ear-main` removes the old app's checkout.
