-- Run right after 20261207000000_facts_to_notes.sql (RFC 0003, PR C), as the database owner (the SQL editor does).
-- Needs facts_to_notes_before.sql to have run just before the migration.
-- Each block raises an error, which stops the script, when something is wrong. Nothing it writes is kept.
-- When every check passes, the last lines drop migration_check, and the script prints
-- "facts to notes: all checks passed".

-- 1. Every fact became a Fact note about its character, with the same text and page, and nothing else was added.
do $$
declare missing bigint; before_n bigint; converted bigint;
begin
  if to_regclass('migration_check.facts_before') is null then
    raise exception 'Run facts_to_notes_before.sql before the migration: there are no facts to compare with.';
  end if;
  if to_regclass('migration_history.facts_to_notes') is null then
    raise exception 'migration_history.facts_to_notes is missing: has 20261207000000_facts_to_notes.sql run?';
  end if;
  select count(*) into missing from migration_check.facts_before f
  where not exists (
    select 1 from notes n
    join note_characters nc on nc.note_id = n.id
    join note_labels l on l.id = n.label_id
    where nc.character_id = f.character_id and l.name = 'Fact' and n.body = f.body and n.page is not distinct from f.page);
  if missing > 0 then raise exception '% facts have no matching Fact note about their character.', missing; end if;

  select count(*) into before_n from migration_check.facts_before;
  select count(*) into converted from migration_history.facts_to_notes;
  if converted <> before_n then
    raise exception 'The migration made % notes from % facts. (A fact that already had a matching Fact note is skipped.)', converted, before_n;
  end if;
end $$;

-- 2. The cards and the old column are empty, and each converted note is untouched and about one character.
do $$
declare left_cards bigint; left_text bigint; odd bigint;
begin
  select count(*) filter (where note_cards <> '[]'), count(*) filter (where notes is not null)
    into left_cards, left_text from characters;
  if left_cards > 0 or left_text > 0 then
    raise exception '% characters still have cards and % still have text in characters.notes.', left_cards, left_text;
  end if;
  select count(*) into odd from migration_history.facts_to_notes h join notes n on n.id = h.note_id
  where n.updated_at <> n.created_at
     or (select array_agg(nc.character_id) from note_characters nc where nc.note_id = n.id) is distinct from array[h.character_id];
  if odd > 0 then raise exception '% converted notes read as edited, or aren''t about exactly their character.', odd; end if;
end $$;

-- 3. Each book with facts has exactly one Fact label; a new one is teal (colour 6) and comes after the others.
do $$
declare bad text;
begin
  select string_agg(b.book_id::text || ' has ' || coalesce(n::text, 'no') || ' Fact labels', '; ') into bad from (
    select f.book_id, (select count(*) from note_labels l where l.book_id = f.book_id and l.name = 'Fact') as n
    from (select distinct book_id from migration_check.facts_before) f
  ) b where n <> 1;
  if bad is not null then raise exception '%', bad; end if;
  select string_agg(l.book_id::text, ', ') into bad from migration_history.fact_labels m join note_labels l on l.id = m.label_id
  where l.color_index <> 6 or l.sort < (select max(sort) from note_labels o where o.book_id = l.book_id);
  if bad is not null then raise exception 'The new Fact label isn''t teal or isn''t last in books %.', bad; end if;
end $$;

-- 4. A character's facts, by date oldest first, are in the order the cards were dragged (leftover text first).
do $$
declare bad bigint;
begin
  select count(*) into bad from (
    select f.character_id,
           array_agg(f.body order by f.ord) as was,
           (select array_agg(n.body order by n.created_at) from migration_history.facts_to_notes h join notes n on n.id = h.note_id
             where h.character_id = f.character_id) as now
    from migration_check.facts_before f group by f.character_id
  ) x where was is distinct from now;
  if bad > 0 then raise exception '% characters have their facts in a different order by date.', bad; end if;
end $$;

-- 5. Privacy: the app's roles can't reach the record of what was converted, the owner sees the new notes
--    through the API's rules, and someone else sees none of them.
do $$
declare owner uuid; book uuid; expected bigint; seen bigint; seen_other bigint;
begin
  if has_schema_privilege('anon', 'migration_history', 'usage') or has_schema_privilege('authenticated', 'migration_history', 'usage') then
    raise exception 'The app''s roles can use the migration_history schema.';
  end if;
  select f.book_id, count(*) into book, expected from migration_check.facts_before f group by f.book_id order by count(*) desc limit 1;
  if book is null then return; end if;   -- nothing was converted
  select user_id into owner from books where id = book;
  begin
    perform set_config('request.jwt.claims', json_build_object('sub', owner, 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', owner::text, true);
    set local role authenticated;
    select count(*) into seen from notes n join note_labels l on l.id = n.label_id where n.book_id = book and l.name = 'Fact';
    reset role;
    perform set_config('request.jwt.claims', json_build_object('sub', gen_random_uuid(), 'role', 'authenticated')::text, true);
    perform set_config('request.jwt.claim.sub', gen_random_uuid()::text, true);
    set local role authenticated;
    select count(*) into seen_other from notes where book_id = book;
    reset role;
    raise exception using errcode = 'RBCK1';
  exception when sqlstate 'RBCK1' then null;
  end;
  if seen < expected then raise exception 'The book''s owner sees % of its % Fact notes.', seen, expected; end if;
  if seen_other <> 0 then raise exception 'Another reader can see % of the book''s notes.', seen_other; end if;
end $$;

drop schema migration_check cascade;
select 'facts to notes: all checks passed' as result;
