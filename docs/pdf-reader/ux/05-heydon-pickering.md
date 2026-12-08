# Heydon Pickering: accessible to everyone

| | |
|---|---|
| **Perspective** | Heydon Pickering's *Inclusive Components* |
| **Focus** | Keyboard and screen readers, menu semantics, not assuming the input method, a reflowing Text view |
| **Written** | 2026-12-08 |
| **Prototype** | [Reader canvas](https://claude.ai/artifact/2RG9tiG6RHaUvdKsv1nLDJ) |

Written in the style of his published views; the words are mine. Citations point to [P1]. **(my reasoning)** marks my inference.

## Summary

- Every reader action works from the keyboard: Shift+arrows to select, Shift+F10 or the context-menu key to open the menu, and a proper menu-button pattern.
- Detect what kind of pointer the device has, not how wide the screen is.
- A reflowing **Text view** for screen readers and large text, with `lang="ta"` on Tamil, and a "Dim page" option.

---

## The principle

From *Inclusive Components*, on menus and menu buttons [P1]:
- **ARIA menu roles** are for actions inside an application, not for site navigation.
- **The menu-button pattern:** a real `<button>` that opens with Enter, Space or Down. Up and Down move between items. Escape closes the menu and returns focus to the button.
- **Don't assume how people interact:** you can't infer touch from screen size.

## 1. A keyboard path to every reader action

- **Selecting:** Shift+arrows in the text layer, or the browser's caret browsing.
- **Opening the menu:** the context-menu key or **Shift+F10**, the usual keyboard shortcut for a context menu.
- **The menu itself:** a proper menu button with menu roles, arrow keys, and Escape returning focus [P1].

## 2. Detect the pointer, not the screen width

Use `(any-pointer: fine)` and `(any-pointer: coarse)` media queries. A tablet with a keyboard gets the desktop gestures [P1].

## 3. A Text view for screen readers and large text (my reasoning)

- **The problem:** PDF pages don't reflow, so zooming in on a phone means scrolling sideways.
- **The fix:** a **Text view** that shows the current page's extracted words as ordinary, reflowing text. They're already extracted in [Carmack](../engineering/02-john-carmack.md)'s plan.
  - Screen readers can read it.
  - It follows the reader's text size.
  - Tamil gets `lang="ta"`.
- **The same selection actions work there.**

## 4. Language tags on the text layer (my reasoning)

Tag Tamil passages in the text layer with `lang="ta"`, so screen readers pronounce them as Tamil and the right fonts are used.

## 5. Dim the page in dark mode (my reasoning)

A "Dim page" option lowers the brightness of white PDF pages without inverting images.

## Changes to the prototype

| Change | Screen |
|---|---|
| Shift+F10 / context-menu key opens the action menu | Main |
| Menu-button pattern with menu roles | Main, Phone |
| Pointer-based gestures | Main, Phone |
| Text view toggle | Main, Phone |
| `lang="ta"` on the text layer | Main, Phone |
| Dim page | Main, Phone |

## Sources

- **[P1]** Heydon Pickering, ["Menus & Menu Buttons"](https://inclusive-components.design/menus-menu-buttons/), *Inclusive Components*, 10 May 2017.
