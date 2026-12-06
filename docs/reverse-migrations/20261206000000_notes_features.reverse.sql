-- Reverse of supabase/migrations/20261206000000_notes_features.sql (RFC 0003, PR B).
-- Kept here, not in supabase/migrations/, so it never runs by accident. Apply it the same way as the migration
-- (the SQL editor, or psql with --single-transaction), then redeploy the previous site.
--
-- The page can be made required again only while every note still has one. Once a reader has saved a note
-- without a page, this stops at the first statement and changes nothing: keep the page optional, and roll
-- back only the app code (the previous app reads such a note fine; it just shows an empty page).

alter table notes alter column page set not null;

drop trigger notes_updated_at_on_edit on notes;
drop trigger notes_updated_at_on_insert on notes;
drop function touch_note_updated_at();
alter table notes drop column updated_at;

-- New books start with Quote again. Books created in the meantime keep Theory.
create or replace function seed_labels() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  insert into note_labels (book_id, name, color_index, sort)
  values (new.id, 'Clue', 0, 0), (new.id, 'Quote', 1, 1), (new.id, 'Question', 2, 2), (new.id, 'Theme', 3, 3);
  return new;
end $$;

notify pgrst, 'reload schema';
