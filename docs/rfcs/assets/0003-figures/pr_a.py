"""Before-and-after figures for PR A of RFC 0003 (the rename from highlights to notes).

Unlike the other scripts here, these figures are built from real screenshots of the app, so they are
written as PNG files (rendered with rsvg-convert), not SVG. Each screenshot comes with a .json file that
lists where the words that change sit on the screen, in CSS pixels, and the figure outlines them.

SHOTS must name the folder holding the screenshots: main-<screen>.png/.json and branch-<screen>.png/.json,
for the screens library, landing, notes-desktop, char-desktop, notes-phone and char-phone, taken at a
device scale of 2. See README.md for how they were taken."""
import base64, json, os, subprocess, tempfile

from lib import OUT, P, esc, heading, panel, rect, t

SHOTS = os.environ.get('SHOTS')
if not SHOTS:
    raise SystemExit('Set SHOTS to the folder with the main-*.png and branch-*.png screenshots (see README.md).')

SIDES = (('main', 'today', 'On main now', P['warn']), ('branch', 'good', 'With this PR', P['good']))
PAD, GAP, HEAD = 24, 20, 52   # page padding, gap between panels, room for a panel's pill


def load(side, name):
    with open(os.path.join(SHOTS, f'{side}-{name}.json')) as f:
        meta = json.load(f)
    with open(os.path.join(SHOTS, f'{side}-{name}.png'), 'rb') as f:
        meta['href'] = 'data:image/png;base64,' + base64.b64encode(f.read()).decode()
    return meta


def marks_in(meta, crop):
    """One box per changed piece of text, joining the lines of a wrapped paragraph, kept to those inside the crop."""
    groups = {}
    for m in meta['marks']:
        g = groups.setdefault(m['text'], [])
        if g and m['y'] - (g[-1]['y'] + g[-1]['h']) > 6:   # same words further down: a separate box
            groups[m['text'] + f"@{m['y']}"] = [m]
        else:
            g.append(m)
    cx, cy, cw, ch = crop
    boxes = []
    for g in groups.values():
        x0, y0 = min(m['x'] for m in g), min(m['y'] for m in g)
        x1, y1 = max(m['x'] + m['w'] for m in g), max(m['y'] + m['h'] for m in g)
        if x0 >= cx and y0 >= cy and x1 <= cx + cw and y1 <= cy + ch:
            boxes.append((x0, y0, x1 - x0, y1 - y0))
    return boxes


def shot(x, y, side, name, crop, scale, color, caption=None):
    """A cropped screenshot at (x, y), drawn `scale` page pixels per CSS pixel, with the changed words outlined."""
    meta = load(side, name)
    cx, cy, cw, ch = crop
    w, h = cw * scale, ch * scale
    sw = 2.5 / scale
    outl = ''.join(rect(bx - 4, by - 3, bw + 8, bh + 6, 'none', color, rx=5, sw=sw) for bx, by, bw, bh in marks_in(meta, crop))
    s = (f'<svg x="{x}" y="{y}" width="{w:.1f}" height="{h:.1f}" viewBox="{cx} {cy} {cw} {ch}" overflow="hidden">'
         f'<image x="0" y="0" width="{meta["w"]}" height="{meta["h"]}" href="{meta["href"]}" preserveAspectRatio="none"/>'
         f'{outl}</svg>' + rect(x, y, w, h, 'none', P['line'], rx=6))
    if caption:
        s += t(x, y + h + 22, caption, 13, P['sub'], 600)
    return s, w, h + (32 if caption else 0)


def render(name, w, h, title, desc, body):
    doc = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w:.0f}" height="{h:.0f}" viewBox="0 0 {w:.0f} {h:.0f}" role="img" '
           f'aria-labelledby="t d" font-family="\'Helvetica Neue\', Helvetica, Arial, sans-serif">'
           f'<title id="t">{esc(title)}</title><desc id="d">{esc(desc)}</desc>'
           f'{rect(0.5, 0.5, w - 1, h - 1, P["paper"], P["line"], rx=14)}{body}</svg>')
    with tempfile.NamedTemporaryFile('w', suffix='.svg', delete=False) as f:
        f.write(doc)
    out = os.path.join(OUT, name)
    subprocess.run(['rsvg-convert', '-z', '2', f.name, '-o', out], check=True)
    os.unlink(f.name)
    print(out)


def figure(name, title, sub, desc, items, panels='across', inside='down'):
    """items: list of (screen, crops, scale, caption); crops maps main and branch to (x, y, w, h) in CSS pixels.
    There is one panel per version, laid out `panels` ('across' or 'down'), and the screenshots inside each
    panel are laid out `inside`."""
    built = []
    for side, kind, label, color in SIDES:
        parts, ix, iy, w, h = '', 18, HEAD, 0, 0
        for screen_, crops, scale, cap in items:
            s, sw_, sh_ = shot(ix, iy, side, screen_, crops[side], scale, color, cap)
            parts += s
            if inside == 'across':
                ix += sw_ + GAP; w = ix - GAP - 18; h = max(h, sh_)
            else:
                iy += sh_ + GAP; h = iy - GAP - HEAD; w = max(w, sw_)
        built.append((kind, label, parts, w + 36, h + HEAD + 18))
    pw = max(b[3] for b in built)
    W = (2 * pw + GAP if panels == 'across' else pw) + 2 * PAD
    head, hh = heading(PAD, PAD + 20, title, sub, maxw=W - 2 * PAD)   # the heading wraps to the figure's width
    top = PAD + hh + 22
    body, x, y = head, PAD, top
    for kind, label, parts, _, h in built:
        if panels == 'across':
            h = max(b[4] for b in built)
        body += panel(x, y, pw, h, kind, label) + f'<g transform="translate({x} {y})">{parts}</g>'
        if panels == 'across':
            x += pw + GAP
        else:
            y += h + GAP
    H = (top + max(b[4] for b in built) if panels == 'across' else y - GAP) + PAD
    return render(name, W, H, title, desc, body)


# ---------- the figures ----------

figure('0003-pr-a-book-desktop.png',
       'The book page on desktop',
       'The tab, the count under the title, the save button and the list heading say notes. Readers who already '
       'have notes see the tip once on each device, until they close it.',
       'Two screenshots of the desktop book page. On main the tab is Highlights, the subtitle says 2 highlights from '
       'your copy, the button says Save highlight and the list is headed Your highlights. With this PR they say Notes, '
       '2 notes from your copy, Save note and Your notes, and a tip under the tabs says Highlights are now Notes: the '
       'same entries, with a new name.',
       [('notes-desktop', {'main': (120, 84, 1040, 634), 'branch': (120, 84, 1040, 698)}, 1.0, None)],
       panels='down')

figure('0003-pr-a-character-desktop.png',
       'The character drawer on desktop',
       'A character\'s own short cards become Quick facts, and the notes that mention the character are headed '
       'Notes about Genly, so the drawer no longer shows two things called notes and highlights.',
       'Two screenshots of the character drawer for Genly Ai. On main its sections are Notes (2) with + Add note, and '
       'Highlights (1), which says Choose one to open it on the Highlights tab. With this PR they are Quick facts (2) '
       'with + Add fact, and Notes about Genly (1), which says Choose one to open it on the Notes tab.',
       [('char-desktop', {'main': (840, 0, 440, 760), 'branch': (840, 0, 440, 760)}, 1.0, None)])

figure('0003-pr-a-phone.png',
       'The Notes tab and character sheet on a phone',
       'The bottom tab and the save button say notes, the tip appears above quick capture, and the character sheet '
       'follows the desktop drawer.',
       'Four phone screenshots. On main the bottom tab is Highlights, the button says Save highlight, and the '
       'character sheet for Genly has Notes (2), + Add note and Highlights (1). With this PR the tab is Notes, the '
       'button says Save note, the rename tip sits above quick capture, and the sheet has Quick facts (2), + Add fact '
       'and Notes about Genly (1). The hint on the Characters tab now mentions facts.',
       [('notes-phone', {'main': (0, 0, 390, 844), 'branch': (0, 0, 390, 844)}, 0.72, 'Notes tab'),
        ('char-phone', {'main': (0, 0, 390, 844), 'branch': (0, 0, 390, 844)}, 0.72, 'Character sheet')],
       inside='across')

figure('0003-pr-a-library-landing.png',
       'Your books and the welcome page',
       'Book cards count notes, and the welcome page offers notes instead of highlights.',
       'Four screenshots. On main the Your books intro ends with ties and highlights, and the first book card says '
       'Last highlight 8 days ago and 2 highlights. With this PR it ends with ties and notes, and the card says Last '
       'note 8 days ago and 2 notes. On the welcome page the intro changes from capture highlights by page number or '
       'voice to keep notes by page number or by voice, and the third tile from Highlights to Notes.',
       [('library', {'main': (120, 162, 640, 408), 'branch': (120, 162, 640, 408)}, 0.8, 'Your books'),
        ('landing', {'main': (100, 70, 600, 470), 'branch': (100, 70, 600, 470)}, 0.8, 'Welcome page, signed out')])
