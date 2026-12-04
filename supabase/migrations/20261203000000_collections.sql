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

-- The export names each book's collections; its shape is otherwise unchanged.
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
