# RFC 0003 review figures

These scripts draw the images under each review comment and open question in [RFC 0003](../../0003-notes-instead-of-highlights.md#review-comments). They write plain SVG files to `docs/rfcs/assets/`.

| File | What it draws |
|---|---|
| `lib.py` | Shared helpers: text wrapping, the light page and panels, dark app mockups in the design-system colours (note cards, chips, fields, toasts), and diagram boxes and code blocks |
| `ux.py` | `0003-ux-*.svg`, one per UX comment (UX 12 and 13 share `0003-ux-12-13.svg`) |
| `eng.py` | `0003-e*.svg`, one per engineering comment except E13, which needs no image |
| `questions.py` | `0003-oq-1.svg`, for open question 1. Its app screens follow the real desktop character drawer and notes list. |
| `pr_a.py` | `0003-pr-a-*.png`, before-and-after screenshots for PR A (the rename), with the changed words outlined |
| `db_tests.py` | `0003-db-*.svg` and `.png`, the guide in PR A's description to how the database change was tested. It needs `rsvg-convert` for the PNGs. |

## Regenerating

You only need Python 3, with no packages to install. Run from this folder:

```bash
python3 ux.py && python3 eng.py && python3 questions.py
```

To write the files somewhere else, for example to compare with the committed ones, set `OUT`:

```bash
mkdir -p /tmp/figs && OUT=/tmp/figs python3 ux.py && OUT=/tmp/figs python3 eng.py && OUT=/tmp/figs python3 questions.py
```

### The PR A screenshots

`pr_a.py` works from real screenshots rather than drawing the app, so it writes PNG files and needs `rsvg-convert` (see below). It takes the screenshots from the folder named by `SHOTS`:

```bash
SHOTS=/path/to/shots python3 pr_a.py
```

The folder holds `main-<screen>.png` and `branch-<screen>.png` for the screens `library`, `landing`, `notes-desktop`, `char-desktop`, `notes-phone` and `char-phone`. They were taken with headless Chrome at a device scale of 2, at 1280 pixels wide on desktop and 390 by 844 on a phone. Both versions of the app ran against a stand-in for Supabase holding the same sample book, *The Left Hand of Darkness*, with two notes and two characters. Next to each PNG, a `.json` file gives the screen size and a `marks` list: the position in CSS pixels of each piece of text that changes, which the figure outlines. The screenshots aren't committed, so to redraw the figures with different crops or captions you need to take them again.

## Previewing

SVG text has no automatic wrapping, so `lib.py` estimates text widths. After changing wording, render the images and look at them for text running out of boxes:

```bash
for f in ../0003-*.svg; do rsvg-convert -w 1200 "$f" -o "/tmp/$(basename "$f" .svg).png"; done
```

`rsvg-convert` comes with librsvg (`brew install librsvg`). Opening the SVGs in a browser works too.

## Conventions

- Each figure is a white page, so it reads the same in GitHub's light and dark themes. App screens inside it use the dark colours from `src/design-system/tokens.css`.
- Red panels show what the RFC proposes, green panels what the review suggests, and blue panels a risk or a neutral comparison.
- Every SVG carries a `<title>` and a `<desc>`. The RFC reuses the `<desc>` as the image's alt text, so keep it accurate when a figure changes.
