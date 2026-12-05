"""Figures for the open questions in RFC 0003 (0003-oq-*.svg). Run: python3 questions.py

The app mockups follow the real desktop character drawer and notes list: the same sections, controls and
type sizes, measured from the running app."""
from lib import *

W = 1200
KIND['warn'] = ('', P['warn'], P['warnbg'], P['warnline'])
LABEL['Fact'] = '#9be7e0'   # teal, the label PR C gives converted facts
DRAWER_W = 420
PAD = 24


def trash(x, y):
    """A small bin icon centred on (x, y), like the one on a fact card."""
    c = A['muted']
    return (f'<path d="M{x - 6} {y - 5} h12 M{x - 2} {y - 7} h4 M{x - 5} {y - 5} l1 11 h8 l1 -11" '
            f'fill="none" stroke="{c}" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/>')


def drawer_head(x, y, name, w=DRAWER_W):
    """The top of the desktop character drawer: title, name, Rename, role and first page. Returns (svg, height)."""
    s = t(x + PAD, y + 32, 'Character', 14, A['muted'])
    s += t(x + w - PAD, y + 33, '×', 20, A['muted'], 400, 'middle')
    s += t(x + PAD, y + 80, name, 26, A['text'], 700)
    bx = x + PAD + width_of(name, 26, 700) + 14
    s += rect(bx, y + 57, 76, 32, 'none', A['bstrong'], rx=10) + t(bx + 38, y + 78, 'Rename', 13, A['text'], 600, 'middle')
    s += field_label(x + PAD, y + 118, 'Role or job')
    s += textbox(x + PAD, y + 126, 262, 40, 'Tea shop assistant', size=14)
    s += field_label(x + PAD + 280, y + 118, 'First seen, page')
    s += textbox(x + PAD + 280, y + 126, 92, 40, '1', size=14)
    return s, 196


def fact_card(x, y, w, text, page=None):
    """A quick-fact card: text, an optional page under it, and a bin. Returns (svg, height)."""
    h = 62 if page else 46
    s = rect(x, y, w, h, A['surface'], A['border'], rx=14)
    s += t(x + 16, y + 28, text, 14, A['secondary'])
    if page:
        s += t(x + 16, y + 48, page, 13, A['muted'])
    s += trash(x + w - 24, y + h / 2)
    return s, h


def row(x, y, w, page, label, body=None, quote=None, date=None, mentions=None):
    """A note row: page column, then label and date, quote, body and the characters it's about."""
    cap = 'Page' if page else 'No page'
    s = t(x, y + 16, cap, 12, A['muted'])
    if page:
        s += t(x, y + 46, page, 26, A['text'], 700)
    cx, cw = x + 76 + 18, w - 76 - 18
    cy = y + 16
    s += labelline(cx, cy, label)
    if date:
        s += t(x + w, cy, date, 12, A['muted'], 400, 'end')
    cy += 6
    if quote:
        q, h = tw(cx, cy + 20, '“' + quote + '”', cw, 15, 22, fill=A['quote'], family=SERIF, italic=True)
        s += q
        cy += h + 2
    if body:
        b, h = tw(cx, cy + 20, body, cw, 14, 20, fill=A['secondary'])
        s += b
        cy += h
    if mentions:
        s += t(cx, cy + 20, mentions, 12, A['blue'])
        cy += 20
    h = max(cy - y + 16, 64)
    s += line(x, y + h, x + w, y + h, A['divider'], 1)
    return s, h


def outline(x, y, w, h, kind, dash=None):
    return rect(x, y, w, h, 'none', KIND[kind][1], rx=10, sw=2, dash=dash)


def tabs(x, y, items, selected):
    """Lexicon / Characters / Notes tabs with their counts."""
    s, cx = '', x
    for name, n in items:
        on = name == selected
        s += t(cx, y, name, 15, A['text'] if on else A['muted'], 600 if on else 500)
        nw = width_of(name, 15, 600 if on else 500)
        s += rect(cx + nw + 8, y - 14, 22, 20, A['raised'], rx=10) + t(cx + nw + 19, y + 1, str(n), 12, A['muted'], 700, 'middle')
        if on:
            s += rect(cx - 4, y + 14, nw + 38, 2, A['accent'])
        cx += nw + 56
    return s


# Notes about Thi Ja, in page order (notes without a page first).
THIJA = [
    dict(page=None, label='Theme', body='She is braver than she thinks.', date='3 Dec'),
    dict(page='4', label='Clue', body='She hides the letter in the tea tin. She knows more than she says.', date='29 Nov'),
    dict(page='11', label='Question', quote='Nothing happened. He was with me all evening.',
         body='She lies to Aunt May to protect Ko Aung.', date='1 Dec'),
]
FACTS = [("Works at her aunt's tea shop", None), ('Has a younger brother, Ko Aung', 'p. 2'),
         ('Avoids talking about her mother', 'p. 9')]


def oq1():
    s, _ = heading(24, 40, 'Open question 1: quick facts and notes about a character',
                   'After PR A and PR B, Thi Ja\'s drawer has two places to write about her. This is how each one looks in '
                   'the app, and where what you write shows up. Option B was chosen: PR C turns the facts into notes.')

    # ------------------------------------------------------------------ option A
    ay = 100
    body = ''
    dx, dy = 48, ay + 56
    head, hh = drawer_head(dx, dy, 'Thi Ja')
    body += head
    # Quick facts
    sy = dy + hh + 24
    body += section(dx + PAD, sy, DRAWER_W - 2 * PAD, 'Quick facts', 3, '+ Add fact')
    body += t(dx + PAD, sy + 26, 'Drag a card to reorder.', 13, A['muted'])
    cy = sy + 40
    for text, page in FACTS:
        c, h = fact_card(dx + PAD, cy, DRAWER_W - 2 * PAD, text, page)
        body += c
        cy += h + 8
    facts_box = (dx + 10, sy - 22, DRAWER_W - 20, cy - sy + 22 + 4)
    # Notes about Thi Ja
    ny = cy + 34
    body += section(dx + PAD, ny, DRAWER_W - 2 * PAD, 'Notes about Thi Ja', 3, '+ Add note about Thi Ja')
    sg, _ = seg(dx + PAD, ny + 16, ['By page', 'By date'], 'By page', size=12, h=28)
    body += sg
    ry = ny + 64
    rows_y = []
    for n in THIJA:
        r, h = row(dx + PAD, ry, DRAWER_W - 2 * PAD, n['page'], n['label'], n.get('body'), n.get('quote'), n['date'],
                   'Also: Ko, Aunt' if n['label'] == 'Question' else None)
        body += r
        rows_y.append((ry, h))
        ry += h + 14
    notes_box = (dx + 10, ny - 22, DRAWER_W - 20, ry - ny + 22 - 6)
    drawer_h = ry - dy + 10
    s_drawer = rect(dx, dy, DRAWER_W, drawer_h, A['surface'], A['border'], rx=14)

    # Notes tab
    nx, nw = 560, 592
    tab = ''
    tab += tabs(nx + 24, dy + 36, [('Lexicon', 0), ('Characters', 3), ('Notes', 4)], 'Notes')
    tab += line(nx, dy + 56, nx + nw, dy + 56, A['divider'], 1)
    tab += eyebrow(nx + 24, dy + 96, 'Your notes')
    ch, _ = chips(nx + 122, dy + 77, [('All 4', {'selected': True}), ('Clue 2', {}), ('Theory 0', {}), ('Question 1', {}),
                                      ('Theme 1', {})], size=12, h=28)
    tab += ch
    sg, _ = seg(nx + 24, dy + 120, ['By page', 'By date'], 'By page', size=12, h=28)
    tab += sg
    listing = [
        dict(THIJA[0], mentions='Thi'),
        dict(THIJA[1], mentions='Thi'),
        dict(page='7', label='Clue', body='Aunt May never closes the shop on Sundays.', date='30 Nov', mentions='Aunt'),
        dict(THIJA[2], mentions='Thi, Ko, Aunt'),
    ]
    ly = dy + 172
    tab_boxes = []
    for n in listing:
        r, h = row(nx + 24, ly, nw - 48, n['page'], n['label'], n.get('body'), n.get('quote'), n['date'], n['mentions'])
        tab += r
        if 'Thi' in n['mentions']:
            tab_boxes.append((nx + 12, ly - 6, nw - 24, h + 8))
        ly += h + 14
    tab_h = ly - dy + 6
    s_tab = screen(nx, dy, nw, tab_h)

    # numbered callouts under each mock
    oy = dy + drawer_h + 26
    oy3 = dy + tab_h + 26
    c1, h1 = note(dx, oy, '1', 'Quick facts are saved on Thi Ja herself. They are short, stay in the order you drag them '
                  'and can have a page. They have no label and no date, and they show only here.', DRAWER_W, 'warn')
    c2, h2 = note(dx, oy + h1 + 14, '2', 'Notes about Thi Ja are ordinary notes that name her. They have labels, dates '
                  'and quotes, and sort by page or by date.', DRAWER_W, 'info')
    c3, h3 = note(nx, oy3, '3', 'The Notes tab lists every note in the book. The three notes about Thi Ja are here too, '
                  'outlined in blue. Her quick facts are not.', nw, 'info')
    # the question
    qy = max(oy + h1 + 14 + h2, oy3 + h3) + 22
    qtext = ('Something you know about Thi Ja could go in either place. "Works at her aunt\'s tea shop" is clearly a fact, '
             'and "She is braver than she thinks" is clearly a thought. But what about "She is afraid of her aunt"? '
             'If you keep wondering which section you used, the two kinds are getting in the way.')
    qb, qh = tw(dx + 16, qy + 50, qtext, 1104 - 32, 14, 21, fill=P['ink'])
    q = rect(dx, qy, 1104, qh + 46, P['warnbg'], P['warnline'], rx=10, sw=1.5)
    q += t(dx + 16, qy + 28, 'The question: is it always clear which one to use?', 15, P['warn'], 700)
    q += qb
    a_h = qy + qh + 46 + 24 - ay

    s += panel(24, ay, 1152, a_h, 'today', 'Option A, after PR A and PR B: keep both (not chosen)')
    s += s_drawer + body + s_tab + tab
    s += outline(*facts_box, 'warn') + outline(*notes_box, 'info')
    for b in tab_boxes:
        s += outline(*b, 'info', '6 4')
    s += dot(dx + DRAWER_W - 4, facts_box[1] + 2, '1', 'warn') + dot(dx + DRAWER_W - 4, notes_box[1] + 2, '2', 'info')
    s += dot(nx + nw - 8, dy + 172 - 10, '3', 'info')
    s += c1 + c2 + c3 + q

    # ------------------------------------------------------------------ option B
    by = ay + a_h + 24
    dy2 = by + 56
    b = ''
    head, hh = drawer_head(dx, dy2, 'Thi Ja')
    b += head
    ny = dy2 + hh + 24
    b += section(dx + PAD, ny, DRAWER_W - 2 * PAD, 'Notes about Thi Ja', 6, '+ Add note about Thi Ja')
    sg, _ = seg(dx + PAD, ny + 16, ['By page', 'By date'], 'By page', size=12, h=28)
    b += sg
    ry = ny + 64
    merged = [
        dict(page=None, label='Fact', body="Works at her aunt's tea shop", date='5 Dec', fact=True),
        dict(THIJA[0]),
        dict(page='2', label='Fact', body='Has a younger brother, Ko Aung', date='5 Dec', fact=True),
        dict(THIJA[1]),
        dict(page='9', label='Fact', body='Avoids talking about her mother', date='5 Dec', fact=True),
    ]
    fact_boxes = []
    for n in merged:
        r, h = row(dx + PAD, ry, DRAWER_W - 2 * PAD, n['page'], n['label'], n.get('body'), n.get('quote'), n['date'])
        b += r
        if n.get('fact'):
            fact_boxes.append((dx + 12, ry - 6, DRAWER_W - 24, h + 8))
        ry += h + 14
    b += t(dx + PAD, ry + 8, '+ 1 more', 13, A['muted'])
    drawer2_h = ry + 26 - dy2
    s_drawer2 = rect(dx, dy2, DRAWER_W, drawer2_h, A['surface'], A['border'], rx=14)

    cx, cw = 520, 620
    cy = dy2 + 8
    callouts = [
        ('good', 'One place. Everything about Thi Ja is a note, with labels, dates and quotes, sorted the same way, '
                 'and listed in the Notes tab too.'),
        ('good', 'Each fact becomes a note with the Fact label (outlined in green), so the Fact chip finds them all. '
                 'They are dated when PR C runs, in card order, so By date, oldest first, keeps the order you dragged.'),
        ('bad', 'After that, the drag order isn\'t kept. In page order, "Works at her aunt\'s tea shop" sits among clues '
                'and theories, and the facts are listed in the Notes tab too.'),
        ('good', 'PR C moves every character\'s cards into notes with a data migration. Nothing is lost.'),
    ]
    cs = ''
    for i, (kind, text) in enumerate(callouts, 1):
        c, h = note(cx, cy, str(i), text, cw, kind, size=14)
        cs += c
        cy += h + 18
    b_h = max(drawer2_h, cy - dy2) + 56 + 24

    s += panel(24, by, 1152, b_h, 'good', 'Option B, chosen: PR C turns quick facts into notes')
    s += s_drawer2 + b
    for fb in fact_boxes:
        s += outline(*fb, 'good', '6 4')
    s += cs

    return svg('0003-oq-1.svg', W, by + b_h + 24, 'Open question 1: quick facts and notes about a character',
               'Option A, after PR A and PR B (not chosen): Thi Ja\'s drawer has Quick facts, short cards saved on her '
               'in the order you drag them, with no label or date, shown only in the drawer; and Notes about Thi Ja, '
               'ordinary notes with labels and dates that also appear in the Notes tab, so it is not always clear which '
               'one to use. Option B, chosen for PR C: each fact becomes a note about her with a Fact label, dated in '
               'card order, giving one place to write and search; the drag order is not kept after that, and the facts '
               'are also listed in the Notes tab.', s)


if __name__ == '__main__':
    print(oq1())
