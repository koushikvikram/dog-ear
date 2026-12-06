-- Sample data for trying RFC 0003 migrations on the local Supabase stack (never on the real project).
-- Expects a local database reset to just before the migration under test, e.g.
--   supabase db reset --version 20261203000000 --no-seed
-- and two confirmed readers, reader-a@example.test and reader-b@example.test (see the runbook).
-- Safe to run again: it first removes both readers' books and collections.
--
-- Reader A has:
--   The Left Hand of Darkness: 7 highlights (one with no label, one with a custom Motif label,
--     some tagged with one or two characters), 3 characters (cards with and without a page, and
--     Argaven with text left in the old characters.notes column), a two-way tie, two words;
--   Piranesi: 2 highlights, in the Favourites collection;
--   Middlemarch: nothing yet;
--   a deleted book with a highlight, which no count should include.
-- Reader B has Beloved: 2 highlights, one tagged with Sethe, whose card has a page.

do $$
declare
  a uuid := (select id from auth.users where email = 'reader-a@example.test');
  b uuid := (select id from auth.users where email = 'reader-b@example.test');
  lhod uuid; pir uuid; mid uuid; gone uuid; bel uuid; fav uuid;
  genly uuid; estraven uuid; argaven uuid; sethe uuid; ally uuid; motif uuid;
  h uuid;
  lbl text := 'select id from highlight_labels where book_id = $1 and name = $2';
  l uuid;
begin
  if a is null or b is null then
    raise exception 'Create reader-a@example.test and reader-b@example.test first (see the runbook).';
  end if;

  delete from books where user_id in (a, b);
  delete from collections where user_id in (a, b);

  -- Reader A
  insert into books (user_id, title, author, status, last_opened_at, created_at)
  values (a, 'The Left Hand of Darkness', 'Ursula K. Le Guin', 'Reading', now() - interval '1 hour', now() - interval '30 days')
  returning id into lhod;
  insert into books (user_id, title, author, status, last_opened_at, created_at)
  values (a, 'Piranesi', 'Susanna Clarke', 'Finished', now() - interval '9 days', now() - interval '40 days')
  returning id into pir;
  insert into books (user_id, title, author, status, last_opened_at, created_at)
  values (a, 'Middlemarch', 'George Eliot', 'Paused', now() - interval '3 days', now() - interval '20 days')
  returning id into mid;
  insert into books (user_id, title, author, status, created_at, deleted_at)
  values (a, 'A book I removed', 'Someone', 'Reading', now() - interval '50 days', now() - interval '5 days')
  returning id into gone;

  insert into collections (user_id, name, color_index, sort) values (a, 'Favourites', 2, 0) returning id into fav;
  insert into book_collections (book_id, collection_id) values (pir, fav);

  insert into highlight_labels (book_id, name, color_index, sort) values (lhod, 'Motif', 5, 4) returning id into motif;

  insert into characters (book_id, name, aliases, profession, first_page, x, y, note_cards)
  values (lhod, 'Genly Ai', '{Genry}', 'Envoy', 1, -160, 0,
          jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'text', 'Envoy of the Ekumen', 'page', 1),
                            jsonb_build_object('id', gen_random_uuid(), 'text', 'Left his ship in orbit', 'page', null)))
  returning id into genly;
  insert into characters (book_id, name, profession, first_page, x, y, note_cards)
  values (lhod, 'Estraven', 'Prime minister', 5, 160, 0,
          jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'text', 'Exiled for treason', 'page', 92)))
  returning id into estraven;
  insert into characters (book_id, name, profession, first_page, x, y, notes)
  values (lhod, 'Argaven', 'King of Karhide', 3, 0, 160, 'Mad, and afraid of the Envoy')   -- text left in the old column
  returning id into argaven;

  insert into tie_types (book_id, name, color_index) values (lhod, 'Ally', 1) returning id into ally;
  insert into ties (book_id, from_character_id, to_character_id, tie_type_id, label, both_ways)
  values (lhod, genly, estraven, ally, 'cross the ice together', true);

  insert into words (book_id, word, created_at) values (lhod, 'kemmer', now() - interval '20 days'), (lhod, 'shifgrethor', now() - interval '18 days');

  execute lbl into l using lhod, 'Quote';
  insert into highlights (book_id, page, quote, note, label_id, created_at)
  values (lhod, 12, 'Light is the left hand of darkness', 'The title, spoken at last', l, now() - interval '12 days');
  execute lbl into l using lhod, 'Clue';
  insert into highlights (book_id, page, note, label_id, created_at)
  values (lhod, 40, 'Estraven is protecting Genly, not plotting against him', l, now() - interval '8 days') returning id into h;
  insert into highlight_characters values (h, genly), (h, estraven);
  execute lbl into l using lhod, 'Question';
  insert into highlights (book_id, page, note, label_id, created_at)
  values (lhod, 57, 'Why does the king fear the Envoy?', l, now() - interval '7 days') returning id into h;
  insert into highlight_characters values (h, argaven);
  execute lbl into l using lhod, 'Theme';
  insert into highlights (book_id, page, note, label_id, created_at)
  values (lhod, 101, 'Loyalty to a country vs loyalty to a person', l, now() - interval '5 days');
  insert into highlights (book_id, page, note, label_id, created_at)
  values (lhod, 150, 'The ice again: every crossing is a test', motif, now() - interval '3 days') returning id into h;
  insert into highlight_characters values (h, genly);
  insert into highlights (book_id, page, quote, label_id, created_at)
  values (lhod, 220, 'To oppose something is to maintain it.', null, now() - interval '2 days');   -- no label, quote only
  execute lbl into l using lhod, 'Clue';
  insert into highlights (book_id, page, note, label_id, created_at)
  values (lhod, 233, 'He calls him by his first name only now', l, now() - interval '1 day') returning id into h;
  insert into highlight_characters values (h, estraven);

  execute lbl into l using pir, 'Quote';
  insert into highlights (book_id, page, quote, note, label_id, created_at)
  values (pir, 5, 'The Beauty of the House is immeasurable', 'He means every word', l, now() - interval '35 days');
  execute lbl into l using pir, 'Question';
  insert into highlights (book_id, page, note, label_id, created_at)
  values (pir, 88, 'Who is the Other, really?', l, now() - interval '30 days');

  execute lbl into l using gone, 'Clue';
  insert into highlights (book_id, page, note, label_id, created_at)
  values (gone, 3, 'In a deleted book: no count should include this', l, now() - interval '45 days');

  -- Reader B
  insert into books (user_id, title, author, status, last_opened_at, created_at)
  values (b, 'Beloved', 'Toni Morrison', 'Reading', now() - interval '1 day', now() - interval '10 days')
  returning id into bel;
  insert into characters (book_id, name, first_page, x, y, note_cards)
  values (bel, 'Sethe', 1, 0, 0, jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'text', 'Escaped from Sweet Home', 'page', 8)))
  returning id into sethe;
  execute lbl into l using bel, 'Clue';
  insert into highlights (book_id, page, note, label_id, created_at)
  values (bel, 3, '124 was spiteful: the house is a character', l, now() - interval '9 days');
  execute lbl into l using bel, 'Theme';
  insert into highlights (book_id, page, note, label_id, created_at)
  values (bel, 42, 'Memory as something you trip over', l, now() - interval '4 days') returning id into h;
  insert into highlight_characters values (h, sethe);
end $$;

-- What was loaded, for comparing with the app and with notes_migration_before.sql.
select u.email, b.title, b.deleted_at is not null as deleted,
       (select count(*) from highlights x where x.book_id = b.id) as highlights,
       (select count(*) from highlight_labels x where x.book_id = b.id) as labels,
       (select count(*) from characters x where x.book_id = b.id) as characters
from books b join auth.users u on u.id = b.user_id
order by u.email, b.created_at;
