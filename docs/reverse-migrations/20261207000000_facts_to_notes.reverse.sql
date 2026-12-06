-- Reverse of supabase/migrations/20261207000000_facts_to_notes.sql (RFC 0003, PR C).
-- Kept here, not in supabase/migrations/, so it never runs by accident. Apply it the same way as the migration
-- (the SQL editor, or psql with --single-transaction), then redeploy the previous site.
--
-- It turns the notes the migration made back into cards, in their order, and deletes those notes. It works only
-- while they are untouched. Once a reader has edited, relabelled, retagged or deleted one, it stops at the first
-- block and changes nothing: keep them as notes, and roll back only the app code (the previous app shows Quick
-- facts empty, and every fact is still in Notes).

do $$
declare changed bigint;
begin
  if to_regclass('migration_history.facts_to_notes') is null then
    raise exception 'There is no record of what the migration converted (migration_history.facts_to_notes), so there is nothing to undo.';
  end if;
  select count(*) into changed
  from migration_history.facts_to_notes h
  left join notes n on n.id = h.note_id
  where n.id is null
     or n.updated_at <> n.created_at
     or not exists (select 1 from note_labels l where l.id = n.label_id and l.name = 'Fact')
     or (exists (select 1 from characters c where c.id = h.character_id)
         and (select array_agg(nc.character_id) from note_characters nc where nc.note_id = n.id) is distinct from array[h.character_id]);
  if changed > 0 then
    raise exception '% of the converted notes have been edited, relabelled, retagged or deleted since. Keep them as notes and roll back only the app code.', changed;
  end if;
end $$;

-- The cards go back in front of any a tab on the previous version has written since, and the leftover text
-- goes back into characters.notes.
update characters c
set note_cards = coalesce((select jsonb_agg(h.card order by h.ord) from migration_history.facts_to_notes h
                           where h.character_id = c.id and h.card is not null), '[]'::jsonb) || c.note_cards,
    notes = coalesce((select h.old_text from migration_history.facts_to_notes h
                      where h.character_id = c.id and h.card is null limit 1), c.notes)
where exists (select 1 from migration_history.facts_to_notes h where h.character_id = c.id);

delete from notes where id in (select note_id from migration_history.facts_to_notes);

-- The Fact labels the migration added go too, unless a reader has used one since.
delete from note_labels l
where l.id in (select label_id from migration_history.fact_labels)
  and not exists (select 1 from notes n where n.label_id = l.id);

drop schema migration_history cascade;
