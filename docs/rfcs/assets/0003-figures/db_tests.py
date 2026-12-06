"""Figures for how PR A's database migration was tested (0003-db-*.svg, plus a .png of each for the pull request).
Run: python3 db_tests.py   (the PNGs need rsvg-convert)"""
import os, shutil, subprocess

from lib import *

W = 1200
PASS = ('good', 'Passed')


def lines_h(lines, w, size, mono=False):
    """Height that box() needs for these lines."""
    lh = round(size * 1.45)
    fam = MONO if mono else FONT
    return sum(len(wrap(ln, w - 28, size - (1 if mono else 0), 400, fam)) * lh + 2 for ln in lines)


def abox(x, y, w, title, lines=(), kind=None, size=13, mono=False, title_size=14, min_h=0):
    """box() sized to fit its text. Returns (svg, height)."""
    tl = wrap(title, w - 28, title_size, 700)
    h = 24 + 20 * (len(tl) - 1) + (12 + lines_h(lines, w, size, mono) + 4 if lines else 14)
    h = max(h, min_h)
    s = box(x, y, w, h, '', (), kind, title_size, mono, size=size)
    fg = KIND[kind][1] if kind else P['ink']
    s += ''.join(t(x + 14, y + 24 + 20 * i, ln, title_size, fg, 700) for i, ln in enumerate(tl))
    cy = y + 24 + 20 * (len(tl) - 1) + 22
    lh = round(size * 1.45)
    for ln in lines:
        b, hh = tw(x + 14, cy, ln, w - 28, size - (1 if mono else 0), lh, fill=P['ink'], family=MONO if mono else FONT)
        s += b
        cy += hh + 2
    return s, h


def bullets(x, y, items, w, size=13, color=None, gap=6):
    s, cy = '', y
    for it in items:
        s += f'<circle cx="{x + 4}" cy="{cy - size * 0.35:.1f}" r="2.6" fill="{color or P["sub"]}"/>'
        b, h = tw(x + 14, cy, it, w - 14, size, round(size * 1.45), fill=P['ink'])
        s += b
        cy += h + gap
    return s, cy - y


def tag(x, y, label, kind='good'):
    p, w = pill(x, y, label, kind)
    return p, w


def step_dot(x, y, n, kind='info'):
    return dot(x, y, n, kind)


def save(name, h, title, desc, body):
    svg(name, W, h, title, desc, body)


# ---------- 1. why ----------

def why():
    s, hh = heading(24, 40, 'Why the database needed testing',
                    'PR A renames three tables, their columns, indexes, constraints and policies, and rewrites three functions, on '
                    'a live database. Each risk on the left has a test on the right, and each test passed.', maxw=1150)
    y = 40 + hh + 26
    s += t(24, y, 'WHAT COULD GO WRONG', 12, P['sub'], 700, extra=' letter-spacing="0.06em"')
    s += t(548, y, 'THE TEST THAT COVERS IT', 12, P['sub'], 700, extra=' letter-spacing="0.06em"')
    s += t(968, y, 'RESULT', 12, P['sub'], 700, extra=' letter-spacing="0.06em"')
    y += 14
    rows = [
        ('Rows are lost, or notes come apart from their labels and tags, during the rename.',
         'Check 1 compares row counts recorded just before the migration with the counts after it.',
         'Same counts: 12, 21, 6 on the test copy; 4, 18, 3 live.'),
        ('Something is still named highlight. Function bodies are stored as text, so a missed one only fails when it next runs.',
         'Check 2 searches tables, columns, indexes, constraints, policies and function bodies.',
         'Nothing left, on the test copy and live.'),
        ('New books stop getting their labels, or library_books() and the export break.',
         'Check 3 makes a book, a note and a tag as a made-up reader, then calls each function.',
         'Four labels, a count of 1, format 2.'),
        ('A renamed policy leaves a gap, so one reader can read or write another\'s notes.',
         'Check 3 signs in as a second made-up reader and tries to read and write the first one\'s book.',
         'Sees nothing; the write is refused.'),
        ('The migration fails partway and leaves a half-renamed database.',
         'A copy that ends in select 1/0, applied by db push, and a two-line probe in the SQL editor.',
         'Nothing applied, by every route.'),
        ('Something goes wrong after the rename, and it has to be undone.',
         'The reverse migration, run on the test copy.',
         'Old names, rows and functions back.'),
        ('Highlights saved offline by the old app are lost or arrive blank.',
         'The old app queues a highlight offline; the new app sends it after the migration.',
         'Arrived with its text, label and tag.'),
        ('The new app doesn\'t work against the renamed database.',
         'The new app on the test copy: counts, the tip, the drawer, saving and the export.',
         'All as expected.'),
        ('The check script itself misses a problem.',
         'A copy broken on purpose eight different ways, each checked.',
         'The check failed all eight times.'),
    ]
    for risk, test, res in rows:
        b1, h1 = abox(24, y, 480, risk, (), 'info', title_size=13)
        b2, h2 = abox(548, y, 400, test, (), None, title_size=13)
        h = max(h1, h2, 40)
        b1, _ = abox(24, y, 480, risk, (), 'info', title_size=13, min_h=h)
        b2, _ = abox(548, y, 400, test, (), None, title_size=13, min_h=h)
        s += b1 + b2 + arrow(508, y + h / 2, 544, y + h / 2)
        p, pw = pill(968, y + h / 2 - 12, 'Passed', 'good')
        b3, _ = tw(968 + pw + 10, y + h / 2 + 5 - (8 if len(wrap(res, 1176 - 978 - pw, 13)) > 1 else 0), res, 1176 - 978 - pw, 13, 17, fill=P['ink'])
        s += p + b3
        y += h + 10
    save('0003-db-1-why.svg', y + 14, 'Why the database needed testing',
         'Nine risks of renaming the highlight tables on a live database, each paired with the test that covers it, and every '
         'result passed: row counts, leftover names, labels and functions, privacy between readers, failure partway, the '
         'reverse migration, the old offline queue, the new app, and the check script itself.', s)


# ---------- 2. where ----------

def where():
    s, hh = heading(24, 40, 'Where it was tested: from a throwaway copy to the real thing',
                    'Each place adds something the one before lacks. The free plan has room for no second hosted project, so '
                    'the RFC\'s test copy is the local Supabase stack in Docker.', maxw=1150)
    y = 40 + hh + 26
    cols = [
        ('1', 'Postgres 16 in Docker', 'While building PR A. Quick to rebuild, but no Supabase API, Auth or Studio.', [
            'The real migrations, a stand-in for Supabase Auth, and seeded data.',
            'The migration and both check scripts.',
            'The migrated schema against a fresh setup.sql: only a policy alias differs.',
            'The reverse migration: the original schema back exactly.',
            'select 1/0 at the end, under psql --single-transaction: nothing applied.',
            'The check script against a copy broken eight ways.']),
        ('2', 'Local Supabase stack', 'The test copy. The same Postgres, Auth, API and Studio as the hosted project, on this machine only.', [
            'Reset to just before the rename, with sample data.',
            'Before script, db push, check script.',
            'A highlight queued offline by the old app, sent by the new one.',
            'The new app on the renamed database.',
            'The reverse migration.',
            'A failure partway, through db push and through Studio.']),
        ('3', 'Live project: a probe', 'Only the hosted SQL editor can\'t be tried locally. The probe touches no app data.', [
            'create table _tx_probe (x int); select 1/0;',
            'An error, as intended.',
            'Checked read-only afterwards: no _tx_probe table, so the editor rolled back the whole paste.']),
        ('4', 'Live project: the real run', 'Only after everything else passed.', [
            'The CLI\'s history recorded for the six earlier migrations.',
            'A backup: schema, data and roles, with row counts matching.',
            'Before script: 4 notes, 18 labels, 3 tags.',
            'supabase db push --remote.',
            'Check script: all checks passed, nothing left behind.']),
    ]
    cw, gap = 270, 22
    heads = [abox(0, 0, cw, title, [why_], 'info', size=12.5)[1] for _, title, why_, _ in cols]
    hhead = max(heads)
    built, hmax = [], 0
    for i, (n, title, why_, items) in enumerate(cols):
        x = 24 + i * (cw + gap)
        b, bh = bullets(x + 14, y + hhead + 52, items, cw - 22, 13)
        built.append((x, title, why_, b))
        hmax = max(hmax, hhead + 52 + bh + 8)
    for i, (x, title, why_, b) in enumerate(built):
        kind = 'good' if i == 3 else 'info'
        s += rect(x, y, cw, hmax, P['paper'], P['line'], rx=12, sw=1.5)
        hb, _ = abox(x, y, cw, title, [why_], kind, size=12.5, min_h=hhead)
        s += hb + t(x + 14, y + hhead + 26, 'WHAT RAN', 11, P['sub'], 700, extra=' letter-spacing="0.06em"') + b
        s += dot(x + cw - 20, y + 20, str(i + 1), kind)
        if i < 3:
            s += arrow(x + cw + 2, y + hmax / 2, x + cw + gap - 2, y + hmax / 2)
    y += hmax + 22
    c, ch = caption(24, y, 'Every step passed before the next one started, and the real run came last.', 1150, 'good', 14)
    s += c
    save('0003-db-2-where.svg', y + ch + 16, 'Where the database was tested',
         'Four places, left to right. Postgres 16 in Docker while building: migration, checks, schema comparison, reverse '
         'migration, a forced failure and the check broken eight ways. The local Supabase stack as the test copy: the same '
         'tests with the real CLI, Auth and Studio, plus the old offline queue and the new app. The live project, first with a '
         'harmless two-line probe of the SQL editor, then the real run: history, backup, before script, push and check.', s)


# ---------- 3. the test copy ----------

def test_copy():
    s, hh = heading(24, 40, 'The test copy: the local stack, put back to just before the rename',
                    'supabase/tests/notes_test_copy.sh rebuilds it in about half a minute, so each test can start from the same '
                    'place. It refuses to run unless the Supabase API is on this machine, so it can\'t touch the real project.', maxw=1150)
    y = 40 + hh + 26
    steps = [
        ('supabase db reset --version 20261203000000', 'Rebuilds the local database with the six migrations that are live, and stops just before the rename.'),
        ('Two readers, through the Auth admin API', 'reader-a@example.test and reader-b@example.test, already confirmed, so magic-link sign-in works. The emails land in Mailpit.'),
        ('notes_test_seed.sql', 'The sample data below. Every case in it is there for a reason.'),
    ]
    sw_ = 368
    hs = []
    for i, (title, sub) in enumerate(steps):
        x = 24 + i * (sw_ + 22)
        b, h = abox(x, y, sw_, title, [sub], 'info', size=13, mono=False)
        hs.append(h)
    hmax = max(hs)
    for i, (title, sub) in enumerate(steps):
        x = 24 + i * (sw_ + 22)
        b, _ = abox(x, y, sw_, title, [sub], 'info', size=13, min_h=hmax)
        s += b + dot(x + sw_ - 18, y + 18, str(i + 1), 'info')
        if i < 2:
            s += arrow(x + sw_ + 2, y + hmax / 2, x + sw_ + 20, y + hmax / 2)
    y += hmax + 34
    s += t(24, y, 'READER A', 12, P['sub'], 700, extra=' letter-spacing="0.06em"')
    s += t(820, y, 'READER B', 12, P['sub'], 700, extra=' letter-spacing="0.06em"')
    y += 12
    lhod = ('The Left Hand of Darkness', [
        '7 highlights: Clue 2, Quote 1, Question 1, Theme 1, one with a custom label, Motif, and one with no label.',
        '4 tagged with characters, one of them with two.',
        'Genly Ai: two cards, one with a page. Estraven: one card. Argaven: text left in the old characters.notes column.',
        'A two-way tie, and two words in the lexicon.'])
    why_lhod = ['Labels, the custom label and the unlabelled note must all survive.', 'Tags must stay on their notes.',
                'Cards keep working; the leftover text isn\'t shown, and stays for PR C.', 'Ties and words are untouched.']
    bb, bbh = bullets(450, y + 48, why_lhod, 334, 13, P['good'])
    _, h1 = abox(24, y, 400, lhod[0], lhod[1], None, size=13)
    h1 = max(h1, 48 + bbh + 6)
    b, _ = abox(24, y, 400, lhod[0], lhod[1], None, size=13, min_h=h1)
    s += b
    s += rect(436, y, 360, h1, P['goodbg'], P['goodline'], rx=10)
    s += t(450, y + 24, 'Why it\'s there', 13, P['good'], 700)
    s += bb
    y2 = y + h1 + 12
    others = [
        ('Piranesi', ['2 highlights, in the Favourites collection.'], 'Collections and counts for a second book.'),
        ('Middlemarch', ['No highlights yet.'], 'The empty case: "No notes yet".'),
        ('A book I removed', ['Deleted, with 1 highlight.'], 'No count may include it.'),
    ]
    for title, lines_, why_ in others:
        b, h = abox(24, y2, 400, title, lines_, None, size=13)
        s += b
        w2, wh = tw(450, y2 + h / 2 + 5, why_, 334, 13, 18, fill=P['good'], weight=600)
        s += rect(436, y2, 360, h, P['goodbg'], P['goodline'], rx=10) + w2
        y2 += h + 12
    bel = ('Beloved', ['2 highlights, one tagged with Sethe.', 'Sethe: one card, with a page.'])
    b, hb = abox(820, y, 356, bel[0], bel[1], None, size=13)
    s += b
    s += rect(820, y + hb + 12, 356, 96, P['goodbg'], P['goodline'], rx=10)
    w2, _ = tw(834, y + hb + 36, 'Why it\'s there: the privacy checks need a second reader whose notes reader A must never see, '
               'and whose book reader A must not write into.', 328, 13, 18, fill=P['good'], weight=600)
    s += w2
    y = max(y2, y + hb + 108) + 10
    c, ch = caption(24, y, 'In all: 2 readers, 5 books, 12 highlights, 21 labels, 6 tags, 4 characters.', 1150, 'info', 14)
    s += c
    save('0003-db-3-test-copy.svg', y + ch + 16, 'The test copy',
         'The reset script runs supabase db reset to just before the rename, creates two confirmed readers through the Auth '
         'admin API, and loads notes_test_seed.sql. Reader A has The Left Hand of Darkness with 7 highlights, including a custom '
         'label, an unlabelled one and tagged ones, three characters with cards and leftover text, a tie and words; Piranesi '
         'in a collection; an empty Middlemarch; and a deleted book. Reader B has Beloved, for the privacy checks.', s)


# ---------- 4. the check script ----------

def checks():
    s, hh = heading(24, 40, 'The checks around the migration',
                    'Two committed scripts. The first records counts just before; the second compares and checks everything '
                    'else just after. Any problem stops it with an error that says what is wrong.', maxw=1150)
    y = 40 + hh + 26
    # left column: the sequence
    seq = [
        ('notes_migration_before.sql', ['Saves the row counts of highlights, highlight_labels and highlight_characters into migration_check.counts_before, a schema the API doesn\'t expose.'], 'info'),
        ('The migration: 20261205000000_notes_rename.sql', ['Renames the tables, columns, indexes, constraints and policies, and recreates three functions.'], None),
        ('notes_migration_check.sql', ['Three checks, in order. The first error stops the script, and the counts are kept for another try.'], 'info'),
        ('When all three pass', ['It drops migration_check and prints "notes rename: all checks passed".'], 'good'),
    ]
    x, cy = 24, y
    for i, (title, lines_, kind) in enumerate(seq):
        b, h = abox(x, cy, 400, title, lines_, kind, size=13)
        s += b
        if i < len(seq) - 1:
            s += arrow(x + 200, cy + h + 2, x + 200, cy + h + 20)
        cy += h + 22
    left_end = cy
    # right column: the three checks
    rx_, rw = 452, 724
    blocks = [
        ('Check 1: every row is still there, under its new name',
         ['notes, note_labels and note_characters each have exactly the count recorded before.'],
         'Fails with, for example: notes has 11 rows, but the highlight table had 12 before the migration.'),
        ('Check 2: nothing is still called highlight',
         ['Tables, columns (and no column still called note), indexes, constraints, policies, and the text of every function.'],
         'Fails with the list: Still named after highlights: function library_books() …'),
        ('Check 3: the app\'s functions and privacy still work',
         ['Two made-up readers. A creates a book, which must get Clue, Quote, Question, Theme; adds a character, a note and a tag; '
          'then library_books() must count 1 note and export_my_data() must have the format 2 shape.',
          'B must see none of A\'s notes, tags or labels, and must be refused when writing a note into A\'s book.',
          'Everything it writes is rolled back at the end, made-up readers included.'],
         'Fails with, for example: Reader B can see reader A\'s book: 1 notes, 0 tags, 0 labels.'),
    ]
    cy = y
    for title, lines_, fail in blocks:
        b, h = abox(rx_, cy, rw, title, lines_ + [], None, size=13)
        f_, fh = tw(rx_ + 14, cy + h + 2, fail, rw - 28, 12.5, 18, fill=P['bad'], italic=True)
        b, h2 = abox(rx_, cy, rw, title, lines_, None, size=13, min_h=h + fh + 10)
        s += b + f_
        cy += h2 + 14
    y = max(left_end, cy) + 10
    # results
    s += t(24, y + 4, 'RESULTS', 12, P['sub'], 700, extra=' letter-spacing="0.06em"')
    y += 16
    res = [('Local test copy', 'Before: 12 notes, 21 labels, 6 tags', 'After: the same', 'all checks passed'),
           ('Live project', 'Before: 4 notes, 18 labels, 3 tags', 'After: the same', 'all checks passed; no made-up readers or migration_check left')]
    for i, (where_, b4, aft, out) in enumerate(res):
        x = 24 + i * 588
        b, h = abox(x, y, 564, where_, [b4, aft, out], 'good', size=13)
        s += b
    y += h + 26
    # the check, broken on purpose
    s += t(24, y, 'DOES THE CHECK CATCH PROBLEMS? A DOCKER COPY BROKEN EIGHT WAYS, ONE AT A TIME', 12, P['sub'], 700, extra=' letter-spacing="0.06em"')
    y += 14
    broken = ['A note deleted', 'Wrong default labels', 'A function body still says highlight', 'An index still named highlight',
              'Row Level Security turned off', 'A policy that lets anyone read', 'The export in the old shape', 'No before-counts recorded']
    bw = (1152 - 3 * 12) / 4
    for i, label in enumerate(broken):
        x = 24 + (i % 4) * (bw + 12)
        yy = y + (i // 4) * 70
        s += rect(x, yy, bw, 58, P['badbg'], P['badline'], rx=10)
        b, _ = tw(x + 12, yy + 22, label, bw - 24, 13, 17, fill=P['ink'], weight=600)
        s += b + t(x + 12, yy + 48, 'The check stopped with an error', 12, P['bad'], 600)
    y += 140 + 22
    c, ch = caption(24, y, 'Each breakage made the check fail, so a pass can be trusted.', 1150, 'good', 14)
    s += c
    save('0003-db-4-checks.svg', y + ch + 16, 'The checks around the migration',
         'notes_migration_before.sql records row counts, the migration runs, and notes_migration_check.sql runs three checks: '
         'every row is still there, nothing is still named highlight, and labels, functions, the export and privacy between two '
         'made-up readers still work, all rolled back afterwards. It passed on the test copy (12 notes, 21 labels, 6 tags) and '
         'live (4, 18, 3). A Docker copy broken eight different ways made the check fail every time.', s)


# ---------- 5. offline queue ----------

def queue():
    s, hh = heading(24, 40, 'A highlight saved offline by the old app, sent after the rename',
                    'Readers can save while offline. The browser keeps the row until it can send it, in the shape the app had '
                    'then. After the rename, the new app has to accept a row in the old shape.', maxw=1150)
    y = 40 + hh + 26
    steps = [
        ('The old app, from main', ['Signed in as reader A on the test copy, before the rename. Your books shows 7 highlights.'], None),
        ('The network drops', ['The local API gateway is stopped. To the app, that\'s the same as losing the network.'], None),
        ('A highlight is saved', ['Page 250, "Queued before the rename", tagged with Genly. The app says "Saved on this device. Will sync when online."'], None),
        ('The old app is closed', ['Before the network returns, so it can\'t send the row itself. The database has no page-250 row.'], None),
        ('The migration', ['Before script, supabase db push, check script: all checks passed.'], 'info'),
        ('The new app opens', ['queued() turns note into body as it reads the row, and the row is sent to notes and note_characters.'], 'good'),
    ]
    cw, gap = 366, 27
    hs = [abox(0, 0, cw, tt, ll, k, size=13)[1] for tt, ll, k in steps]
    for row in range(2):
        hrow = max(hs[row * 3:row * 3 + 3])
        for col in range(3):
            i = row * 3 + col
            tt, ll, k = steps[i]
            x = 24 + col * (cw + gap)
            b, _ = abox(x, y, cw, tt, ll, k, size=13, min_h=hrow)
            s += b + dot(x + cw - 18, y + 18, str(i + 1), k or 'info')
            if col < 2:
                s += arrow(x + cw + 2, y + hrow / 2, x + cw + gap - 2, y + hrow / 2)
        if row == 0:
            s += arrow(24 + 2 * (cw + gap) + cw / 2, y + hrow + 2, 24 + cw / 2, y + hrow + 34, curve=(24 + 2 * (cw + gap) + cw / 2 - 200, y + hrow + 44))
        y += hrow + 46
    y -= 14
    c1, h1 = code(24, y, 564, [
        '{ row: { page: 250,',
        '         note: "Queued before the rename",',
        '         label_id: <Clue>, created_at: 01:05:24 },',
        '  charIds: [ <Genly Ai> ] }'], hl={1}, title='In the browser after step 3 (IndexedDB), old shape')
    c2, h2 = code(612, y, 564, [
        'page  250',
        'body  "Queued before the rename"',
        'label Clue      tagged  Genly Ai',
        'created_at  01:05:24 (when it was saved offline)'], hl={1}, title='In the database after step 6 (notes)')
    s += c1 + c2 + arrow(592, y + max(h1, h2) / 2, 608, y + max(h1, h2) / 2, 'good')
    y += max(h1, h2) + 20
    c, ch = caption(24, y, 'Passed: the browser\'s queue was empty afterwards, and the note shows on the Notes tab and in Genly\'s drawer. '
                    'The reverse case, the old app on the new database, is the short deploy window the rollout plans for.', 1150, 'good', 14)
    s += c
    save('0003-db-5-queue.svg', y + ch + 16, 'The offline queue across the rename',
         'Six steps: the old app signs in on the test copy; the API gateway is stopped; a highlight on page 250 tagged with '
         'Genly is saved offline and queued in the old shape with a note field; the old app is closed; the migration is '
         'applied and checked; the new app opens, converts note to body and sends it. The note arrives with its text, the Clue '
         'label, the Genly tag and its original time.', s)


# ---------- 6. failures ----------

def failures():
    s, hh = heading(24, 40, 'A failure partway leaves nothing applied',
                    'The migration file has no begin or commit of its own, like the repo\'s other migrations, so each way of '
                    'applying it has to wrap the whole file in one transaction. Each way was made to fail on purpose.', maxw=1150)
    y = 40 + hh + 26
    cols = [
        ('supabase db push', 'Local test copy', ['…the whole notes rename…', 'select 1/0;   -- added'],
         'ERROR: division by zero (SQLSTATE 22012)',
         ['highlights is still there, and notes isn\'t.', 'The note column and all 12 rows are intact.', 'The CLI doesn\'t record the migration as applied.'],
         'A copy of the supabase folder, so the real file was never edited.'),
        ('SQL editor', 'Local Studio', ['create table _tx_probe (x int);', 'select 1/0;'],
         'ERROR: 22012: division by zero',
         ['_tx_probe doesn\'t exist: the table made before the error was rolled back.'],
         'Studio asked about Row Level Security first: "Run without RLS" keeps the probe as written.'),
        ('SQL editor', 'Hosted, on the live project', ['create table _tx_probe (x int);', 'select 1/0;'],
         'ERROR: 22012: division by zero',
         ['_tx_probe doesn\'t exist, checked read-only from the CLI.'],
         'The only part of the test copy that had to use the real project. It touches no app data.'),
    ]
    cw, gap = 368, 24
    parts, hmax = [], 0
    for i, (route, where_, code_lines, err, after, note_) in enumerate(cols):
        x = 24 + i * (cw + gap)
        cy = y + 64
        c, chh = code(x + 14, cy, cw - 28, code_lines, bad={1}, title='Applied')
        cy += chh + 12
        e, eh = tw(x + 14, cy + 12, err, cw - 28, 13, 18, fill=P['bad'], weight=700, family=MONO)
        cy += eh + 18
        a, ah = abox(x + 14, cy, cw - 28, 'Afterwards', after, 'good', size=13)
        cy += ah + 12
        n, nh = tw(x + 14, cy + 12, note_, cw - 28, 12.5, 18, fill=P['sub'], italic=True)
        cy += nh + 12
        parts.append((x, route, where_, c + e + a + n))
        hmax = max(hmax, cy - y)
    for x, route, where_, body in parts:
        s += rect(x, y, cw, hmax, P['panel'], P['line'], rx=12) + rect(x, y, 5, hmax, P['good'], rx=2)
        s += t(x + 16, y + 28, route, 16, P['ink'], 700) + t(x + 16, y + 48, where_, 13, P['sub'], 600)
        p, _ = pill(x + cw - 86, y + 14, 'Passed', 'good')
        s += p + body
    y += hmax + 18
    b, bh = abox(24, y, 1152, 'Also, while building: psql --single-transaction in Docker', [
        'The same copy, ending in select 1/0, applied with psql --single-transaction: nothing applied.'], 'info', size=13)
    s += b
    y += bh + 30
    c, ch = caption(24, y, 'Either route is safe for this migration: if it fails partway, the database is left exactly as it was.', 1150, 'good', 14)
    s += c
    save('0003-db-6-failures.svg', y + ch + 16, 'A failure partway leaves nothing applied',
         'Three routes, each made to fail with select 1/0. supabase db push on the test copy stopped with division by zero and '
         'left highlights, the note column and all rows in place, with the migration not recorded. The local Studio SQL editor '
         'and the hosted SQL editor each rolled back a two-line probe, leaving no _tx_probe table. In Docker, psql '
         '--single-transaction applied nothing either.', s)


# ---------- 7. reverse ----------

def reverse():
    s, hh = heading(24, 40, 'The way back: the reverse migration',
                    'docs/reverse-migrations/20261205000000_notes_rename.reverse.sql undoes the rename. It lives outside '
                    'supabase/migrations/, so the CLI never runs it by accident. If the live check had failed, it was the first fix.', maxw=1150)
    y = 40 + hh + 26
    rows = ['Tables', 'Text column', 'Rows: entries, labels, tags', 'Your books columns', 'Export']
    states = [
        ('Before the rename', 'info', ['highlights, highlight_labels, highlight_characters', 'note', '12, 21, 6', 'last_highlight_at, hl', 'a list of books (format 1)']),
        ('After the migration', 'info', ['notes, note_labels, note_characters', 'body', '12, 21, 6', 'last_note_at, notes', '{ format: 2, exported_at, books }']),
        ('After the reverse migration', 'good', ['highlights, highlight_labels, highlight_characters', 'note', '12, 21, 6', 'last_highlight_at, hl', 'a list of books (format 1)']),
    ]
    cw, gap = 326, 86
    lab_w = 0
    hmax = 0
    built = []
    for i, (title, kind, vals) in enumerate(states):
        x = 24 + i * (cw + gap)
        cy = y + 46
        body = ''
        for r, v in zip(rows, vals):
            body += t(x + 16, cy, r.upper(), 10.5, P['sub'], 700, extra=' letter-spacing="0.05em"')
            b, h = tw(x + 16, cy + 19, v, cw - 32, 13.5, 19, fill=P['ink'], family=MONO if r in ('Tables', 'Text column', 'Your books columns') else FONT)
            body += b
            cy += h + 30
        built.append((x, title, kind, body))
        hmax = max(hmax, cy - y)
    for i, (x, title, kind, body) in enumerate(built):
        _, fg, bg, ln = KIND[kind]
        s += rect(x, y, cw, hmax, bg, ln, rx=12, sw=1.5) + t(x + 16, y + 28, title, 16, fg, 700) + body
        if i < 2:
            label = 'migration' if i == 0 else 'reverse'
            s += arrow(x + cw + 4, y + hmax / 2, x + cw + gap - 4, y + hmax / 2, 'good' if i else 'sub', sw=2.2)
            s += t(x + cw + gap / 2, y + hmax / 2 - 10, label, 12, P['sub'], 700, 'middle')
    y += hmax + 18
    b, bh = bullets(30, y + 14, [
        'In Docker, the schema after the reverse matched the original exactly.',
        'On the test copy, the reverse gave back the names, the note column, all rows, the old library_books() and the format 1 '
        'export. The migration was then applied again, and passed its check.'], 1140, 14)
    s += b
    y += bh + 20
    save('0003-db-7-reverse.svg', y, 'The reverse migration',
         'Three states side by side. Before the rename: the highlight tables, a note column, 12, 21 and 6 rows, library_books() '
         'returning hl, and a format 1 export. After the migration: the notes tables, a body column, the same rows, and a format 2 '
         'export. After the reverse migration: everything as it was before. In Docker the schema matched exactly; on the test copy '
         'the migration was then applied again and passed its check.', s)


# ---------- 8. live run ----------

def live():
    s, hh = heading(24, 40, 'The live run, step by step',
                    'Every step was run from this repo with the Supabase CLI, and every result was checked before the next step.', maxw=1150)
    y = 40 + hh + 26
    steps = [
        ('Record the history', 'info', ['supabase migration repair', '  --status applied <six versions>'],
         ['The six earlier migrations had been run in the SQL editor, so the CLI didn\'t know about them. Recorded without running any SQL.',
          'db push --dry-run: would apply only the rename.']),
        ('Back up', 'info', ['supabase db dump --remote', '  -f schema.sql / --data-only / --role-only'],
         ['schema.sql 31 KB (before the rename), data.sql 51 KB, roles.sql: outside the repo, readable only by you.',
          'Rows in the dump matched the live counts for every table compared.']),
        ('Before script', 'info', ['notes_migration_before.sql'],
         ['Recorded 4 highlights, 18 labels, 3 tags.', 'The same as the backup.']),
        ('Apply the migration', 'info', ['supabase db push --remote'],
         ['Applied 20261205000000_notes_rename.sql.', 'notes holds the 4 rows, highlights is gone, and the history marks it applied.']),
        ('Check', 'good', ['notes_migration_check.sql'],
         ['notes rename: all checks passed.', 'No made-up readers or books left; migration_check dropped; 4, 18 and 3 rows intact.']),
        ('Merge PR A', 'today', ['GitHub Pages deploys main'],
         ['About 2 minutes to build, plus up to 10 minutes of browser caching.', 'Until then the old site can\'t load or save notes; a reload fixes it.']),
    ]
    cw, gap = 366, 27
    hs = []
    for title, kind, cmd, res in steps:
        c, chh = code(0, 0, cw - 28, cmd, size=12)
        b, bh = bullets(0, 0, res, cw - 28, 13)
        hs.append(40 + chh + 14 + bh + 8)
    for row in range(2):
        hrow = max(hs[row * 3:row * 3 + 3])
        for col in range(3):
            i = row * 3 + col
            title, kind, cmd, res = steps[i]
            x = 24 + col * (cw + gap)
            _, fg, bg, ln = KIND[kind]
            s += rect(x, y, cw, hrow, bg, ln, rx=12, sw=1.5) + dot(x + 22, y + 22, str(i + 1), 'good' if kind == 'good' else ('today' if kind == 'today' else 'info'))
            s += t(x + 42, y + 27, title, 15, P['ink'], 700)
            if i == 5:
                p, _ = pill(x + cw - 74, y + 10, 'Next', 'today')
                s += p
            c, chh = code(x + 14, y + 42, cw - 28, cmd, size=12)
            b, _ = bullets(x + 16, y + 42 + chh + 22, res, cw - 30, 13)
            s += c + b
            if col < 2:
                s += arrow(x + cw + 2, y + hrow / 2, x + cw + gap - 2, y + hrow / 2)
        if row == 0:
            s += arrow(24 + 2 * (cw + gap) + cw / 2, y + hrow + 2, 24 + cw / 2, y + hrow + 34, curve=(24 + 2 * (cw + gap) + cw / 2 - 200, y + hrow + 44))
        y += hrow + 46
    y -= 20
    c, ch = caption(24, y, 'If the check had failed: don\'t merge, apply the reverse migration, and restore the backup only if that isn\'t enough.', 1150, 'info', 14)
    s += c
    save('0003-db-8-live.svg', y + ch + 16, 'The live run, step by step',
         'Six steps on the live project: record the CLI history for the six earlier migrations; back up schema, data and roles '
         'with matching row counts; run the before script (4 highlights, 18 labels, 3 tags); apply the migration with supabase db '
         'push --remote; run the check script, which passed with nothing left behind; then merge PR A, after which GitHub Pages '
         'takes about 2 minutes plus up to 10 minutes of caching.', s)


FIGS = (why, where, test_copy, checks, queue, failures, reverse, live)

if __name__ == '__main__':
    for f in FIGS:
        f()
    rsvg = shutil.which('rsvg-convert')
    for name in sorted(os.listdir(OUT)):
        if name.startswith('0003-db-') and name.endswith('.svg'):
            if rsvg:
                subprocess.run([rsvg, '-z', '2', os.path.join(OUT, name), '-o', os.path.join(OUT, name[:-4] + '.png')], check=True)
            print(name)
