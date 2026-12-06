-- Reverse of supabase/migrations/20261205000000_notes_rename.sql (RFC 0003, PR A): notes go back to being highlights.
-- Kept here, not in supabase/migrations/, so it never runs by accident. Apply it the same way as the migration
-- (the SQL editor, or psql with --single-transaction), then redeploy the previous site.
-- No data changes either way: only names, and the functions that use them.

alter table notes rename to highlights;
alter table highlights rename column body to note;
alter table note_labels rename to highlight_labels;
alter table note_characters rename to highlight_characters;
alter table highlight_characters rename column note_id to highlight_id;

-- The same catalog loop as the migration, with the replacement reversed. Only names that start with the
-- table's name are touched, so nothing else with "note" in it changes.
do $$
declare r record;
begin
  for r in
    select conrelid::regclass as tbl, conname
    from pg_constraint
    where conrelid in ('highlights'::regclass, 'highlight_labels'::regclass, 'highlight_characters'::regclass)
      and conname like 'note%'
  loop
    execute format('alter table %s rename constraint %I to %I', r.tbl, r.conname, replace(r.conname, 'note', 'highlight'));
  end loop;

  for r in
    select indexname
    from pg_indexes
    where schemaname = 'public' and tablename in ('highlights', 'highlight_labels', 'highlight_characters')
      and indexname like 'note%'
  loop
    execute format('alter index %I rename to %I', r.indexname, replace(r.indexname, 'note', 'highlight'));
  end loop;
end $$;

alter policy own_notes on highlights rename to own_highlights;
alter policy own_note_characters on highlight_characters rename to own_hl_chars;
alter policy own_note_labels on highlight_labels rename to own_labels;

-- The functions exactly as 20260101000000_schema.sql and 20261203000000_collections.sql left them.
create or replace function seed_labels() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  insert into highlight_labels (book_id, name, color_index, sort)
  values (new.id, 'Clue', 0, 0), (new.id, 'Quote', 1, 1), (new.id, 'Question', 2, 2), (new.id, 'Theme', 3, 3);
  return new;
end $$;

drop function if exists library_books();
create function library_books()
returns table (id uuid, title text, author text, status text, color text, last_opened_at timestamptz,
               last_highlight_at timestamptz, chars bigint, ties bigint, hl bigint, words bigint, collection_ids uuid[])
language sql stable security invoker as $$
  select b.id, b.title, b.author, b.status, b.color, b.last_opened_at,
    (select max(created_at) from highlights where book_id = b.id),
    (select count(*) from characters where book_id = b.id),
    (select count(*) from ties where book_id = b.id),
    (select count(*) from highlights where book_id = b.id),
    (select count(*) from words where book_id = b.id),
    (select coalesce(array_agg(bc.collection_id order by bc.added_at), '{}') from book_collections bc where bc.book_id = b.id)
  from books b where b.deleted_at is null order by b.last_opened_at desc
$$;
grant execute on function library_books() to authenticated;

create or replace function export_my_data() returns jsonb
language sql stable security invoker as $$
  select coalesce(jsonb_agg(to_jsonb(b) || jsonb_build_object(
    'collections', (select coalesce(jsonb_agg(c.name order by c.sort, c.name), '[]')
                    from book_collections bc join collections c on c.id = bc.collection_id where bc.book_id = b.id),
    'tie_types',  (select coalesce(jsonb_agg(t), '[]') from tie_types t where t.book_id = b.id),
    'characters', (select coalesce(jsonb_agg(c), '[]') from characters c where c.book_id = b.id),
    'ties',       (select coalesce(jsonb_agg(x), '[]') from ties x where x.book_id = b.id),
    'words',      (select coalesce(jsonb_agg(w), '[]') from words w where w.book_id = b.id),
    'labels',     (select coalesce(jsonb_agg(l), '[]') from highlight_labels l where l.book_id = b.id),
    'highlights', (select coalesce(jsonb_agg(to_jsonb(h) || jsonb_build_object('character_ids',
                    (select coalesce(jsonb_agg(hc.character_id), '[]') from highlight_characters hc
                     where hc.highlight_id = h.id))), '[]') from highlights h where h.book_id = b.id)
  )), '[]')
  from books b where b.deleted_at is null
$$;

notify pgrst, 'reload schema';
