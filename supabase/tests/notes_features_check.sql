-- Run right after 20261206000000_notes_features.sql (RFC 0003, PR B), as the database owner (the SQL editor does).
-- Each block raises an error, which stops the script, when something is wrong. Nothing it writes is kept:
-- every test row is written inside a block that is then rolled back.
-- It needs nothing recorded beforehand: the migration changes no rows, apart from filling in updated_at.
-- When every check passes, it prints "notes features: all checks passed".

-- 1. The schema: the page is optional, updated_at is required, and both triggers are in place.
do $$
declare problems text;
begin
  select string_agg(what, '; ') into problems from (
    select 'notes.page is still required' as what from information_schema.columns
      where table_schema = 'public' and table_name = 'notes' and column_name = 'page' and is_nullable = 'NO'
    union all
    select 'notes.updated_at is missing' where not exists (select 1 from information_schema.columns
      where table_schema = 'public' and table_name = 'notes' and column_name = 'updated_at')
    union all
    select 'notes.updated_at can be empty' from information_schema.columns
      where table_schema = 'public' and table_name = 'notes' and column_name = 'updated_at' and is_nullable = 'YES'
    union all
    select 'trigger ' || t || ' is missing' from unnest(array['notes_updated_at_on_insert', 'notes_updated_at_on_edit']) t
      where not exists (select 1 from pg_trigger where tgrelid = 'public.notes'::regclass and tgname = t and not tgisinternal)
    union all
    select 'touch_note_updated_at() is security definer' from pg_proc where proname = 'touch_note_updated_at' and prosecdef
    union all
    select 'touch_note_updated_at() has no fixed search_path' from pg_proc
      where proname = 'touch_note_updated_at' and not coalesce(proconfig, '{}') @> array['search_path=public']
  ) x;
  if problems is not null then raise exception 'The notes table isn''t as PR B expects: %', problems; end if;
end $$;

-- 2. Every note written before the migration starts with updated_at = created_at.
do $$
declare n bigint;
begin
  select count(*) into n from notes where updated_at is distinct from created_at;
  if n > 0 then
    raise exception '% notes have an updated_at that differs from created_at. Run this check straight after the migration, before anyone edits a note.', n;
  end if;
end $$;

-- 3. The new rules, as a reader made up for the check, through the same role and claims the API uses:
--    a new book's labels, a note without a page, when updated_at moves, and privacy for the new kind of note.
do $$
declare
  a uuid := gen_random_uuid();   -- reader A
  b uuid := gen_random_uuid();   -- reader B
  book uuid; note uuid; queued_note uuid; other_label uuid;
  labels text; written timestamptz := now() - interval '3 hours';
  after_insert timestamptz; after_label timestamptz; after_retry timestamptz; after_edit timestamptz;
  pageless_saved boolean := false; page_zero_refused boolean := false;
  lib_notes bigint; export jsonb; seen_by_b int;
begin
  begin
    insert into auth.users (id, aud, role, email)
    values (a, 'authenticated', 'authenticated', 'features-check-a@example.invalid'),
           (b, 'authenticated', 'authenticated', 'features-check-b@example.invalid');

    perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', a::text, true);
    set local role authenticated;

    insert into books (title) values ('Notes features check') returning id into book;
    select string_agg(name, ', ' order by sort) into labels from note_labels where book_id = book;
    select id into other_label from note_labels where book_id = book and name = 'Theme';

    -- A note about the whole book: no page.
    insert into notes (book_id, page, body) values (book, null, 'The narrator is lying about the fire.') returning id into note;
    pageless_saved := true;

    -- A page that is given must still be 1 or more.
    begin
      insert into notes (book_id, page, body) values (book, 0, 'Page zero');
    exception when check_violation then page_zero_refused := true;
    end;

    -- A note queued offline three hours ago and sent now keeps its own time as updated_at.
    insert into notes (id, book_id, page, body, created_at)
    values (gen_random_uuid(), book, 42, 'Queued while offline.', written) returning id, updated_at into queued_note, after_insert;

    -- Changing only the label leaves updated_at alone.
    update notes set label_id = other_label where id = queued_note;
    select updated_at into after_label from notes where id = queued_note;

    -- An offline retry upserts the same row again, the way the app does: still no change.
    insert into notes (id, book_id, page, body, quote, label_id, created_at)
    values (queued_note, book, 42, 'Queued while offline.', null, other_label, written)
    on conflict (id) do update set book_id = excluded.book_id, page = excluded.page, body = excluded.body,
      quote = excluded.quote, label_id = excluded.label_id, created_at = excluded.created_at;
    select updated_at into after_retry from notes where id = queued_note;

    -- Changing the words moves it.
    update notes set body = 'Queued while offline, then rewritten.' where id = queued_note;
    select updated_at into after_edit from notes where id = queued_note;

    select l.notes into lib_notes from library_books() l where l.id = book;
    select export_my_data() into export;
    reset role;

    -- Reader B sees none of it, the note without a page included.
    perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', b::text, true);
    set local role authenticated;
    select count(*) into seen_by_b from notes where book_id = book;
    reset role;

    raise exception using errcode = 'RBCK1';   -- roll back everything above
  exception when sqlstate 'RBCK1' then null;
  end;

  if labels is distinct from 'Clue, Theory, Question, Theme' then
    raise exception 'A new book got the labels [%], not Clue, Theory, Question, Theme.', labels;
  end if;
  if not pageless_saved then raise exception 'A note without a page could not be saved.'; end if;
  if not page_zero_refused then raise exception 'A note on page 0 was accepted.'; end if;
  if after_insert is distinct from written then
    raise exception 'A note sent with created_at % got updated_at %, not the same time.', written, after_insert;
  end if;
  if after_label is distinct from written then raise exception 'Changing only the label moved updated_at to %.', after_label; end if;
  if after_retry is distinct from written then raise exception 'Upserting the same note again moved updated_at to %.', after_retry; end if;
  if after_edit is not distinct from written then raise exception 'Changing the words didn''t move updated_at.'; end if;
  if lib_notes is distinct from 2 then raise exception 'library_books() counted % notes, not 2.', lib_notes; end if;
  if (export->>'format') is distinct from '2'
     or not exists (select 1 from jsonb_array_elements(export->'books'->0->'notes') x
                    where x->'page' = 'null'::jsonb and x ? 'updated_at') then
    raise exception 'export_my_data() doesn''t list the note without a page, with its updated_at: %', left(export::text, 300);
  end if;
  if seen_by_b <> 0 then raise exception 'Reader B can see % of reader A''s notes.', seen_by_b; end if;
end $$;

select 'notes features: all checks passed' as result;
