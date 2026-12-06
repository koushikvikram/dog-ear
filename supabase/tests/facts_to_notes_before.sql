-- Run just before 20261207000000_facts_to_notes.sql (RFC 0003, PR C), in the SQL editor or with psql.
-- Records every quick fact on every character card, and any text left in the old characters.notes column,
-- so facts_to_notes_check.sql can check that each one became a note. The migration_check schema isn't exposed
-- through the API, so nothing here is ever readable by the app's users. facts_to_notes_check.sql drops the
-- schema when every check passes.

create schema if not exists migration_check;
revoke all on schema migration_check from public;

drop table if exists migration_check.facts_before;
create table migration_check.facts_before as
select c.id as character_id, c.book_id, f.ord::int as ord, f.body, f.page
from characters c
cross join lateral (
  select trim(card->>'text') as body, ord,
         case when (card->>'page') ~ '^[1-9][0-9]{0,8}$' then (card->>'page')::int end as page
  from jsonb_array_elements(c.note_cards) with ordinality as x(card, ord)
  union all
  select trim(c.notes), 0, null
) f
where coalesce(f.body, '') <> '';

select count(*) as facts, count(distinct character_id) as characters, count(distinct book_id) as books
from migration_check.facts_before;
