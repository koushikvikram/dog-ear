-- Notes without a page, when a note last changed, and Theory as a default label (RFC 0003, PR B).
-- The site on the previous version keeps working against it: it always sends a page, never sends updated_at,
-- and a book it creates simply starts with Theory. No begin/commit, like the other migrations: both ways of
-- applying it run the file as one transaction.

-- The page becomes optional. A page that is given is still 1 or more: the existing check allows null.
alter table notes alter column page drop not null;

-- When the words or the page last changed. Existing notes start at the time they were written.
alter table notes add column updated_at timestamptz;
update notes set updated_at = created_at;
alter table notes alter column updated_at set default now(), alter column updated_at set not null;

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

-- Only a change to what the note says counts. Saving it unchanged, changing only its label or who it's
-- about, or an offline retry upserting the same row again leaves updated_at alone.
create trigger notes_updated_at_on_edit before update on notes
  for each row
  when (old.body is distinct from new.body or old.quote is distinct from new.quote or old.page is distinct from new.page)
  execute function touch_note_updated_at();

-- New books start with Theory where they had Quote: every note can carry a quote, so a Quote label
-- repeats it. Existing books keep their labels.
create or replace function seed_labels() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  insert into note_labels (book_id, name, color_index, sort)
  values (new.id, 'Clue', 0, 0), (new.id, 'Theory', 1, 1), (new.id, 'Question', 2, 2), (new.id, 'Theme', 3, 3);
  return new;
end $$;

notify pgrst, 'reload schema';   -- let the API see the new column at once (sent when the transaction commits)
