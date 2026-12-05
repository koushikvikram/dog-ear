-- Run just before 20261205000000_notes_rename.sql (RFC 0003, PR A), in the SQL editor or with psql.
-- Records how many rows the highlight tables hold, so notes_migration_check.sql can compare after the rename.
-- The migration_check schema isn't exposed through the API, so these counts are never readable by the app's users.
-- notes_migration_check.sql drops the schema when every check passes.

create schema if not exists migration_check;
revoke all on schema migration_check from public;

drop table if exists migration_check.counts_before;
create table migration_check.counts_before as
select 'notes' as name, (select count(*) from highlights) as n
union all select 'note_labels', (select count(*) from highlight_labels)
union all select 'note_characters', (select count(*) from highlight_characters);

select * from migration_check.counts_before order by name;
