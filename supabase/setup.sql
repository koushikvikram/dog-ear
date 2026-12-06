-- Dog-Ear schema. Matches the "Dog-Ear: Data Model (Supabase)" document.
create extension if not exists pgcrypto;

create table books (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  title text not null check (length(title) between 1 and 200),
  author text check (length(author) <= 200),
  status text not null default 'Reading' check (status in ('Reading','Finished','Paused')),
  color text,
  last_opened_at timestamptz not null default now(),
  created_at timestamptz not null default now(),
  deleted_at timestamptz  -- set on delete, cleared by Undo
);

create table tie_types (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references books on delete cascade,
  name text not null check (length(name) between 1 and 60),
  color_index smallint not null default 0,  -- also picks the dash pattern
  unique (book_id, name)
);

create table characters (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references books on delete cascade,
  name text not null check (length(name) between 1 and 120),
  aliases text[] not null default '{}',
  profession text,
  first_page int,
  notes text,
  x real not null default 0,
  y real not null default 0
);

create table ties (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references books on delete cascade,
  from_character_id uuid not null references characters on delete cascade,
  to_character_id uuid not null references characters on delete cascade,
  tie_type_id uuid references tie_types on delete set null,  -- null = Untyped
  label text not null default '',
  check (from_character_id <> to_character_id)
);

create table words (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references books on delete cascade,
  word text not null check (length(word) between 1 and 80),
  created_at timestamptz not null default now()
);
create unique index words_book_word on words (book_id, lower(word));

create table note_labels (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references books on delete cascade,
  name text not null check (length(name) between 1 and 40),
  color_index smallint not null default 0,
  sort int not null default 0,
  unique (book_id, name)
);

-- A note: what the reader thinks, with the page and a quote from the book if they like.
create table notes (
  id uuid primary key default gen_random_uuid(),
  book_id uuid not null references books on delete cascade,
  page int check (page > 0),  -- null = no page: a note about the whole book, a character or a theory
  quote text,
  body text,
  check (coalesce(trim(quote), '') <> '' or coalesce(trim(body), '') <> ''),
  label_id uuid references note_labels on delete set null,  -- null = Unlabelled
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()  -- when the words or the page last changed (see the triggers below)
);

create table note_characters (
  note_id uuid not null references notes on delete cascade,
  character_id uuid not null references characters on delete cascade,
  primary key (note_id, character_id)
);

-- Shared dictionary cache (not per user)
create table dictionary (
  word text primary key check (word = lower(word)),
  entry jsonb not null,
  fetched_at timestamptz not null default now()
);

-- Admin flag
create table profiles (
  user_id uuid primary key references auth.users on delete cascade,
  is_admin boolean not null default false
);

-- Invite requests from visitors
create table invite_requests (
  id uuid primary key default gen_random_uuid(),
  email text not null check (length(email) <= 254 and email ~* '^[^@\s]+@[^@\s]+\.[^@\s]{2,}$'),
  note text check (length(note) <= 500),
  status text not null default 'pending' check (status in ('pending','approved','declined')),
  created_at timestamptz not null default now()
);
create unique index invite_requests_email on invite_requests (lower(email));

-- Indexes
create index on tie_types (book_id);
create index on characters (book_id);
create index on ties (book_id);
create index on ties (from_character_id);
create index on ties (to_character_id);
create index on notes (book_id, page);
create index on note_labels (book_id);
create index on note_characters (character_id);
create index on books (user_id, last_opened_at desc);

-- Every new book gets the four default labels
create function seed_labels() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  insert into note_labels (book_id, name, color_index, sort)
  values (new.id, 'Clue', 0, 0), (new.id, 'Theory', 1, 1), (new.id, 'Question', 2, 2), (new.id, 'Theme', 3, 3);
  return new;
end $$;
create trigger books_seed_labels after insert on books
  for each row execute function seed_labels();

-- A new note starts with updated_at = created_at, including a note queued offline, whose created_at
-- the app set hours earlier. An edit sets it to now.
create function touch_note_updated_at() returns trigger
  language plpgsql set search_path = public as $$
begin
  new.updated_at := case when tg_op = 'INSERT' then new.created_at else now() end;
  return new;
end $$;
create trigger notes_updated_at_on_insert before insert on notes
  for each row execute function touch_note_updated_at();
-- Only a change to what the note says counts: not its label, who it's about, or an offline retry of the same row.
create trigger notes_updated_at_on_edit before update on notes
  for each row
  when (old.body is distinct from new.body or old.quote is distinct from new.quote or old.page is distinct from new.page)
  execute function touch_note_updated_at();

-- A tie may only join two characters of the tie's own book
create function check_tie_books() returns trigger
  language plpgsql set search_path = public as $$
begin
  if (select count(*) from characters where id in (new.from_character_id, new.to_character_id) and book_id = new.book_id) <> 2 then
    raise exception 'tie characters must belong to the tie''s book';
  end if;
  return new;
end $$;
create trigger ties_same_book before insert or update on ties
  for each row execute function check_tie_books();

-- Every account gets a profile row (is_admin false until you flip it by hand)
create function handle_new_user() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (user_id) values (new.id) on conflict do nothing;
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function handle_new_user();
insert into profiles (user_id) select id from auth.users on conflict do nothing;
-- Row Level Security: the anon key is public, so this is the only wall between users.

create function is_admin() returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce((select is_admin from profiles where user_id = (select auth.uid())), false)
$$;

create function owns_book(b uuid) returns boolean
  language sql stable security invoker as $$
  select exists (select 1 from books where id = b and user_id = (select auth.uid()))
$$;

alter table books enable row level security;
create policy own_books on books for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

alter table tie_types enable row level security;
create policy own_tie_types on tie_types for all to authenticated
  using (owns_book(book_id)) with check (owns_book(book_id));

alter table characters enable row level security;
create policy own_characters on characters for all to authenticated
  using (owns_book(book_id)) with check (owns_book(book_id));

alter table ties enable row level security;
create policy own_ties on ties for all to authenticated
  using (owns_book(book_id)) with check (owns_book(book_id));

alter table words enable row level security;
create policy own_words on words for all to authenticated
  using (owns_book(book_id)) with check (owns_book(book_id));

alter table note_labels enable row level security;
create policy own_note_labels on note_labels for all to authenticated
  using (owns_book(book_id)) with check (owns_book(book_id));

alter table notes enable row level security;
create policy own_notes on notes for all to authenticated
  using (owns_book(book_id)) with check (owns_book(book_id));

alter table note_characters enable row level security;
create policy own_note_characters on note_characters for all to authenticated
  using (exists (select 1 from notes n where n.id = note_id and owns_book(n.book_id)))
  with check (exists (select 1 from notes n where n.id = note_id and owns_book(n.book_id)));

alter table dictionary enable row level security;
create policy read_dictionary on dictionary for select to authenticated using (true);

alter table profiles enable row level security;
create policy read_own_profile on profiles for select to authenticated
  using (user_id = (select auth.uid()));

alter table invite_requests enable row level security;
-- visitors may add a pending request and nothing else
create policy anyone_can_request on invite_requests
  for insert to anon with check (status = 'pending');
create policy admin_reads_requests on invite_requests
  for select to authenticated using (is_admin());
create policy admin_updates_requests on invite_requests
  for update to authenticated using (is_admin()) with check (is_admin());
-- Functions called from the browser with supabase.rpc()

create function library_books()
returns table (id uuid, title text, author text, status text, color text, last_opened_at timestamptz,
               last_note_at timestamptz, chars bigint, ties bigint, notes bigint, words bigint)
language sql stable security invoker as $$
  select b.id, b.title, b.author, b.status, b.color, b.last_opened_at,
    (select max(created_at) from notes where book_id = b.id),
    (select count(*) from characters where book_id = b.id),
    (select count(*) from ties where book_id = b.id),
    (select count(*) from notes where book_id = b.id),
    (select count(*) from words where book_id = b.id)
  from books b where b.deleted_at is null order by b.last_opened_at desc
$$;

create function create_book(p_title text, p_author text default null,
                            p_status text default 'Reading', p_copy_from uuid default null)
returns uuid language plpgsql security invoker as $$
declare new_id uuid;
begin
  insert into books (title, author, status) values (p_title, nullif(trim(p_author), ''), p_status) returning id into new_id;
  if p_copy_from is not null then
    insert into tie_types (book_id, name, color_index)
    select new_id, name, color_index from tie_types where book_id = p_copy_from;
  end if;
  return new_id;
end $$;

create function export_my_data() returns jsonb
language sql stable security invoker as $$
  select coalesce(jsonb_agg(to_jsonb(b) || jsonb_build_object(
    'tie_types',  (select coalesce(jsonb_agg(t), '[]') from tie_types t where t.book_id = b.id),
    'characters', (select coalesce(jsonb_agg(c), '[]') from characters c where c.book_id = b.id),
    'ties',       (select coalesce(jsonb_agg(x), '[]') from ties x where x.book_id = b.id),
    'words',      (select coalesce(jsonb_agg(w), '[]') from words w where w.book_id = b.id),
    'labels',     (select coalesce(jsonb_agg(l), '[]') from note_labels l where l.book_id = b.id),
    'notes',      (select coalesce(jsonb_agg(to_jsonb(n) || jsonb_build_object('character_ids',
                    (select coalesce(jsonb_agg(nc.character_id), '[]') from note_characters nc
                     where nc.note_id = n.id))), '[]') from notes n where n.book_id = b.id)
  )), '[]')
  from books b where b.deleted_at is null
$$;

create function cache_definition(p_word text, p_entry jsonb) returns void
  language sql security definer set search_path = public as $$
  insert into dictionary (word, entry)
  select lower(p_word), p_entry where length(p_entry::text) < 20000
  on conflict (word) do nothing
$$;
revoke all on function cache_definition from public;
grant execute on function cache_definition to authenticated;

-- Design system support: book cover colours and dictionary suggestions as you type.

-- create_book now stores the cover colour the app picks (the design's book-cover order).
drop function if exists create_book(text, text, text, uuid);
create function create_book(p_title text, p_author text default null,
                            p_status text default 'Reading', p_copy_from uuid default null,
                            p_color text default null)
returns uuid language plpgsql security invoker as $$
declare new_id uuid;
begin
  insert into books (title, author, status, color)
  values (p_title, nullif(trim(p_author), ''), p_status, nullif(trim(p_color), ''))
  returning id into new_id;
  if p_copy_from is not null then
    insert into tie_types (book_id, name, color_index)
    select new_id, name, color_index from tie_types where book_id = p_copy_from;
  end if;
  return new_id;
end $$;

-- Give existing books a cover colour: blue, yellow, green, pink, violet, cyan, coral, sand, in creation order per reader.
with ordered as (
  select id, (row_number() over (partition by user_id order by created_at) - 1) % 8 as n
  from books where color is null
)
update books b
set color = (array['#8fb0ff','#ffd166','#5fd49a','#ff9ecb','#b79cf0','#5fd0e6','#ff8f86','#c9b79c'])[o.n + 1]
from ordered o where b.id = o.id;

alter table books add constraint books_color_hex check (color is null or color ~ '^#[0-9a-fA-F]{6}$');

-- Prefix search over the shared dictionary cache (word like 'abc%').
create index if not exists dictionary_word_prefix on dictionary (word text_pattern_ops);

-- Two-way ties and character notes as cards.

-- A tie can point both ways (A <-> B). Its one label reads for both ("rivals", "siblings").
alter table ties add column if not exists both_ways boolean not null default false;

-- A character's notes become a list of cards, in the reader's order: [{ "id", "text", "page" }].
-- Since RFC 0003, PR C (20261207000000_facts_to_notes.sql), these cards are notes about the character with a
-- Fact label, and the app no longer reads or writes this column or characters.notes. Both stay, empty, until
-- the cleanup migration drops them; a new install has nothing in them to convert.
alter table characters add column if not exists note_cards jsonb not null default '[]'::jsonb;
alter table characters add constraint characters_note_cards_array check (jsonb_typeof(note_cards) = 'array');

-- Each existing note becomes that character's first card. The old column stays (empty) for older app versions;
-- the app no longer uses it, and it is removed once anything left in it has become a note.
update characters
set note_cards = jsonb_build_array(jsonb_build_object('id', gen_random_uuid(), 'text', trim(notes), 'page', null)),
    notes = null
where coalesce(trim(notes), '') <> '' and note_cards = '[]'::jsonb;

-- Collections: a reader's own shelves. A book can be in any number of them, or none.

create table collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references auth.users on delete cascade,
  name text not null check (length(trim(name)) between 1 and 60),
  color_index smallint not null default 0,
  sort int not null default 0,
  created_at timestamptz not null default now()
);
create unique index collections_user_name on collections (user_id, lower(name));
create index on collections (user_id, sort);

-- Which books are in which collections. Deleting a collection removes only these rows, never the books.
create table book_collections (
  book_id uuid not null references books on delete cascade,
  collection_id uuid not null references collections on delete cascade,
  added_at timestamptz not null default now(),
  primary key (book_id, collection_id)
);
create index on book_collections (collection_id);

create function owns_collection(c uuid) returns boolean
  language sql stable security invoker as $$
  select exists (select 1 from collections where id = c and user_id = (select auth.uid()))
$$;

alter table collections enable row level security;
create policy own_collections on collections for all to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- A link needs both sides to be the reader's: their book, their collection.
alter table book_collections enable row level security;
create policy own_book_collections on book_collections for all to authenticated
  using (owns_book(book_id) and owns_collection(collection_id))
  with check (owns_book(book_id) and owns_collection(collection_id));

-- library_books also returns each book's collections (its return type changes, so drop and recreate).
drop function if exists library_books();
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

-- create_book can put the new book straight into collections.
drop function if exists create_book(text, text, text, uuid, text);
create function create_book(p_title text, p_author text default null,
                            p_status text default 'Reading', p_copy_from uuid default null,
                            p_color text default null, p_collections uuid[] default '{}')
returns uuid language plpgsql security invoker as $$
declare new_id uuid;
begin
  insert into books (title, author, status, color)
  values (p_title, nullif(trim(p_author), ''), p_status, nullif(trim(p_color), ''))
  returning id into new_id;
  if p_copy_from is not null then
    insert into tie_types (book_id, name, color_index)
    select new_id, name, color_index from tie_types where book_id = p_copy_from;
  end if;
  insert into book_collections (book_id, collection_id)
  select new_id, c from unnest(coalesce(p_collections, '{}')) c
  on conflict do nothing;
  return new_id;
end $$;

-- Set exactly which collections a book is in, in one transaction, so a failure never leaves it half-moved.
create function set_book_collections(p_book uuid, p_collections uuid[])
returns void language plpgsql security invoker as $$
begin
  delete from book_collections
  where book_id = p_book and not (collection_id = any (coalesce(p_collections, '{}')));
  insert into book_collections (book_id, collection_id)
  select p_book, c from unnest(coalesce(p_collections, '{}')) c
  on conflict do nothing;
end $$;

-- The export names each book's collections, and says what it is: { format, exported_at, books: [...] }.
-- Format 1, from before notes, was a bare array of books, each with highlights.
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

-- Daily purge of books deleted more than a day ago (cascades to everything under them).
-- If this line fails, enable pg_cron first: Dashboard > Database > Extensions > pg_cron.
create extension if not exists pg_cron;
select cron.schedule('purge-deleted-books', '15 3 * * *',
  $$ delete from books where deleted_at < now() - interval '1 day' $$);
