# RFC 0003 review figures

These scripts draw the images under each review comment and open question in [RFC 0003](../../0003-notes-instead-of-highlights.md#review-comments). They write plain SVG files to `docs/rfcs/assets/`.

| File | What it draws |
|---|---|
| `lib.py` | Shared helpers: text wrapping, the light page and panels, dark app mockups in the design-system colours (note cards, chips, fields, toasts), and diagram boxes and code blocks |
| `ux.py` | `0003-ux-*.svg`, one per UX comment (UX 12 and 13 share `0003-ux-12-13.svg`) |
| `eng.py` | `0003-e*.svg`, one per engineering comment except E13, which needs no image |
| `questions.py` | `0003-oq-1.svg`, for open question 1. Its app screens follow the real desktop character drawer and notes list. |

## Regenerating

You only need Python 3, with no packages to install. Run from this folder:

```bash
python3 ux.py && python3 eng.py && python3 questions.py
```

To write the files somewhere else, for example to compare with the committed ones, set `OUT`:

```bash
mkdir -p /tmp/figs && OUT=/tmp/figs python3 ux.py && OUT=/tmp/figs python3 eng.py && OUT=/tmp/figs python3 questions.py
```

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
