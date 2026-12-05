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
