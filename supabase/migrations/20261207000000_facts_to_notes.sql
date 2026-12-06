-- Quick facts become notes (RFC 0003, PR C). Each card on a character, and any text left in the old
-- characters.notes column, becomes a note about that character with the book's Fact label. Nothing is lost.
-- The two columns stay, emptied, until the cleanup about a week later, so a tab still on the previous version
-- can't fail; anything it writes there in the meantime is converted then, by these same statements.
-- No begin/commit, like the other migrations: both ways of applying it run the file as one transaction.

-- What was converted, so the reverse can turn exactly these notes back into cards. It lives in its own schema,
-- which the API doesn't expose and the app's roles can't use. The cleanup drops it.
create schema if not exists migration_history;
revoke all on schema migration_history from public;
create table if not exists migration_history.facts_to_notes (
  note_id uuid primary key,
  character_id uuid not null,
  ord int not null,           -- 0 for text from characters.notes, then 1, 2, … in card order
  card jsonb,                 -- the card as it was, or null for text from characters.notes
  old_text text,              -- the characters.notes text as it was, or null for a card
  converted_at timestamptz not null default now()
);
create table if not exists migration_history.fact_labels (label_id uuid primary key);

-- What to convert. A fact that already has a matching Fact note about its character is skipped, so the
-- cleanup can run the same statements again without making duplicates.
create temporary table facts as
select gen_random_uuid() as note_id, c.id as character_id, c.book_id, f.page, f.body, f.ord::int as ord, f.card, f.old_text
from characters c
cross join lateral (
  select case when (card->>'page') ~ '^[1-9][0-9]{0,8}$' then (card->>'page')::int end as page,
         trim(card->>'text') as body, ord, card, null::text as old_text
  from jsonb_array_elements(c.note_cards) with ordinality as x(card, ord)
  union all
  select null, trim(c.notes), 0, null, c.notes     -- leftover text first, then the cards in their dragged order
) f
where coalesce(f.body, '') <> ''
  and not exists (
    select 1 from notes n
    join note_characters nc on nc.note_id = n.id
    join note_labels l on l.id = n.label_id
    where nc.character_id = c.id and l.name = 'Fact' and n.body = f.body and n.page is not distinct from f.page);

-- A Fact label in every book with something to convert: teal, after its other labels. A book that already
-- has a label called Fact uses that one.
with made as (
  insert into note_labels (book_id, name, color_index, sort)
  select b.book_id, 'Fact', 6, (select coalesce(max(sort), -1) + 1 from note_labels l where l.book_id = b.book_id)
  from (select distinct book_id from facts) b
  on conflict (book_id, name) do nothing
  returning id
)
insert into migration_history.fact_labels (label_id) select id from made;

-- The notes, a millisecond apart in card order, so By date, oldest first, keeps the order you dragged.
-- The insert trigger sets updated_at to the same time, so none of them reads as edited.
insert into notes (id, book_id, page, body, label_id, created_at)
select f.note_id, f.book_id, f.page, f.body, l.id, now() + make_interval(secs => f.ord / 1000.0)
from facts f join note_labels l on l.book_id = f.book_id and l.name = 'Fact';

insert into note_characters (note_id, character_id)
select note_id, character_id from facts;

insert into migration_history.facts_to_notes (note_id, character_id, ord, card, old_text)
select note_id, character_id, ord, card, old_text from facts;

update characters set note_cards = '[]', notes = null
where note_cards <> '[]' or notes is not null;

drop table facts;
