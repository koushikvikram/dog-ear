-- Run right after 20261205000000_notes_rename.sql (RFC 0003, PR A), as the database owner (the SQL editor does).
-- Each block raises an error, which stops the script, when something is wrong. Nothing it writes is kept:
-- every test row is written inside a block that is then rolled back.
-- When every check passes, the last line drops migration_check, and the script prints "notes rename: all checks passed".

-- 1. Every row is still there, under its new name.
do $$
declare r record; now_n bigint;
begin
  if to_regclass('migration_check.counts_before') is null then
    raise exception 'Run notes_migration_before.sql before the migration: there are no counts to compare with.';
  end if;
  for r in select name, n from migration_check.counts_before loop
    execute format('select count(*) from %I', r.name) into now_n;
    if now_n <> r.n then
      raise exception '% has % rows, but the highlight table had % before the migration.', r.name, now_n, r.n;
    end if;
  end loop;
end $$;

-- 2. Nothing is still called highlight: tables, columns, indexes, constraints, policies, and function bodies
--    (which are stored as text, so a missed one would fail only when it's next called).
do $$
declare left_over text;
begin
  select string_agg(what, ', ') into left_over from (
    select 'table ' || table_name as what from information_schema.tables
      where table_schema = 'public' and table_name like '%highlight%'
    union all
    select 'column ' || table_name || '.' || column_name from information_schema.columns
      where table_schema = 'public' and (column_name like '%highlight%' or (table_name = 'notes' and column_name = 'note'))
    union all
    select 'index ' || indexname from pg_indexes where schemaname = 'public' and indexname like '%highlight%'
    union all
    select 'constraint ' || conname from pg_constraint c join pg_namespace s on s.oid = c.connamespace
      where s.nspname = 'public' and conname like '%highlight%'
    union all
    select 'policy ' || policyname from pg_policies
      where schemaname = 'public' and (policyname like '%highlight%' or policyname in ('own_hl_chars', 'own_labels'))
    union all
    select 'function ' || proname || '()' from pg_proc p join pg_namespace s on s.oid = p.pronamespace
      where s.nspname = 'public' and (prosrc ilike '%highlight%' or prosrc ~ '\mhl\M')
  ) x;
  if left_over is not null then
    raise exception 'Still named after highlights: %', left_over;
  end if;
end $$;

-- 3. A new book still gets its four labels, and the functions the app calls still run.
-- 4. One reader's notes are invisible to another, and can't be written into the other's book.
-- Both use two readers made up for the check, inside a block that is rolled back at the end.
do $$
declare
  a uuid := gen_random_uuid();   -- reader A
  b uuid := gen_random_uuid();   -- reader B
  book uuid; note uuid; ch uuid; lbl uuid;
  labels text; seen_by_a int; seen_by_b int; links_b int; labels_b int; lib_notes bigint; export jsonb;
  blocked boolean := false;
begin
  begin
    insert into auth.users (id, aud, role, email)
    values (a, 'authenticated', 'authenticated', 'notes-check-a@example.invalid'),
           (b, 'authenticated', 'authenticated', 'notes-check-b@example.invalid');

    insert into books (user_id, title) values (a, 'Notes migration check') returning id into book;
    select string_agg(name, ', ' order by sort) into labels from note_labels where book_id = book;
    select id into lbl from note_labels where book_id = book and name = 'Clue';

    insert into characters (book_id, name) values (book, 'Thi Ja') returning id into ch;
    insert into notes (book_id, page, body, label_id) values (book, 42, 'She is protecting her brother.', lbl)
    returning id into note;
    insert into note_characters (note_id, character_id) values (note, ch);

    -- As reader A, through the same role and claims the API uses.
    perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', a::text, true);
    set local role authenticated;
    select count(*) into seen_by_a from notes where id = note;
    select l.notes into lib_notes from library_books() l where l.id = book;
    select export_my_data() into export;
    reset role;

    -- As reader B.
    perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', b::text, true);
    set local role authenticated;
    select count(*) into seen_by_b from notes where id = note;
    select count(*) into links_b from note_characters where note_id = note;
    select count(*) into labels_b from note_labels where book_id = book;
    begin
      insert into notes (book_id, page, body) values (book, 1, 'Written into someone else''s book');
    exception when insufficient_privilege then blocked := true;
    end;
    reset role;

    raise exception using errcode = 'RBCK1';   -- roll back everything above
  exception when sqlstate 'RBCK1' then null;
  end;

  -- Quote after the rename; Theory once 20261206000000_notes_features.sql has run too (RFC 0003, PR B).
  if labels is null or labels not in ('Clue, Quote, Question, Theme', 'Clue, Theory, Question, Theme') then
    raise exception 'A new book got the labels [%], not Clue, Quote (or Theory), Question, Theme.', labels;
  end if;
  if seen_by_a <> 1 then raise exception 'Reader A can''t see their own note.'; end if;
  if lib_notes is distinct from 1 then raise exception 'library_books() counted % notes, not 1.', lib_notes; end if;
  if (export->>'format') is distinct from '2' or jsonb_typeof(export->'books') <> 'array'
     or (export->'books'->0->'notes'->0->>'body') is distinct from 'She is protecting her brother.'
     or jsonb_array_length(export->'books'->0->'notes'->0->'character_ids') <> 1 then
    raise exception 'export_my_data() doesn''t have the format 2 shape: %', left(export::text, 300);
  end if;
  if seen_by_b <> 0 or links_b <> 0 or labels_b <> 0 then
    raise exception 'Reader B can see reader A''s book: % notes, % tags, % labels.', seen_by_b, links_b, labels_b;
  end if;
  if not blocked then raise exception 'Reader B could write a note into reader A''s book.'; end if;
end $$;

-- Every check passed.
drop schema migration_check cascade;
select 'notes rename: all checks passed' as result;
