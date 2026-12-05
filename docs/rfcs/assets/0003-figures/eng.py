"""Figures for the engineering review comments in RFC 0003 (0003-e*.svg). Run: python3 eng.py"""
from lib import *

W = 1200
PX = (24, 612)
PW = 564


def two_panels(y, h, left='bad', right='good', llabel=None, rlabel=None):
    return panel(PX[0], y, PW, h, left, llabel) + panel(PX[1], y, PW, h, right, rlabel)


def e1():
    s, _ = heading(24, 40, 'E1: notes waiting offline would show up blank',
                   'Rows queued before the upgrade still say note. The RFC converts them only when they are sent, but the '
                   'list reads the same queue to show waiting notes.')
    y0 = 92
    s += two_panels(y0, 470)
    for i, good in enumerate((False, True)):
        x, y = PX[i] + 20, y0 + 56
        kind = 'good' if good else 'bad'
        s += box(x, y, 300, 84, 'IndexedDB queue', ['{ row: { note: "She hides…" } }'], mono=True, size=12)
        s += t(x + 316, y + 46, 'written by the old app', 12, P['sub'])
        if good:
            s += arrow(x + 150, y + 86, x + 150, y + 110, 'good')
            s += box(x, y + 112, 300, 44, 'queued()  converts note → body', [], kind='good', title_size=13)
        else:
            s += t(x + 14, y + 138, 'queued() returns the rows unchanged', 13, P['sub'], 600)
        src = y + 158 if good else y + 146
        cy = y + 196
        s += arrow(x + 110, src, x + 110, cy - 3, kind)
        s += arrow(x + 200, src, x + 380, cy - 3, 'good', curve=(x + 380, src))
        s += box(x, cy, 250, 44, 'Notes list (useBookData)', [], title_size=13)
        s += box(x + 270, cy, 250, 44, 'flush()  sends to notes', [], title_size=13)
        card, h = notecard(x, cy + 60, 250, None, 'Clue', body='She hides the letter in the tea tin.' if good else ' ',
                           meta='Waiting to sync', warn=not good)
        s += card
        if not good:
            s += t(x + 16, cy + 60 + 56, 'no text: the list reads body', 13, A['danger'], 400, italic=True)
        if good:
            b, _ = tw(x + 270, cy + 80, 'Gets body, exactly as the list does.', 250, 13, 19, fill=P['good'], weight=600)
        else:
            b, _ = tw(x + 270, cy + 80, 'Converts note → body here, so sending works.', 250, 13, 19, fill=P['ink'], weight=600)
        s += b
        cap = ('One conversion, where the queue is read. Every reader of the queue sees the new shape.' if good else
               'If the reader stays offline, the note sits blank in the list for hours.')
        c, _ = caption(x, cy + 180, cap, 520, kind)
        s += c
    return svg('0003-e1.svg', W, 586, 'E1: notes waiting offline would show up blank',
               'A note queued by the old app is stored with a note field. Left, as proposed: flush converts note to body before '
               'sending, but the notes list reads the queue directly, renders body, and shows the waiting note with no text. '
               'Right, suggested: queued() converts old rows as it reads them, so the list and flush both get body.', s)


def e2():
    s, _ = heading(24, 40, 'E2: dropping characters.notes breaks saving character cards',
                   'Every card save sends notes: null. A tab still running the old app gets a "column not found" error once '
                   'the column is gone.')
    y0 = 92
    s += two_panels(y0, 360, 'bad', 'good', 'As proposed: one step', 'Suggested: expand, then contract')
    # left timeline
    x, y = PX[0] + 30, y0 + 70
    s += line(x, y + 40, x + 500, y + 40, P['line'], 3)
    s += f'<circle cx="{x + 60}" cy="{y + 40}" r="8" fill="{P["bad"]}"/>'
    b, _ = tw(x + 20, y + 14, 'Release: drop the column', 200, 13, 18, weight=700, fill=P['ink'])
    s += b
    s += box(x, y + 80, 500, 110, 'A tab still on the old app saves a card', [
        'update characters set note_cards = …, notes = null',
        '→ error: column "notes" does not exist'], mono=True, kind='bad', size=12)
    c, _ = caption(x, y + 220, 'Card saves fail in old tabs until they reload. The new code must also stop sending notes, which the RFC doesn\'t list.', 500)
    s += c
    # right timeline
    x, y = PX[1] + 30, y0 + 70
    s += line(x, y + 40, x + 500, y + 40, P['line'], 3)
    for cx, label, sub in ((x + 50, 'Release A (PR A)', 'Code stops reading and writing characters.notes. The column stays.'),
                           (x + 330, 'About a week later', 'Move any leftover text into cards, then drop the column.')):
        s += f'<circle cx="{cx}" cy="{y + 40}" r="8" fill="{P["good"]}"/>'
        s += t(cx - 30, y + 22, label, 13, P['ink'], 700)
        b, _ = tw(cx - 30, y + 72, sub, 200, 13, 19, fill=P['ink'])
        s += b
    s += t(x + 190, y + 34, '1 week', 12, P['sub'], 600, 'middle')
    s += box(x, y + 150, 500, 64, 'Old tabs keep working', ['The column is still there while they are open, and nothing new uses it.'], kind='good', size=13)
    c, _ = caption(x, y + 240, 'By the time the column goes, no running code touches it.', 500, 'good')
    s += c
    return svg('0003-e2.svg', W, 476, 'E2: expand, then contract for characters.notes',
               'Left, as proposed: one release drops characters.notes, and a tab still running the old app fails every card '
               'save with "column notes does not exist". Right, suggested: release A stops the code reading and writing the '
               'column; about a week later a second release moves any leftover text into cards and drops it.', s)


def e3():
    s, _ = heading(24, 40, 'E3: split this into two releases',
                   'One migration breaks the old site and one doesn\'t. Shipping them together with all the new interface '
                   'makes one large PR that is hard to review and hard to roll back.')
    y0 = 100
    x = 24
    s += box(x, y0, 540, 330, 'PR A · Rename only', [], kind='info')
    items = ['Database: tables, columns, policies, indexes, constraints, functions, export keys',
             'Code: Highlights.jsx → Notes.jsx, addHighlight → addNote, …',
             'Design system: HighlightRow → NoteRow, Note → HelperText, icons',
             'All visible text says "note"',
             'Stop reading and writing characters.notes (E2)']
    yy = y0 + 58
    for it in items:
        s += t(x + 18, yy, '•', 14, P['info'], 700)
        b, h = tw(x + 34, yy, it, 480, 14, 20)
        s += b
        yy += h + 8
    s += rect(x + 14, y0 + 236, 512, 78, P['infobg'], P['infoline'], rx=8)
    b, _ = tw(x + 28, y0 + 260, 'Risk: the whole deploy window (E9). Test: the app works exactly as before. Nothing new to judge, just the rename.', 484, 13, 19, fill=P['info'], weight=600)
    s += b
    s += arrow(x + 548, y0 + 165, x + 604, y0 + 165, 'ink', sw=2.5)
    s += t(x + 576, y0 + 150, 'then', 12, P['sub'], 600, 'middle')
    x2 = 636
    s += box(x2, y0, 540, 330, 'PR B · Features', [], kind='good')
    items = ['Page becomes optional (migration only relaxes a rule)',
             'Sort by page or by date, dates on every note, updated_at (E11)',
             'The UX review\'s changes: clear button, wording, drawer',
             'Later: drop characters.notes (E2)']
    yy = y0 + 58
    for it in items:
        s += t(x2 + 18, yy, '•', 14, P['good'], 700)
        b, h = tw(x2 + 34, yy, it, 480, 14, 20)
        s += b
        yy += h + 8
    s += rect(x2 + 14, y0 + 236, 512, 78, P['goodbg'], P['goodline'], rx=8)
    b, _ = tw(x2 + 28, y0 + 260, 'Risk: none to the old site. Old code always sends a page, so apply the migration first, then deploy.', 484, 13, 19, fill=P['good'], weight=600)
    s += b
    return svg('0003-e3.svg', W, 454, 'E3: split into two releases',
               'PR A renames everything (database, code, design system and copy) and stops using characters.notes, with no '
               'change in behaviour; it carries the deploy-window risk. PR B then adds the optional page, sorting, dates, '
               'updated_at and the UX changes; its migration only relaxes a rule, so it carries no risk to the old site.', s)


def e4():
    s, _ = heading(24, 40, 'E4: a rollback plan',
                   'The renames can be reversed, but the RFC doesn\'t say how, or whether that has been tried.')
    y0 = 100
    steps = [('1  Back up', ['npx supabase db dump', '--data-only -f backup.sql', 'plus the app\'s Export'], None),
             ('2  Apply', ['the forward migration'], None),
             ('3  Check', ['run the check script (E5)'], None)]
    x = 24
    for k, (title, lines, kind) in enumerate(steps):
        bx = x + k * 250
        s += box(bx, y0 + 20, 220, 110, title, lines, mono=(k == 0), size=12)
        if k < 2:
            s += arrow(bx + 222, y0 + 75, bx + 248, y0 + 75, 'ink', sw=2)
    # pass / fail
    s += arrow(x + 720, y0 + 60, x + 800, y0 + 30, 'good', sw=2)
    s += box(x + 806, y0, 340, 64, 'Pass → merge and deploy', [], kind='good', title_size=14)
    s += arrow(x + 720, y0 + 90, x + 800, y0 + 130, 'bad', sw=2)
    s += box(x + 806, y0 + 100, 340, 96, 'Fail → apply the reverse migration', ['Written alongside the forward one and already tried on the test copy.'], kind='bad', title_size=14)
    s += arrow(x + 976, y0 + 198, x + 976, y0 + 236, 'bad', sw=2)
    s += box(x + 806, y0 + 240, 340, 80, 'Still wrong → restore backup.sql', ['The last resort, from step 1.'], kind='bad', title_size=14)
    b, _ = tw(x, y0 + 190, 'The reverse migration is kept in the RFC or docs/, not in supabase/migrations/, so it never runs by accident.', 700, 13, 19, fill=P['sub'])
    s += b
    s += rect(x, y0 + 232, 700, 88, P['panel'], P['line'], rx=10)
    b, _ = tw(x + 16, y0 + 258, 'Don\'t assume the hosting plan\'s backups cover it. Taking your own dump right before applying means you know exactly what you can return to.', 668, 14, 21, fill=P['ink'])
    s += b
    return svg('0003-e4.svg', W, 444, 'E4: a rollback plan',
               'Back up with npx supabase db dump and the app\'s Export, apply the forward migration, run the check script. If '
               'it passes, merge and deploy. If it fails, apply the reverse migration, already tried on the test copy; if it is '
               'still wrong, restore the backup.', s)


def e5():
    s, _ = heading(24, 40, 'E5: write the checks down as a script',
                   'The repo has no tests, no CI checks and no lint. The checks in §2 exist only as prose, so "verified" just means "looked at".')
    y0 = 96
    lines = ['-- supabase/tests/notes_migration_check.sql',
             'do $$ begin',
             "  if (select count(*) from notes) <> (select n from _counts_before",
             "      where tbl = 'highlights') then   -- recorded before migrating",
             "    raise exception 'notes: row count changed';",
             '  end if;',
             "  if exists (select 1 from pg_proc where prosrc ilike '%highlight%') then",
             "    raise exception 'a function still names highlights';",
             '  end if;',
             "  -- no highlight* index or constraint names, RLS for a second account,",
             "  -- four labels on a new book …",
             'end $$;']
    c, h = code(24, y0, 640, lines, hl={2, 3, 6}, title='Fails loudly when something is wrong')
    s += c
    # where it runs
    x = 700
    s += t(x, y0 + 16, 'Where it runs', 14, P['ink'], 700)
    rows = [('Test copy', ['Record counts', 'Migrate', 'Run checks ✓'], 'info'),
            ('Real project', ['Record counts', 'Migrate', 'Run checks ✓'], 'good')]
    for k, (name, steps, kind) in enumerate(rows):
        yy = y0 + 40 + k * 130
        s += t(x, yy + 14, name, 13, P['sub'], 700)
        for j, st in enumerate(steps):
            bx = x + j * 160
            s += box(bx, yy + 24, 140, 50, st, [], kind=kind if j == 2 else None, title_size=13)
            if j < 2:
                s += arrow(bx + 142, yy + 49, bx + 158, yy + 49, 'ink')
    b, _ = tw(x, y0 + 310, 'The same script, before and after, both times. Its output is the evidence that the migration did what the RFC says.', 470, 13, 19, fill=P['sub'])
    s += b
    return svg('0003-e5.svg', W, 476, 'E5: write the checks down as a script',
               'A committed SQL script made of DO blocks raises an error when the row counts change, when a function still names '
               'highlights, or when other checks fail. It runs on the test copy and on the real project: record counts, migrate, '
               'run the checks.', s)


def e6():
    s, _ = heading(24, 40, 'E6: rename indexes and constraints with code, not a hand-written list',
                   'A missed name is untidy. A mistyped one fails the whole migration (safely, since it rolls back).')
    y0 = 92
    s += two_panels(y0, 300, 'bad', 'good', 'As proposed: a hand-written list', 'Suggested: one loop')
    left = ['alter index highlights_pkey rename to notes_pkey;',
            'alter table notes rename constraint',
            '  highlihgts_book_id_fkey to notes_book_id_fkey;',
            '-- highlight_labels_book_id_name_key: forgotten',
            '-- …and likewise each constraint']
    c, h = code(PX[0] + 20, y0 + 52, 524, left, bad={2, 3}, size=12)
    s += c
    s += t(PX[0] + 20, y0 + 52 + h + 26, '1  A typo: the migration fails and rolls back.', 13, P['bad'], 600)
    s += t(PX[0] + 20, y0 + 52 + h + 48, '2  A forgotten name: left over, still saying highlight.', 13, P['bad'], 600)
    right = ['do $$ declare r record; begin',
             '  for r in select conname, conrelid::regclass as tbl',
             '    from pg_constraint where conname like \'highlight%\' loop',
             "    execute format('alter table %s rename constraint %I to %I',",
             "      r.tbl, r.conname, replace(r.conname, 'highlight', 'note'));",
             '  end loop;',
             '  -- the same loop over pg_indexes for index names',
             'end $$;']
    c, h = code(PX[1] + 20, y0 + 52, 524, right, hl={2, 4}, size=12)
    s += c
    b, _ = tw(PX[1] + 20, y0 + 52 + h + 26, 'Every name is found and renamed the same way. The check script (E5) then confirms none is left.', 520, 13, 19, fill=P['good'], weight=600)
    s += b
    return svg('0003-e6.svg', W, 416, 'E6: rename names with a loop',
               'Left, as proposed: a hand-written list of renames, where a typo fails the migration and a forgotten name is left '
               'saying highlight. Right, suggested: a DO block loops over pg_constraint (and pg_indexes) and renames every '
               'highlight name to note.', s)


def e7():
    s, _ = heading(24, 40, 'E7: recreated functions lose their permissions',
                   'library_books() has to be dropped and recreated because its columns change. The new function relies on '
                   'Supabase\'s default permissions.')
    y0 = 100
    x = 24
    steps = [('library_books()', ['EXECUTE: authenticated ✓'], None),
             ('drop function', ['permissions go with it'], 'bad'),
             ('create function', ['EXECUTE: whatever the defaults give'], 'info'),
             ('grant execute … to authenticated;', ['said explicitly ✓'], 'good')]
    for k, (title, lines, kind) in enumerate(steps):
        bx = x + k * 290
        s += box(bx, y0, 262, 76, title, lines, kind=kind, title_size=14 if k < 3 else 12.5, mono=False)
        if k < 3:
            s += arrow(bx + 264, y0 + 38, bx + 288, y0 + 38, 'ink', sw=2)
    b, _ = tw(x, y0 + 112, 'It worked for collections, so the defaults do grant it today. The explicit line makes the migration say what it needs instead of depending on project settings.', 1100, 14, 21, fill=P['ink'])
    s += b
    return svg('0003-e7.svg', W, 252, 'E7: recreated functions lose their permissions',
               'library_books() with execute granted to authenticated is dropped, which removes its permissions; the recreated '
               'function gets whatever the defaults give; an explicit grant execute to authenticated makes the need visible.', s)


def e8():
    s, _ = heading(24, 40, 'E8: transactions differ between the two ways of applying migrations',
                   'The sketch wraps the migration in begin … commit. The repo\'s other migrations don\'t. To verify on the test copy, not assume.')
    y0 = 92
    s += two_panels(y0, 290, 'info', 'info', 'Route B: npx supabase db push', 'Route A: the SQL editor')
    x, y = PX[0] + 20, y0 + 56
    s += rect(x, y, 520, 160, P['infobg'], P['infoline'], rx=10, dash='6 4')
    s += t(x + 14, y + 22, 'The CLI may wrap each file in its own transaction', 12, P['info'], 700)
    lines = ['begin;            -- the file\'s own: a warning',
             'alter table … rename …;',
             'commit;           -- ends the CLI\'s transaction early',
             '…                 -- what comes after is outside it']
    c, h = code(x + 14, y + 36, 492, lines, bad={2}, size=12)
    s += c
    b, _ = tw(x, y + 186, 'If that\'s how it behaves, a later failure could leave the migration half-applied.', 520, 13, 19, fill=P['bad'], weight=600)
    s += b
    x, y = PX[1] + 20, y0 + 56
    lines = ['-- pasted as one script and run', 'begin;', 'alter table … rename …;', 'commit;']
    c, h = code(x, y, 520, lines, size=12)
    s += c
    b, _ = tw(x, y + h + 24, 'May behave differently again. Suggested: on the test copy, make a statement fail halfway and check that nothing was applied, for both routes. Then match the repo\'s existing style.', 520, 13, 19, fill=P['good'], weight=600)
    s += b
    return svg('0003-e8.svg', W, 406, 'E8: transactions differ between migration routes',
               'With npx supabase db push, the CLI may wrap each file in a transaction, so the file\'s own commit could end it '
               'early and leave a later failure half-applied. The SQL editor behaves differently. Suggested: make a statement fail '
               'halfway on the test copy and check nothing was applied, for both routes.', s)


def e9():
    s, _ = heading(24, 40, 'E9: the deploy window is longer than "a minute or two"',
                   'The Pages build takes about two minutes, and browsers may keep the old index.html for about 10 minutes more.')
    y0 = 110
    x0, x1 = 60, 1140
    s += line(x0, y0 + 60, x1, y0 + 60, P['line'], 4)
    marks = [(x0, '0:00', 'Migration applied'), (x0 + 260, '~2:00', 'New site deployed'), (x0 + 900, '~12:00', 'Old cached page expires')]
    for mx, tm, lab in marks:
        s += f'<circle cx="{mx}" cy="{y0 + 60}" r="7" fill="{P["ink"]}"/>'
        s += t(mx, y0 + 40, tm, 13, P['ink'], 700, 'middle' if mx > x0 else 'start')
        s += t(mx, y0 + 92, lab, 13, P['sub'], 600, 'middle' if mx > x0 else 'start')
    s += rect(x0, y0 + 110, 260, 120, P['badbg'], P['badline'], rx=10)
    b, _ = tw(x0 + 14, y0 + 134, 'Old site, new database. Saves fail with an error (the text stays in the form). Counts go missing. Queued rows wait.', 232, 13, 19, fill=P['bad'], weight=600)
    s += b
    s += rect(x0 + 270, y0 + 110, 630, 120, P['warnbg'], P['warnline'], rx=10)
    b, _ = tw(x0 + 284, y0 + 134, 'New site is live. A reload gets it, because the app has no service worker. But someone who opens the app normally may still get the cached old index.html for up to about 10 minutes.', 600, 13, 19, fill=P['warn'], weight=600)
    s += b
    s += rect(x0 + 910, y0 + 110, 170, 120, P['goodbg'], P['goodline'], rx=10)
    b, _ = tw(x0 + 924, y0 + 134, 'Everyone is on the new site.', 140, 13, 19, fill=P['good'], weight=600)
    s += b
    b, _ = tw(x0, y0 + 266, 'Suggested: the rollout says "up to about 10 minutes", and the post-deploy checks use a hard reload.', 1080, 14, 20, fill=P['ink'], weight=600)
    s += b
    return svg('0003-e9.svg', W, 406, 'E9: the deploy window',
               'A timeline. At 0:00 the migration is applied; until about 2:00 the old site talks to the new database and saves '
               'fail. From about 2:00 the new site is live and a reload gets it, but a normal open may serve the cached old page '
               'for up to about 10 more minutes. After about 12:00 everyone is on the new site.', s)


def e10():
    s, _ = heading(24, 40, 'E10: README §2.2 and setup.sql are missing from the plan',
                   'What §7 and the effort table cover, and what they miss.')
    y0 = 100
    rows = [('README §1', 'File list: components/ Notes, offline.js', True, 'In §7'),
            ('README §2.2', '"Check it worked" list of table names; an "Already set up before notes?" paragraph like the ones for earlier migrations', False, 'Missing'),
            ('README §3', 'Table names in the security rules', True, 'In §7'),
            ('supabase/setup.sql', 'Final-state definitions for new projects', None, 'In §2, not in Effort')]
    y = y0
    for name, what, ok, status in rows:
        kind = 'good' if ok else 'bad' if ok is False else 'info'
        _, fg, bg, ln = KIND[kind]
        s += rect(24, y, 1152, 64, bg, ln, rx=10)
        s += t(44, y + 38, name, 15, P['ink'], 700, family=MONO if '.' in name or '§' in name else FONT)
        one = len(wrap(what, 640, 13)) == 1
        b, _ = tw(270, y + (37 if one else 28), what, 640, 13, 19, fill=P['ink'])
        s += b
        s += t(1156, y + 38, status, 13, fg, 700, 'end')
        y += 76
    return svg('0003-e10.svg', W, y + 20, 'E10: README §2.2 and setup.sql are missing from the plan',
               'README §1 and §3 are in §7. README §2.2, with its table list and an "Already set up before notes?" paragraph, is '
               'missing. setup.sql is in §2 but not in the effort table. The mock backend lives outside the repo.', s)


def e11():
    s, _ = heading(24, 40, 'E11: add updated_at while the table is being changed anyway',
                   'Date sorting and UX 15 both get better if the app knows when a note last changed.')
    y0 = 92
    s += two_panels(y0, 270, 'bad', 'good', 'As proposed: created_at only', 'Suggested: created_at and updated_at')
    for i, good in enumerate((False, True)):
        x, y = PX[i] + 20, y0 + 56
        card, h = notecard(x, y, 330, None, 'Theory', body='She\'s protecting her brother. It was his letter.',
                           meta='Written 12 Nov · edited 3 Dec' if good else '12 Nov')
        s += card
        c, _ = code(x, y + h + 18, 350, ['notes (', '  created_at timestamptz,', '  updated_at timestamptz  -- a trigger sets it' if good else '  -- no record of edits', ')'],
                    hl={2} if good else None, bad=None if good else {2}, size=11.5)
        s += c
        b, _ = tw(x + 366, y + 10, ('The list can say a note was rewritten, and date order can use the last change.' if good else
                                    'An edit on 3 Dec looks like a thought from 12 Nov. Date order can\'t tell.'), 150, 13, 19,
                  fill=P['good'] if good else P['bad'], weight=600)
        s += b
    return svg('0003-e11.svg', W, 386, 'E11: add updated_at',
               'Left, as proposed: a note edited on 3 December still shows 12 November, because only created_at is stored. Right, '
               'suggested: an updated_at column set by a trigger lets the note show "Written 12 Nov · edited 3 Dec".', s)


def e12():
    s, _ = heading(24, 40, 'E12: library_books() returns notes as a count',
                   'Matches chars, ties and words, so keep it. A comment stops b.notes being read as a list.')
    y0 = 100
    lines = ['returns table (id uuid, title text, …,',
             '  last_note_at timestamptz,',
             '  chars bigint, ties bigint,',
             '  notes bigint,   -- a count, like chars, ties and words',
             '  words bigint, collection_ids uuid[])']
    c, h = code(24, y0, 660, lines, hl={3}, size=13)
    s += c
    s += t(720, y0 + 30, 'In the app', 14, P['ink'], 700)
    lines2 = ['b.chars   // 12', 'b.notes   // 31, not an array', 'b.words   // 40']
    c, _ = code(720, y0 + 44, 456, lines2, hl={1}, size=13)
    s += c
    return svg('0003-e12.svg', W, y0 + h + 30, 'E12: library_books() returns notes as a count',
               'The library_books() return type lists notes bigint alongside chars, ties and words, with a comment saying it is '
               'a count; in the app b.notes is a number, not an array.', s)


def e14():
    s, _ = heading(24, 40, 'E14: renaming Note to HelperText is not part of the feature',
                   'Fine to include while the design system is being regenerated anyway. It belongs in PR A with the other renames.')
    y0 = 100
    rows = [('HighlightRow', 'NoteRow', 'the feature'), ('HighlightCard', 'NoteCard', 'the feature'),
            ('lastHighlight (BookCard)', 'lastNote', 'the feature'), ('highlight, highlight-tab (icons)', 'note, note-tab', 'the feature'),
            ('Note (muted helper line)', 'HelperText', 'not the feature: frees the name')]
    y = y0
    for a, b_, why in rows:
        other = why.startswith('not')
        s += rect(24, y, 1152, 48, P['infobg'] if other else P['paper'], P['infoline'] if other else P['line'], rx=8)
        s += t(44, y + 30, a, 14, P['ink'], 600, family=MONO)
        s += arrow(470, y + 24, 520, y + 24, 'ink')
        s += t(540, y + 30, b_, 14, P['ink'], 600, family=MONO)
        s += t(1156, y + 30, why, 13, P['info'] if other else P['sub'], 600, 'end')
        y += 58
    s += t(24, y + 20, 'All five go in PR A, so the design system is regenerated once.', 14, P['good'], 600)
    return svg('0003-e14.svg', W, y + 44, 'E14: design-system renames',
               'HighlightRow becomes NoteRow, HighlightCard NoteCard, lastHighlight lastNote, and the highlight icons note icons. '
               'Note becomes HelperText, which is not part of the feature but frees the name. All five go in PR A.', s)


def e15():
    s, _ = heading(24, 40, 'E15: name the old export format',
                   'format: 2 implies today\'s export is format 1. Saying so in the README lets anyone tell old files from new ones.')
    y0 = 92
    s += two_panels(y0, 270, 'today', 'good', 'Format 1 (today, unlabelled)', 'Format 2 (after this RFC)')
    left = ['[',
            '  { "title": "The Tea Shop", …,',
            '    "highlights": [',
            '      { "page": 4, "note": "She hides…" }',
            '    ] }',
            ']']
    c, h = code(PX[0] + 20, y0 + 52, 524, left, size=12.5)
    s += c
    b, _ = tw(PX[0] + 20, y0 + 52 + h + 24, 'A bare array, with highlights and note. Nothing in the file says which format it is, so the README names it format 1.', 520, 13, 19, fill=P['sub'], weight=600)
    s += b
    right = ['{ "format": 2,',
             '  "exported_at": "2026-12-05T10:00:00Z",',
             '  "books": [',
             '    { "title": "The Tea Shop", …,',
             '      "notes": [ { "page": null, "body": "…" } ] }',
             '  ] }']
    c, h = code(PX[1] + 20, y0 + 52, 524, right, hl={0}, size=12.5)
    s += c
    b, _ = tw(PX[1] + 20, y0 + 52 + h + 24, 'Says what it is. A file without "format" is format 1.', 520, 13, 19, fill=P['good'], weight=600)
    s += b
    return svg('0003-e15.svg', W, 386, 'E15: name the old export format',
               'Format 1, today: a bare array of books with highlights and note fields. Format 2: an object with format 2, '
               'exported_at and books, each with notes and body. The README says a file without "format" is format 1.', s)


if __name__ == '__main__':
    for f in (e1, e2, e3, e4, e5, e6, e7, e8, e9, e10, e11, e12, e14, e15):
        print(f())
