"""Figures for the UX review comments in RFC 0003 (0003-ux-*.svg). Run: python3 ux.py"""
from lib import *

W = 1200
PX = (24, 612)
PW = 564


def two_panels(y, h, left='bad', right='good', llabel=None, rlabel=None):
    return panel(PX[0], y, PW, h, left, llabel) + panel(PX[1], y, PW, h, right, rlabel)


def capture(x, y, page, thought, label='Page (optional)', clear=False, placeholder=None, w=300, wrap_label=False,
            focus=False):
    """Phone quick-capture card."""
    s = rect(x, y, w, 236, A['surface'], A['border'], rx=14)
    s += eyebrow(x + 14, y + 26, 'Quick capture')
    fx, fy = x + 14, y + 56
    if wrap_label:
        s += field_label(fx, fy - 8, 'Page (optional)')
    else:
        s += field_label(fx, fy - 8, label)
    s += textbox(fx, fy, 84, 56, page, placeholder, size=22, bold=True, clip_id=None, ground=A['bg'])
    if clear and page:
        cx, cy = fx + 84 - 16, fy + 28
        s += f'<circle cx="{cx}" cy="{cy}" r="10" fill="{A["active"]}"/>' + t(cx, cy + 5, '×', 15, A['text'], 600, 'middle')
    tx = fx + 94
    s += field_label(tx, fy - 8, 'Your note')
    s += textbox(tx, fy, w - 28 - 94, 112, thought, 'What stuck with you?', size=14, focus=focus)
    s += button(x + 14, y + 182, w - 28, 'Save note')
    return s


def ux1():
    s, _ = heading(24, 40, 'UX 1: the remembered page will attach the wrong page',
                   'Quick capture keeps the last page between saves. That helps when your next note is on the same page, '
                   'but a note about the whole story then gets that page too.')
    y0 = 92
    s += two_panels(y0, 560)
    # left
    lx = PX[0] + 20
    s += capture(lx, y0 + 52, '42', 'Thi Ja never says why she left home.', focus=True)
    n, h = note(lx + 320, y0 + 70, '1', 'Your last note was on p. 42, so the page field still says 42.', 220)
    s += n
    n, h2 = note(lx + 320, y0 + 70 + h + 18, '2', 'This thought is about the whole story. You type it and press Save without looking at the page.', 220)
    s += n
    s += arrow(lx + 150, y0 + 296, lx + 150, y0 + 330, 'bad')
    c, ch = notecard(lx, y0 + 338, 300, 'p. 42', 'Theme', body='Thi Ja never says why she left home.', warn=True)
    s += c
    cap, _ = caption(lx, y0 + 338 + ch + 24, 'Saved on p. 42 by mistake, and nothing tells you. You find out weeks later.', 520)
    s += cap
    # right
    rx = PX[1] + 20
    s += capture(rx, y0 + 52, '42', 'Thi Ja never says why she left home.', clear=True, focus=True)
    s += rect(rx + 14 + 84 - 28, y0 + 52 + 56 + 16, 24, 24, 'none', P['good'], rx=12, sw=2)
    n, h = note(rx + 320, y0 + 70, '1', 'A × clears the remembered page in one tap.', 220, 'good')
    s += n
    n, _ = note(rx + 320, y0 + 70 + h + 18, '2', 'The confirmation says where the note went, so a wrong page shows up at once.', 220, 'good')
    s += n
    s += arrow(rx + 150, y0 + 296, rx + 150, y0 + 330, 'good')
    s += toast(rx, y0 + 338, 300, 'Saved on p. 42', 'Undo')
    s += t(rx + 150, y0 + 404, 'or, after tapping ×', 12, P['sub'], 400, 'middle')
    s += toast(rx, y0 + 418, 300, 'Saved, no page', 'Undo')
    cap, _ = caption(rx, y0 + 500, 'Either way you see where the note went before you move on.', 520, 'good')
    s += cap
    return svg('0003-ux-1.svg', W, 676, 'UX 1: the remembered page attaches the wrong page',
               'Left, as proposed: quick capture still shows page 42 from the previous note, the reader writes a thought about '
               'the whole story and saves, and the note is silently saved on page 42. Right, suggested: the page field has a '
               'clear button, and the confirmation says "Saved on p. 42" or "Saved, no page".', s)


def ux2():
    s, _ = heading(24, 40, 'UX 2: the page field is too narrow for its new label and placeholder',
                   'The phone page field is 84 px wide with 22 px bold digits, and the desktop page column is 76 px wide '
                   'with a 26 px numeral. Neither has room for words.')
    y0 = 92
    s += two_panels(y0, 470)
    for i, good in enumerate((False, True)):
        x = PX[i] + 20
        y = y0 + 60
        s += eyebrow(x, y + 4, 'Phone, quick capture', P['sub'])
        # phone page field, life size
        fy = y + 40
        s += rect(x, fy - 26, 250, 120, A['surface'], A['border'], rx=12)
        if good:
            s += field_label(x + 16, fy, 'Page')
            s += textbox(x + 16, fy + 8, 84, 56, None, '–', size=22, bold=True)
            s += t(x + 16, fy + 82, 'Optional', 12, A['muted'])
        else:
            s += field_label(x + 16, fy, 'Page (optional)')
            lw = width_of('Page (optional)', 12, 500)
            s += textbox(x + 16, fy + 8, 84, 56, None, 'Whole book', size=22, bold=True, clip_id='c2a')
            s += line(x + 100, fy - 18, x + 100, fy + 70, P['bad'], 1.5, '3 3')
            s += rect(x + 98, fy - 14, x + 16 + lw - (x + 98) + 6, 19, 'none', P['bad'], rx=4, sw=1.5, dash='4 3')
        # 84px dimension
        s += line(x + 16, fy + 98, x + 100, fy + 98, P['sub'], 1) + t(x + 58, fy + 112, '84 px', 11, P['sub'], 600, 'middle')
        notes_x = x + 270
        if good:
            n, h = note(notes_x, y + 46, '1', 'Label stays short: Page.', 250, 'good')
            s += n
            n, h2 = note(notes_x, y + 46 + h + 12, '2', '"Optional" sits underneath in small type, and the placeholder is a dash, which fits.', 250, 'good')
            s += n
        else:
            n, h = note(notes_x, y + 46, '1', '"Page (optional)" runs past the field and wraps or gets cut off.', 250)
            s += n
            n, h2 = note(notes_x, y + 46 + h + 12, '2', '"Whole book" at 22 px bold is cut to "Whole b". A placeholder also vanishes as you type, so it can\'t be the label.', 250)
            s += n
        # desktop row
        dy = y + 210
        s += eyebrow(x, dy, 'Desktop, notes list', P['sub'])
        s += rect(x, dy + 14, 524, 104, A['surface'], A['border'], rx=12)
        if good:
            r, _ = noterow(x + 20, dy + 30, 484, None, 'Theme', body='The tea shop is the only place Thi Ja feels safe.',
                           page_caption='No page')
            s += r
            n, _ = note(x, dy + 142, '3', 'A missing page gets its own small caption and an empty number slot, designed in the design system.', 520, 'good')
        else:
            s += f'<clipPath id="c2b"><rect x="{x + 1}" y="{dy + 15}" width="522" height="102" rx="12"/></clipPath>'
            r = t(x + 20, dy + 46, 'Page', 12, A['muted']) + t(x + 20, dy + 76, 'Whole book', 26, A['text'], 700)
            r += labelline(x + 116, dy + 46, 'Theme')
            body, _ = tw(x + 116, dy + 72, 'The tea shop is the only place Thi Ja feels safe.', 380, 14, 20, fill=A['secondary'])
            s += f'<g clip-path="url(#c2b)">{r}{body}</g>'
            s += rect(x + 16, dy + 28, 84, 60, 'none', P['bad'], rx=6, sw=2, dash='5 3')
            n, _ = note(x, dy + 142, '3', '"Whole book" in the 76 px number column runs into the note text.', 520)
        s += n
    return svg('0003-ux-2.svg', W, 586, 'UX 2: the page field is too narrow',
               'Left, as proposed: on phone the label "Page (optional)" overflows the 84 px page field and the placeholder '
               '"Whole book" is cut off; on desktop "Whole book" in the 26 px page numeral runs into the note text. Right, '
               'suggested: the label is "Page" with "Optional" underneath and a dash as placeholder; on desktop a missing '
               'page shows a small "No page" caption and an empty number slot.', s)


def drawer(x, y, w, h, name):
    s = rect(x, y, w, h, A['surface'], A['border'], rx=14)
    s += f'<circle cx="{x + 30}" cy="{y + 32}" r="14" fill="#6a3bbf"/>' + t(x + 30, y + 37, name[0], 13, '#fff', 700, 'middle')
    s += t(x + 54, y + 38, name, 17, A['text'], 800)
    s += t(x + w - 20, y + 38, '×', 18, A['muted'], 400, 'middle')
    s += line(x, y + 60, x + w, y + 60, A['divider'], 1)
    return s


def card_small(x, y, w, text, page=None):
    s = rect(x, y, w, 38, A['raised'], A['border'], rx=8) + t(x + 12, y + 24, text, 13, A['text'])
    if page:
        s += t(x + w - 12, y + 24, page, 12, A['muted'], 400, 'end')
    return s


def mini_note(x, y, w, page, label, body):
    s = ''
    hx = x
    if page:
        s += t(hx, y, page, 12, A['text'], 700)
        hx += width_of(page, 12, 700) + 10
    s += labelline(hx, y, label)
    b, h = tw(x, y + 20, body, w, 13, 18, fill=A['secondary'])
    return s + b + line(x, y + 14 + h + 6, x + w, y + 14 + h + 6, A['divider'], 1), h + 30


def ux3():
    s, _ = heading(24, 40, 'UX 3: the character drawer makes the motivating case ambiguous',
                   'Characters already have note cards. After the rename, the drawer would show two sections about notes, '
                   'kept in two different places.')
    y0 = 92
    s += two_panels(y0, 510)
    # left
    x, y = PX[0] + 20, y0 + 52
    s += drawer(x, y, 320, 420, 'Thi Ja')
    s += section(x + 18, y + 92, 284, 'Notes', 2, '+ Add note')
    s += card_small(x + 18, y + 104, 284, 'Works at her aunt\'s tea shop')
    s += card_small(x + 18, y + 150, 284, 'Avoids talking about her mother', 'p. 9')
    s += section(x + 18, y + 226, 284, 'Tagged in notes', 2)
    yy = y + 252
    for page, lab, body in (('p. 4', 'Clue', 'She hides the letter in the tea tin.'), (None, 'Theme', 'She is braver than she thinks.')):
        m, h = mini_note(x + 18, yy, 284, page, lab, body)
        s += m
        yy += h
    s += rect(x + 10, y + 74, 300, 30 + 0, 'none', P['bad'], rx=6, sw=2, dash='5 3')
    s += rect(x + 10, y + 208, 300, 30, 'none', P['bad'], rx=6, sw=2, dash='5 3')
    n, h = note(x + 340, y + 90, '1', 'Two sections both about notes, stored in two places: cards on the character, and notes from the Notes tab.', 180)
    s += n
    n, h2 = note(x + 340, y + 90 + h + 16, '2', 'You want to write "she is braver than she thinks". Which one do you use? Either works, so your observations get split.', 180)
    s += n
    # right
    x, y = PX[1] + 20, y0 + 52
    s += drawer(x, y, 320, 420, 'Thi Ja')
    s += section(x + 18, y + 92, 284, 'Quick facts', 2, '+ Add fact')
    s += card_small(x + 18, y + 104, 284, 'Works at her aunt\'s tea shop')
    s += card_small(x + 18, y + 150, 284, 'Avoids talking about her mother', 'p. 9')
    s += section(x + 18, y + 226, 284, 'Notes about Thi Ja', 2)
    s += t(x + 18, y + 252, '+ Add note about Thi Ja', 13, A['accent'], 600)
    s += rect(x + 10, y + 234, 186, 26, 'none', P['good'], rx=6, sw=2)
    yy = y + 282
    for page, lab, body in (('p. 4', 'Clue', 'She hides the letter in the tea tin.'), (None, 'Theme', 'She is braver than she thinks.')):
        m, h = mini_note(x + 18, yy, 284, page, lab, body)
        s += m
        yy += h
    # the pre-filled form
    fx, fy = x + 334, y + 150
    s += arrow(x + 200, y + 248, fx - 6, fy + 120, 'good')
    s += rect(fx, fy, 186, 196, A['surface'], A['border'], rx=12)
    s += t(fx + 12, fy + 24, 'New note', 14, A['text'], 800)
    s += field_label(fx + 12, fy + 48, 'Page')
    s += textbox(fx + 12, fy + 56, 60, 34, None, '–', size=16, bold=True)
    s += t(fx + 80, fy + 78, 'Optional', 11, A['muted'])
    s += field_label(fx + 12, fy + 112, 'Who is it about?')
    c, _ = chip(fx + 12, fy + 120, 'Thi Ja', selected=True, size=12, h=26, check=True)
    s += c
    s += textbox(fx + 12, fy + 154, 162, 30, None, 'What are you thinking?', size=12)
    n, h = note(fx, fy + 216, '2', 'One place for your thinking: the normal note form, with Thi Ja chosen and no page.', 200, 'good')
    s += n
    n, _ = note(x + 334, y + 90, '1', 'The cards get a name that says what they are for.', 190, 'good')
    s += n
    return svg('0003-ux-3.svg', W, 626, 'UX 3: the character drawer makes the motivating case ambiguous',
               'Left, as proposed: the drawer for Thi Ja has a Notes section of cards and a Tagged in notes section, so an '
               'observation about her could go in either. Right, suggested: the cards become Quick facts, the second section '
               'becomes Notes about Thi Ja, and its "+ Add note about Thi Ja" action opens the normal note form with Thi Ja '
               'already chosen and the page empty.', s)


def ux4():
    s, _ = heading(24, 40, 'UX 4: "Who is in it?" assumes a scene from the book',
                   'A note about a character isn\'t something they are in; it\'s about them. And the RFC would use three '
                   'different words for the same link.')
    y0 = 92
    s += two_panels(y0, 360)
    for i, good in enumerate((False, True)):
        x, y = PX[i] + 20, y0 + 56
        s += rect(x, y, 300, 170, A['surface'], A['border'], rx=12)
        s += field_label(x + 14, y + 26, 'Your note')
        s += textbox(x + 14, y + 34, 272, 44, 'She is braver than she thinks.', size=14)
        s += field_label(x + 14, y + 104, 'Who is it about?' if good else 'Who is in it?', A['text'] if good else A['muted'])
        c, _ = chips(x + 14, y + 116, [('Thi Ja', {'selected': True}), 'Ko Aung', 'Aunt May'], size=12, h=28)
        s += c
        s += rect(x + 8, y + 88, 160 if good else 130, 24, 'none', P['good'] if good else P['bad'], rx=6, sw=2, dash=None if good else '5 3')
        # three places table
        tx, ty = x + 320, y
        s += t(tx, ty + 12, 'The same link is called…', 12, P['sub'], 700)
        rows = [('Form', 'Who is it about?' if good else 'Who is in it?'),
                ('Drawer heading', 'Notes about Thi Ja' if good else 'Tagged in notes'),
                ('Empty state', '…when you choose Thi Ja under Who is it about?' if good else '…No notes tag Thi Ja yet…')]
        yy = ty + 36
        for k, v in rows:
            s += t(tx, yy, k, 12, P['sub'])
            b, h = tw(tx, yy + 18, v, 200, 13, 18, fill=P['good'] if good else P['bad'], weight=600)
            s += b
            yy += h + 26
        if good:
            cap, _ = caption(x, y + 200, 'One phrase everywhere: notes are about characters.', 520, 'good')
        else:
            cap, _ = caption(x, y + 200, 'Thi Ja isn\'t in this note; it\'s about her. Three words (in it, tagged, tag) for one idea.', 520)
        s += cap
    return svg('0003-ux-4.svg', W, 476, 'UX 4: "Who is in it?" assumes a scene',
               'Left, as proposed: the note form asks "Who is in it?" for a note about Thi Ja, and the same link is called '
               '"in it", "tagged" and "tag" in different places. Right, suggested: the form asks "Who is it about?" and the '
               'drawer heading reads "Notes about Thi Ja".', s)


def ux5():
    s, _ = heading(24, 40, 'UX 5: "Whole book" claims more than the data knows',
                   'A note with no page might be about a chapter, a theme or one character. The data only says there is no page.')
    y0 = 92
    s += two_panels(y0, 400)
    rows = [(None, 'Clue', 'Ch. 4: the bus scene mirrors the opening.'),
            (None, 'Theme', 'The tea shop is the only place Thi Ja feels safe.'),
            ('12', 'Quote', 'She folds the letter twice and puts it away.')]
    for i, good in enumerate((False, True)):
        x, y = PX[i] + 20, y0 + 56
        s += rect(x, y, 524, 260, A['surface'], A['border'], rx=12)
        yy = y + 30
        if not good:
            s += eyebrow(x + 20, yy, 'Whole book')
            yy += 14
        for j, (page, lab, body) in enumerate(rows):
            if page and not good:
                pass
            if good:
                r, h = noterow(x + 20, yy, 484, page if page else None, lab, body=body,
                               page_caption='Page' if page else 'No page')
            else:
                r, h = noterow(x + 20, yy, 484, page if page else None, lab, body=body,
                               page_caption='Page' if page else 'Whole book', warn_slot=(j == 0))
            s += r
            yy += h + 8
        if good:
            cap, _ = caption(x, y + 290, '"No page" says only what the data knows. An empty number slot already stands out next to rows that have a page, so no divider is needed.', 520, 'good')
        else:
            cap, _ = caption(x, y + 290, 'The first note is about chapter 4, but it is filed under "Whole book".', 520)
        s += cap
    return svg('0003-ux-5.svg', W, 516, 'UX 5: "Whole book" claims more than the data knows',
               'Left, as proposed: notes without a page sit under a "Whole book" divider, including one about chapter 4. '
               'Right, suggested: the same notes show a small "No page" caption instead, with no divider.', s)


THEORY = [('12 Nov', 'Thi Ja is lying about the letter.'),
          ('18 Nov', 'Maybe she isn\'t lying. She\'s protecting someone.'),
          ('25 Nov', 'She\'s protecting her brother. It was his letter.')]


def ux6():
    s, _ = heading(24, 40, 'UX 6: "Newest first" is backwards for following a theory',
                   'A change of mind reads top to bottom from oldest to newest. Newest first suits capture on the phone, '
                   'but not reviewing how your thinking changed.')
    y0 = 92
    s += two_panels(y0, 470)
    for i, good in enumerate((False, True)):
        x, y = PX[i] + 20, y0 + 56
        if good:
            c, cw = seg(x, y, ['By page', 'By date'], 'By date')
            s += c + t(x + cw + 14, y + 21, 'Oldest first ▾', 13, A['accent'] if False else P['good'], 700)
            order = THEORY
        else:
            c, cw = seg(x, y, ['By page', 'Newest first'], 'Newest first')
            s += c
            order = list(reversed(THEORY))
        yy = y + 50
        for d, body in order:
            card, h = notecard(x, yy, 340, None, 'Theory', body=body, meta=d)
            s += card
            yy += h + 10
        ax = x + 370
        if good:
            s += arrow(ax, y + 60, ax, yy - 20, 'good', sw=2.5)
            b, _ = tw(ax + 16, y + 120, 'Read down: what you first thought, then how it changed.', 150, 13, 19, fill=P['good'], weight=600)
            s += b
            cap, _ = caption(x, yy + 26, 'Date order with a direction choice. Phone can still default to newest first for capture.', 520, 'good')
        else:
            s += arrow(ax, yy - 20, ax, y + 60, 'bad', sw=2.5)
            b, _ = tw(ax + 16, y + 120, 'To follow the theory you read bottom to top, against the list.', 150, 13, 19, fill=P['bad'], weight=600)
            s += b
            cap, _ = caption(x, yy + 26, 'The conclusion comes first and the reasoning that led to it comes last.', 520)
        s += cap
    return svg('0003-ux-6.svg', W, 586, 'UX 6: newest first is backwards for following a theory',
               'Three notes labelled Theory, written on 12, 18 and 25 November. Left, as proposed: newest first lists the '
               'conclusion first, so the theory has to be read bottom to top. Right, suggested: "By date, oldest first" reads '
               'top to bottom in the order the thinking happened.', s)


def ux7():
    s, _ = heading(24, 40, 'UX 7: show dates all the time',
                   'In the RFC, dates appear only in date order. Content that comes and goes with the sort is disorienting, '
                   'and a date helps in page order too.')
    y0 = 92
    s += two_panels(y0, 320)
    for i, good in enumerate((False, True)):
        x, y = PX[i] + 20, y0 + 56
        for k, (mode, rows) in enumerate((('By page', [('p. 4', 'Clue', 'She hides the letter in the tea tin.', '12 Nov'),
                                                         ('p. 31', 'Theory', 'She\'s protecting her brother.', '25 Nov')]),
                                           ('Newest first', [('p. 31', 'Theory', 'She\'s protecting her brother.', '25 Nov'),
                                                              ('p. 4', 'Clue', 'She hides the letter in the tea tin.', '12 Nov')]))):
            cx = x + k * 266
            c, _ = seg(cx, y, [mode], mode, size=12, h=28)
            s += c
            yy = y + 42
            for page, lab, body, d in rows:
                meta = d if (good or mode == 'Newest first') else None
                card, h = notecard(cx, yy, 252, page, lab, body=body, meta=meta)
                s += card
                if not good and mode == 'By page':
                    s += rect(cx + 180, yy + 10, 64, 22, 'none', P['bad'], rx=5, sw=1.5, dash='4 3')
                yy += h + 10
        if good:
            cap, _ = caption(x, y + 226, 'A muted date on every note, in every order. Shortened on phone: "4 Dec".', 520, 'good')
        else:
            cap, _ = caption(x, y + 226, 'Switch from Newest first to By page and the dates disappear. "When did I think that?" has no answer.', 520)
        s += cap
    return svg('0003-ux-7.svg', W, 436, 'UX 7: show dates all the time',
               'Left, as proposed: notes show their date in newest-first order but not in page order. Right, suggested: every '
               'note shows a muted date in both orders.', s)


def ux8():
    s, _ = heading(24, 40, 'UX 8: following a theory needs filters, and the phone has none',
                   'Following a theory means narrowing to one label or one character, then reading in date order.')
    y0 = 92
    s += two_panels(y0, 520)
    # left
    x, y = PX[0] + 20, y0 + 56
    s += eyebrow(x, y, 'Main list (desktop)', P['sub'])
    c, cw = seg(x, y + 12, ['By page', 'By date'], 'By date', size=12, h=28)
    s += c + t(x + cw + 10, y + 31, 'Oldest first', 12, P['sub'], 600)
    yy = y + 52
    for d, body in THEORY[:2]:
        card, h = notecard(x, yy, 250, None, 'Theory', body=body, meta=d)
        s += card
        yy += h + 8
    s += eyebrow(x + 276, y, 'Thi Ja\'s drawer', P['sub'])
    s += rect(x + 276, y + 12, 248, 200, A['surface'], A['border'], rx=12)
    s += section(x + 290, y + 40, 220, 'Notes about Thi Ja', 3)
    yy2 = y + 64
    for page, lab, body in (('p. 4', 'Clue', 'Hides the letter in the tea tin.'), ('p. 31', 'Theory', 'Protecting her brother.'), ('p. 52', 'Theory', 'Lying about the letter?')):
        m, h = mini_note(x + 290, yy2, 220, page, lab, body)
        s += m
        yy2 += h
    s += rect(x + 270, y + 6, 260, 212, 'none', P['bad'], rx=12, sw=2, dash='5 3')
    n, h = note(x, y + 250, '1', 'The drawer always sorts by page, whatever the main list says, so a theory about Thi Ja can\'t be read in order.', 520)
    s += n
    s += eyebrow(x, y + 250 + h + 26, 'Phone', P['sub'])
    s += rect(x, y + 250 + h + 38, 250, 50, A['bg'], A['border'], rx=10)
    s += t(x + 14, y + 250 + h + 68, 'No label filter on phone', 13, A['muted'])
    n, _ = note(x + 270, y + 250 + h + 44, '2', 'The phone list can\'t narrow to one label at all.', 250)
    s += n
    # right
    x, y = PX[1] + 20, y0 + 56
    s += eyebrow(x, y, 'Narrow, then read in date order', P['sub'])
    s += rect(x, y + 12, 342, 380, A['bg'], A['border'], rx=12)
    c, cw = chips(x + 12, y + 24, [('Theory', {'selected': True, 'dotc': LABEL['Theory']}), ('Thi Ja', {'selected': True})], size=12, h=28)
    s += c
    c, cw2 = seg(x + 12, y + 62, ['By page', 'By date'], 'By date', size=12, h=28)
    s += c + t(x + 12 + cw2 + 10, y + 81, 'Oldest first', 12, A['muted'], 600)
    yy = y + 104
    for d, body in THEORY:
        card, h = notecard(x + 12, yy, 318, None, 'Theory', body=body, meta=d)
        s += card
        yy += h + 8
    n, h = note(x + 358, y + 30, '1', 'The drawer list follows the same sort choice as the main list.', 166, 'good')
    s += n
    n, h2 = note(x + 358, y + 30 + h + 16, '2', 'Label filter on phone: listed as a known gap under Non-goals, for later.', 166, 'good')
    s += n
    return svg('0003-ux-8.svg', W, 636, 'UX 8: following a theory needs filters',
               'Left, as proposed: the main list can be sorted by date, but the character drawer always sorts by page, and the '
               'phone list has no label filter. Right, suggested: filter to the Theory label and Thi Ja, sort by date oldest '
               'first, and the drawer follows the same sort; the phone label filter is recorded as a known gap.', s)


def ux9():
    s, _ = heading(24, 40, 'UX 9: replace the default "Quote" label with "Theory" for new books',
                   'Every note can now carry a quote of its own, so a label called Quote mostly repeats it. Theories have no label.')
    y0 = 92
    s += two_panels(y0, 420)
    for i, good in enumerate((False, True)):
        x, y = PX[i] + 20, y0 + 56
        s += eyebrow(x, y, 'Default labels for a new book', P['sub'])
        labs = ['Clue', 'Theory' if good else 'Quote', 'Question', 'Theme']
        s += rect(x, y + 8, 340, 42, A['bg'], A['border'], rx=10)
        c, _ = chips(x + 8, y + 14, [(l, {'dotc': LABEL[l], 'selected': l == ('Theory' if good else 'Quote')}) for l in labs], size=12, h=28)
        s += c
        if good:
            for k, (d, body) in enumerate(THEORY):
                card, h = notecard(x, y + 64 + k * 74, 340, None, 'Theory', body=body, meta=d)
                s += card
            n, _ = note(x + 360, y + 70, '1', 'Theory plus date order gives you theory tracking with nothing new to build.', 160, 'good')
            s += n
            cap, _ = caption(x, y + 300, 'Existing books keep their labels. Readers can still rename any of them.', 520, 'good')
        else:
            card, h = notecard(x, y + 64, 340, 'p. 12', 'Quote', quote='She folds the letter twice and puts it away.')
            s += card
            s += rect(x + 50, y + 74, 70, 22, 'none', P['bad'], rx=5, sw=1.5, dash='4 3')
            s += rect(x + 8, y + 98, 324, 38, 'none', P['bad'], rx=6, sw=1.5, dash='4 3')
            n, _ = note(x + 360, y + 70, '1', 'The label and the quote say the same thing twice.', 160)
            s += n
            n, _ = note(x, y + 190, '2', 'Meanwhile you track theories, and there is no label for them.', 520)
            s += n
        s += cap if good else ''
    return svg('0003-ux-9.svg', W, 536, 'UX 9: Theory instead of Quote as a default label',
               'Left, as proposed: new books get Clue, Quote, Question and Theme, and a note with a quote labelled Quote says '
               'the same thing twice. Right, suggested: new books get Clue, Theory, Question and Theme, and Theory notes sorted '
               'by date show how a theory changed.', s)


def ux10():
    s, _ = heading(24, 40, 'UX 10: tell people about the rename once',
                   'Anyone who has used the app will open a book and find Highlights gone.')
    y0 = 92
    s += two_panels(y0, 300)
    for i, good in enumerate((False, True)):
        x, y = PX[i] + 20, y0 + 56
        s += rect(x, y, 524, 176, A['bg'], A['border'], rx=12)
        tabs = [('Lexicon', '40'), ('Characters', '12'), ('Notes', '31')]
        tx = x + 20
        for name, n in tabs:
            sel = name == 'Notes'
            s += t(tx, y + 36, name, 15, A['text'] if sel else A['muted'], 600)
            w = width_of(name, 15, 600)
            s += rect(tx + w + 6, y + 23, 26, 18, A['raised'], rx=9) + t(tx + w + 19, y + 36, n, 11, A['muted'], 700, 'middle')
            if sel:
                s += rect(tx, y + 46, w + 32, 2.5, A['accent'])
            tx += w + 60
        s += line(x, y + 50, x + 524, y + 50, A['divider'], 1)
        if good:
            s += hintbar(x + 16, y + 64, 492, 'Highlights are now Notes. The page is optional, so you can write about the whole book.')
            s += rect(x + 12, y + 60, 500, 70, 'none', P['good'], rx=12, sw=2)
            s += rect(x + 16, y + 140, 492, 24, A['surface'], A['border'], rx=8) + t(x + 30, y + 157, 'Quick capture…', 12, A['muted'])
            cap, _ = caption(x, y + 196, 'A one-time bar you can dismiss. It ships with whichever release first shows the new name.', 520, 'good')
        else:
            s += rect(x + 16, y + 64, 492, 34, A['surface'], A['border'], rx=8) + t(x + 30, y + 86, 'Quick capture…', 13, A['muted'])
            s += rect(tx - 60 * 3 - 30, y + 18, 0, 0)
            cap, _ = caption(x, y + 196, 'The tab is just renamed. "Where did my highlights go?"', 520)
        s += cap
    return svg('0003-ux-10.svg', W, 416, 'UX 10: tell people about the rename once',
               'Left, as proposed: the Highlights tab is silently renamed Notes. Right, suggested: a dismissible tip bar on the '
               'Notes tab says "Highlights are now Notes. The page is optional, so you can write about the whole book."', s)


def ux11():
    s, _ = heading(24, 40, 'UX 11: keep the sort choice per book, and always visible',
                   'Your habits differ by book length, so per book is right. It only works if the current choice is never hidden.')
    y0 = 92
    s += two_panels(y0, 330, 'info', 'good', 'Risk: a remembered choice you can\'t see')
    books = [('The Glass Palace', 'By page', [('p. 212', 'Quote', 'The river took everything.'), ('p. 230', 'Clue', 'Rajkumar keeps the map.')]),
             ('The Tea Shop (Thi Ja stories)', 'By date', [(None, 'Theory', 'Lying about the letter.'), (None, 'Theory', 'Protecting her brother.')])]
    for i, good in enumerate((False, True)):
        x, y = PX[i] + 20, y0 + 56
        for k, (title, mode, rows) in enumerate(books):
            bx = x + k * 266
            s += rect(bx, y, 254, 200, A['bg'], A['border'], rx=12)
            b, _ = tw(bx + 14, y + 24, title, 226, 13, 17, fill=A['text'], weight=700)
            s += b
            if good:
                c, _ = seg(bx + 14, y + 50, ['By page', 'By date'], mode, size=11, h=26)
                s += c
            else:
                s += t(bx + 226, y + 68, '⋯', 18, A['muted'], 700, 'middle')
            yy = y + 92
            for page, lab, body in rows:
                m, h = mini_note(bx + 14, yy, 226, page, lab, body)
                s += m
                yy += h
        if good:
            cap, _ = caption(x, y + 230, 'The control above each list shows the current order, so switching books never surprises you.', 520, 'good')
        else:
            cap, _ = caption(x, y + 230, 'If the choice lives in a menu, one book silently lists by page and the next by date.', 520, 'info')
        s += cap
    return svg('0003-ux-11.svg', W, 446, 'UX 11: sort choice per book, always visible',
               'Two books: a long novel listed by page and a short story listed by date. Left, the risk: the choice is hidden '
               'in a menu, so the order changes silently between books. Right, suggested: a visible By page / By date control '
               'above each list shows the current choice.', s)


def ux12_13():
    s, _ = heading(24, 40, 'UX 12 and UX 13: landing page copy and the main field placeholder',
                   'Small wording changes, shown where they appear.')
    y0 = 92
    s += two_panels(y0, 330)
    for i, good in enumerate((False, True)):
        x, y = PX[i] + 20, y0 + 56
        s += eyebrow(x, y, 'UX 12 · Landing page feature tile', P['sub'])
        s += rect(x, y + 14, 300, 110, A['surface'], A['border'], rx=12)
        s += rect(x + 16, y + 30, 32, 32, A['warning'], rx=8)
        s += t(x + 60, y + 52, 'Notes', 15, A['text'], 700)
        txt = 'Your thoughts, with a page and a quote when you want them. Typed or dictated.' if good else \
            'Page, quote and thought, or a thought about the whole book; typed or dictated.'
        b, _ = tw(x + 16, y + 86, txt, 250, 13, 18, fill=A['muted'])
        s += b
        s += eyebrow(x, y + 160, 'UX 13 · Main field placeholder', P['sub'])
        s += textbox(x, y + 174, 300, 70, None, 'What are you thinking?' if good else 'What stuck with you?', size=14)
        n1, _ = note(x + 320, y + 50, '1', 'Reads as one plain sentence.' if good else 'Clunky: a list, an "or" and a semicolon.', 200, 'good' if good else 'bad')
        n2, _ = note(x + 320, y + 200, '2', 'Fits a passage and a thought about the whole book.' if good else 'Leans towards a passage you read.', 200, 'good' if good else 'bad')
        s += n1 + n2
    return svg('0003-ux-12-13.svg', W, 446, 'UX 12 and 13: landing copy and placeholder',
               'Left, as proposed: the landing tile reads "Page, quote and thought, or a thought about the whole book; typed or '
               'dictated." and the note field placeholder is "What stuck with you?". Right, suggested: "Your thoughts, with a '
               'page and a quote when you want them. Typed or dictated." and "What are you thinking?".', s)


def ux14():
    s, _ = heading(24, 40, 'UX 14: accessibility details for the build',
                   'What a screen reader should hear. These belong on the build checklist.')
    y0 = 92
    s += panel(24, y0, 1152, 372, 'good', 'Suggested by the review')
    x, y = 44, y0 + 56
    c, cw = seg(x, y, ['By page', 'By date'], 'By page')
    s += c
    s += arrow(x + cw + 10, y + 16, x + cw + 60, y + 16, 'good')
    b, _ = tw(x + cw + 70, y + 12, 'Radio group labelled "Sort notes": "By page, selected, 1 of 2".', 360, 13, 18, fill=P['good'], weight=600, family=FONT)
    s += b
    s += rect(x, y + 50, 600, 210, A['surface'], A['border'], rx=12)
    r, h = noterow(x + 20, y + 66, 560, None, 'Theory', body='She\'s protecting her brother.', page_caption='No page', meta='25 Nov')
    s += r
    r2, h2 = noterow(x + 20, y + 66 + h + 10, 560, '42', 'Clue', body='She hides the letter in the tea tin.', meta='12 Nov')
    s += r2
    ax = x + 630
    s += arrow(x + 600, y + 96, ax + 6, y + 96, 'good')
    b, _ = tw(ax + 14, y + 92, 'Heard: "No page. Theory. She\'s protecting her brother. 25 November."', 460, 14, 20, fill=P['ink'], weight=600)
    s += b
    s += arrow(x + 600, y + 96 + h + 10, ax + 6, y + 96 + h + 10, 'good')
    b, _ = tw(ax + 14, y + 92 + h + 10, 'Heard: "Page 42. Clue. She hides the letter in the tea tin. 12 November."', 460, 14, 20, fill=P['ink'], weight=600)
    s += b
    b, _ = tw(ax + 14, y + 92 + 2 * (h + 10) + 6, 'Not: "blank. Theory. She\'s protecting…" A missing page is read as text, never as an empty cell.', 460, 13, 19, fill=P['bad'], weight=600)
    s += b
    return svg('0003-ux-14.svg', W, 488, 'UX 14: accessibility details',
               'The sort control is a radio group labelled "Sort notes". A note with no page is read as "No page. Theory. She\'s '
               'protecting her brother. 25 November." and a note with a page as "Page 42. Clue. ...", never as an empty cell.', s)


def ux15():
    s, _ = heading(24, 40, 'UX 15: editing loses old thinking',
                   'If you rewrite a note when your theory changes, the old version is gone and date order has nothing to show.')
    y0 = 92
    s += two_panels(y0, 470, 'info', 'good', 'Risk: editing the same note')
    # left: one note overwritten
    x, y = PX[0] + 20, y0 + 56
    for k, (d, body) in enumerate(THEORY):
        cy = y + k * 118
        card, h = notecard(x, cy, 300, None, 'Theory', body=body, meta=d)
        if k < 2:
            card = f'<g opacity="0.38">{card}</g>' + line(x + 14, cy + 50, x + 286, cy + 50, P['bad'], 2)
            s += card + arrow(x + 150, cy + h + 2, x + 150, y + (k + 1) * 118 - 3, 'info')
            s += t(x + 162, cy + h + 13, 'edit', 11, P['info'], 600)
        else:
            s += card
    cap, _ = caption(x, y + 366, 'One note, rewritten twice. The list shows only the last version, so the change of mind is invisible.', 520, 'info')
    s += cap
    # right
    x, y = PX[1] + 20, y0 + 56
    for k, (d, body) in enumerate(THEORY):
        card, h = notecard(x, y + k * 118, 300, None, 'Theory', body=body, meta=d)
        s += card
    s += hintbar(x + 316, y, 210, 'Add a new note when your view changes.')
    cap, _ = caption(x, y + 366, 'Three notes. Oldest first shows the whole story of your thinking. A hint in the copy nudges towards this.', 520, 'good')
    s += cap
    return svg('0003-ux-15.svg', W, 586, 'UX 15: editing loses old thinking',
               'Left, the risk: one note rewritten twice keeps only its last version. Right, suggested: three separate notes, '
               'with a tip "Add a new note when your view changes", so date order shows how the theory changed.', s)


if __name__ == '__main__':
    for f in (ux1, ux2, ux3, ux4, ux5, ux6, ux7, ux8, ux9, ux10, ux11, ux12_13, ux14, ux15):
        print(f())
