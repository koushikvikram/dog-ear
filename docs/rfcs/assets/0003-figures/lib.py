"""Tiny SVG toolkit for the RFC 0003 review figures.

Every figure is a light page (readable in GitHub's light and dark themes) holding
dark app mockups drawn with the Dog-Ear design-system colours."""
import html, os

FONT = "'Helvetica Neue', Helvetica, Arial, sans-serif"
SERIF = "Georgia, 'Times New Roman', serif"
MONO = "Menlo, Consolas, 'Courier New', monospace"

# App (dark) colours, from src/design-system/tokens.css
A = dict(bg='#111113', surface='#18181b', raised='#222227', active='#26262b', border='#2a2a2f',
         bstrong='#3a3a41', text='#ececee', muted='#a1a1aa', secondary='#c4c4cc', quote='#e4e4e8',
         accent='#7dd3a8', onaccent='#0b1f16', danger='#ff8f86', warning='#ffd166', blue='#8fb0ff',
         hintbg='#14221c', hintborder='#2a3a33', hinttext='#cfebdd', inverse='#ececee', oninverse='#111113',
         divider='#26262b')
LABEL = dict(Clue='#ffe27a', Quote='#9cc2ff', Question='#ffb3c1', Theme='#a5e3b8', Theory='#d9b8ff', Unlabelled='#a1a1aa')

# Page (light) colours
P = dict(ink='#101828', sub='#475467', faint='#98A2B3', line='#D0D5DD', paper='#FFFFFF', panel='#F5F6F8',
         bad='#B42318', badbg='#FEF3F2', badline='#FDA29B', good='#067647', goodbg='#ECFDF3', goodline='#6CE9A6',
         info='#175CD3', infobg='#EFF8FF', infoline='#84CAFF', warn='#B54708', warnbg='#FFFAEB', warnline='#FEC84B')

# Figures are written next to the RFC's other images (docs/rfcs/assets/) unless OUT says otherwise.
OUT = os.environ.get('OUT', os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


def esc(s):
    return html.escape(str(s), quote=True)


def width_of(s, size, weight=400, family=FONT):
    if family == MONO:
        return len(s) * size * 0.6
    k = 0.56 if weight >= 600 else 0.52
    if family == SERIF:
        k = 0.5
    upper = sum(1 for ch in s if ch.isupper() and ch not in 'IJ')
    wide = sum(1 for ch in s if ch in 'MWmw@%') + upper * 0.45
    narrow = sum(1 for ch in s if ch in "iljtf.,:;'|!I ()[]")
    return size * (k * len(s) + 0.3 * wide - 0.24 * narrow)


def wrap(s, maxw, size, weight=400, family=FONT):
    out = []
    for para in str(s).split('\n'):
        words, line = para.split(' '), ''
        for w in words:
            cand = (line + ' ' + w).strip()
            if line and width_of(cand, size, weight, family) > maxw:
                out.append(line)
                line = w
            else:
                line = cand
        out.append(line)
    return out


def t(x, y, s, size=14, fill=None, weight=400, anchor='start', family=FONT, italic=False, extra=''):
    fill = fill or P['ink']
    st = ' font-style="italic"' if italic else ''
    fam = '' if family == FONT else f' font-family="{family}"'
    return (f'<text x="{x:.1f}" y="{y:.1f}" font-size="{size}" fill="{fill}" font-weight="{weight}" '
            f'text-anchor="{anchor}"{fam}{st}{extra}>{esc(s)}</text>')


def tw(x, y, s, maxw, size=14, lh=None, **kw):
    """Wrapped text; y is the first baseline. Returns (svg, total height)."""
    lh = lh or round(size * 1.4)
    lines = wrap(s, maxw, size, kw.get('weight', 400), kw.get('family', FONT))
    return ''.join(t(x, y + i * lh, ln, size, **kw) for i, ln in enumerate(lines)), lh * len(lines)


def rect(x, y, w, h, fill='none', stroke=None, rx=0, sw=1, dash=None, extra=''):
    s = f' stroke="{stroke}" stroke-width="{sw}"' if stroke else ''
    d = f' stroke-dasharray="{dash}"' if dash else ''
    return f'<rect x="{x:.1f}" y="{y:.1f}" width="{w:.1f}" height="{h:.1f}" rx="{rx}" fill="{fill}"{s}{d}{extra}/>'


def line(x1, y1, x2, y2, stroke=None, sw=1.5, dash=None):
    d = f' stroke-dasharray="{dash}"' if dash else ''
    return f'<line x1="{x1:.1f}" y1="{y1:.1f}" x2="{x2:.1f}" y2="{y2:.1f}" stroke="{stroke or P["sub"]}" stroke-width="{sw}"{d}/>'


MARKERS = {'ink': P['ink'], 'sub': P['sub'], 'bad': P['bad'], 'good': P['good'], 'info': P['info'], 'accent': A['accent'], 'muted': A['muted']}


def arrow(x1, y1, x2, y2, color='sub', sw=1.8, dash=None, curve=None):
    stroke = MARKERS[color]
    d = f' stroke-dasharray="{dash}"' if dash else ''
    if curve:
        cx, cy = curve
        path = f'M{x1:.1f} {y1:.1f} Q{cx:.1f} {cy:.1f} {x2:.1f} {y2:.1f}'
    else:
        path = f'M{x1:.1f} {y1:.1f} L{x2:.1f} {y2:.1f}'
    return f'<path d="{path}" fill="none" stroke="{stroke}" stroke-width="{sw}"{d} marker-end="url(#m-{color})"/>'


def defs():
    ms = ''.join(
        f'<marker id="m-{k}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse">'
        f'<path d="M0 0 L10 5 L0 10 z" fill="{v}"/></marker>' for k, v in MARKERS.items())
    return f'<defs>{ms}</defs>'


def svg(name, w, h, title, desc, body):
    doc = (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" role="img" '
           f'aria-labelledby="t d" font-family="{FONT}">\n'
           f'<title id="t">{esc(title)}</title>\n<desc id="d">{esc(desc)}</desc>\n{defs()}\n'
           f'{rect(0.5, 0.5, w - 1, h - 1, P["paper"], P["line"], rx=14)}\n{body}\n</svg>\n')
    with open(os.path.join(OUT, name), 'w') as f:
        f.write(doc)
    return name


# ---------- page furniture ----------

def heading(x, y, title, sub=None, maxw=1100):
    s = t(x, y, title, 20, P['ink'], 700)
    h = 0
    if sub:
        s2, h = tw(x, y + 26, sub, maxw, 14, 20, fill=P['sub'])
        s += s2
    return s, 26 + h


KIND = {
    'bad': ('As proposed in the RFC', P['bad'], P['badbg'], P['badline']),
    'good': ('Suggested by the review', P['good'], P['goodbg'], P['goodline']),
    'today': ('Today', P['sub'], P['panel'], P['line']),
    'info': ('', P['info'], P['infobg'], P['infoline']),
}


def pill(x, y, label, kind):
    _, fg, bg, ln = KIND[kind]
    w = width_of(label, 12, 700) + 22
    return rect(x, y, w, 24, bg, ln, rx=12) + t(x + 11, y + 16, label, 12, fg, 700), w


def panel(x, y, w, h, kind, label=None):
    _, fg, bg, ln = KIND[kind]
    lab = label or KIND[kind][0]
    p, _ = pill(x + 16, y + 14, lab, kind)
    return rect(x, y, w, h, P['panel'], P['line'], rx=12) + rect(x, y, 5, h, fg, rx=2) + p


def dot(x, y, n, kind='bad'):
    fg = KIND[kind][1]
    return f'<circle cx="{x}" cy="{y}" r="11" fill="{fg}"/>' + t(x, y + 4.5, n, 12, '#fff', 700, 'middle')


def note(x, y, n, text, maxw, kind='bad', size=13):
    """Numbered annotation: a circle and wrapped text beside it. Returns (svg, height)."""
    s, h = tw(x + 20, y + 4, text, maxw - 20, size, round(size * 1.45), fill=P['ink'])
    return dot(x + 6, y, n, kind) + s, max(h, 22)


def caption(x, y, text, maxw, kind='bad', size=13):
    fg = KIND[kind][1]
    s, h = tw(x, y, text, maxw, size, round(size * 1.45), fill=fg, weight=600)
    return s, h


# ---------- app mockups (dark) ----------

def screen(x, y, w, h, title=None, rx=14):
    s = rect(x, y, w, h, A['bg'], A['border'], rx=rx)
    if title:
        s += t(x + 16, y + 26, title, 13, A['muted'], 700)
    return s


def eyebrow(x, y, s, fill=None):
    return t(x, y, s.upper(), 11, fill or A['muted'], 700, extra=' letter-spacing="0.08em"')


def chip(x, y, label, selected=False, dotc=None, size=13, h=30, dashed=False, check=False):
    pad = 12
    tx = x + pad + (14 if dotc else 0)
    w = width_of(label, size, 500) + pad * 2 + (14 if dotc else 0) + (22 if check else 0)
    fill = A['inverse'] if selected else 'none'
    fg = A['oninverse'] if selected else A['text']
    s = rect(x, y, w, h, fill, None if selected else A['bstrong'], rx=h / 2, dash='4 3' if dashed else None)
    if dotc:
        s += f'<circle cx="{x + pad + 4}" cy="{y + h / 2}" r="4" fill="{dotc}"/>'
    s += t(tx, y + h / 2 + size * 0.36, label, size, fg, 500)
    if check:
        cx = x + w - pad - 6
        s += f'<path d="M{cx - 4} {y + h / 2} l3 3 l6 -7" fill="none" stroke="{fg}" stroke-width="2" stroke-linecap="round"/>'
    return s, w


def chips(x, y, labels, gap=8, **kw):
    s, cx = '', x
    for lab in labels:
        if isinstance(lab, tuple):
            lab, extra = lab
        else:
            extra = {}
        c, w = chip(cx, y, lab, **{**kw, **extra})
        s += c
        cx += w + gap
    return s, cx - x - gap


def field_label(x, y, s, fill=None, size=12):
    return t(x, y, s, size, fill or A['muted'], 500)


def textbox(x, y, w, h, value=None, placeholder=None, size=15, bold=False, clip_id=None, ground=None, stroke=None,
            family=FONT, italic=False, focus=False):
    s = rect(x, y, w, h, ground or A['bg'], stroke or (A['accent'] if focus else A['bstrong']), rx=8, sw=1.5 if focus else 1)
    txt = value if value else placeholder
    fill = A['text'] if value else '#71717a'
    if txt:
        weight = 700 if bold else 400
        if clip_id:
            s += f'<clipPath id="{clip_id}"><rect x="{x + 1}" y="{y + 1}" width="{w - 2}" height="{h - 2}" rx="8"/></clipPath>'
            s += f'<g clip-path="url(#{clip_id})">' + t(x + 9, y + h / 2 + size * 0.36, txt, size, fill, weight, family=family, italic=italic) + '</g>'
        elif h > 50:
            body, _ = tw(x + 12, y + 22, txt, w - 24, size, round(size * 1.45), fill=fill, weight=weight, family=family, italic=italic)
            s += body
        else:
            s += t(x + 10, y + h / 2 + size * 0.36, txt, size, fill, weight, family=family, italic=italic)
    return s


def button(x, y, w, label, primary=True, h=40, size=14):
    fill = A['accent'] if primary else 'none'
    fg = A['onaccent'] if primary else A['text']
    return rect(x, y, w, h, fill, None if primary else A['bstrong'], rx=10) + t(x + w / 2, y + h / 2 + 5, label, size, fg, 600, 'middle')


def labelline(x, y, name, size=12):
    c = LABEL.get(name, A['muted'])
    return f'<circle cx="{x + 4}" cy="{y - 4}" r="4" fill="{c}"/>' + t(x + 13, y, name, size, A['muted'])


def notecard(x, y, w, page, label, body=None, quote=None, meta=None, mentions=None, warn=False):
    """Phone note card. page=None -> nothing in the page slot; page is a string to print as-is."""
    inner = w - 32
    parts, cy = [], y + 26
    head = ''
    hx = x + 16
    if page:
        head += t(hx, cy, page, 13, A['text'], 700)
        hx += width_of(page, 13, 700) + 12
    head += labelline(hx, cy, label)
    if meta:
        head += t(x + w - 16, cy, meta, 12, A['muted'], 400, 'end')
    parts.append(head)
    cy += 10
    if quote:
        q, h = tw(x + 16, cy + 18, '“' + quote + '”', inner, 15, 22, fill=A['quote'], family=SERIF, italic=True)
        parts.append(q)
        cy += h + 4
    if body:
        b, h = tw(x + 16, cy + 18, body, inner, 14, 20, fill=A['secondary'])
        parts.append(b)
        cy += h + 2
    if mentions:
        parts.append(t(x + 16, cy + 18, mentions, 12, A['blue']))
        cy += 20
    h = cy - y + 14
    return rect(x, y, w, h, A['surface'], P['bad'] if warn else A['border'], rx=12, sw=2 if warn else 1) + ''.join(parts), h


def noterow(x, y, w, page, label, body=None, quote=None, meta=None, page_caption='Page', big=True, warn_slot=False,
            slot_w=76):
    """Desktop note row: page column (caption + numeral), then label, quote, body."""
    s = ''
    s += t(x, y + 16, page_caption, 12, A['muted'])
    if page is not None:
        if big:
            s += t(x, y + 46, page, 26, A['text'], 700)
        else:
            s += t(x, y + 40, page, 14, A['text'], 600)
    if warn_slot:
        s += rect(x - 4, y + 2, slot_w + 8, 54, 'none', P['bad'], rx=6, sw=2, dash='5 3')
    cx, cw = x + slot_w + 20, w - slot_w - 20
    cy = y + 16
    s += labelline(cx, cy, label)
    if meta:
        s += t(x + w, cy, meta, 12, A['muted'], 400, 'end')
    cy += 6
    if quote:
        q, h = tw(cx, cy + 20, '“' + quote + '”', cw, 16, 24, fill=A['quote'], family=SERIF, italic=True)
        s += q
        cy += h
    if body:
        b, h = tw(cx, cy + 20, body, cw, 14, 20, fill=A['secondary'])
        s += b
        cy += h
    h = max(cy - y + 16, 64)
    s += line(x, y + h, x + w, y + h, A['divider'], 1)
    return s, h


def toast(x, y, w, msg, action=None):
    s = rect(x, y, w, 40, A['inverse'], rx=10) + t(x + 14, y + 25, msg, 14, A['oninverse'], 500)
    if action:
        s += t(x + w - 14, y + 25, action, 14, '#0b5b3a', 700, 'end')
    return s


def section(x, y, w, title, count=None, action=None):
    s = eyebrow(x, y, title)
    if count is not None:
        cw = width_of(title.upper(), 11, 700) + len(title) * 0.88
        s += rect(x + cw + 8, y - 12, 22, 16, A['raised'], rx=8) + t(x + cw + 19, y, str(count), 11, A['muted'], 700, 'middle')
    if action:
        s += t(x + w, y, action, 13, A['accent'], 600, 'end')
    return s


def seg(x, y, options, selected, size=13, h=32):
    """Segmented control. Returns (svg, width)."""
    pad, s, cx = 14, '', x + 3
    ws = [width_of(o, size, 600) + pad * 2 for o in options]
    total = sum(ws) + 6
    s += rect(x, y, total, h, A['bg'], A['bstrong'], rx=h / 2)
    for o, w in zip(options, ws):
        if o == selected:
            s += rect(cx, y + 3, w, h - 6, A['active'], rx=(h - 6) / 2)
        s += t(cx + w / 2, y + h / 2 + size * 0.36, o, size, A['text'] if o == selected else A['muted'], 600, 'middle')
        cx += w
    return s, total


def hintbar(x, y, w, msg):
    body, h = tw(x + 14, y + 27, msg, w - 50, 13, 18, fill=A['hinttext'])
    return rect(x, y, w, h + 26, A['hintbg'], A['hintborder'], rx=10) + body + t(x + w - 18, y + 27, '×', 18, A['hinttext'], 400, 'middle')


# ---------- diagrams (light) ----------

def box(x, y, w, h, title, lines=(), kind=None, title_size=15, mono=False, fill=None, stroke=None, size=13):
    if kind:
        _, fg, bg, ln = KIND[kind]
    else:
        fg, bg, ln = P['ink'], P['paper'], P['line']
    s = rect(x, y, w, h, fill or bg, stroke or ln, rx=10, sw=1.5)
    s += t(x + 14, y + 24, title, title_size, fg if kind else P['ink'], 700)
    cy = y + 24 + 22
    for ln_ in lines:
        fam = MONO if mono else FONT
        body, hh = tw(x + 14, cy, ln_, w - 28, size - (1 if mono else 0), round(size * 1.45), fill=P['ink'], family=fam)
        s += body
        cy += hh + 2
    return s


def code(x, y, w, lines, hl=None, bad=None, title=None, size=12.5):
    """A code block on a light page. hl/bad: sets of line indexes to tint green/red."""
    hl, bad = hl or set(), bad or set()
    lh = round(size * 1.6)
    top = 34 if title else 12
    h = top + lh * len(lines) + 10
    s = rect(x, y, w, h, '#F9FAFB', P['line'], rx=10)
    if title:
        s += t(x + 14, y + 22, title, 12, P['sub'], 700)
    for i, ln in enumerate(lines):
        yy = y + top + lh * i
        if i in hl:
            s += rect(x + 1, yy, w - 2, lh, P['goodbg'])
        if i in bad:
            s += rect(x + 1, yy, w - 2, lh, P['badbg'])
        s += t(x + 14, yy + lh * 0.72, ln, size, P['ink'], 400, family=MONO, extra=' xml:space="preserve"')
    return s, h
