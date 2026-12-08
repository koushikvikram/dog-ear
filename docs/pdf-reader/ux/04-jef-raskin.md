# Jef Raskin: modes, attention and habit

| | |
|---|---|
| **Perspective** | Jef Raskin's *The Humane Interface* (2000) |
| **Focus** | Modes, where the reader's attention is, quasimodes, one way to do each task, undo |
| **Written** | 2026-12-08 |
| **Prototype** | [Reader canvas](https://claude.ai/artifact/2RG9tiG6RHaUvdKsv1nLDJ) |

Written in the style of his published views; the words are mine. **Source caveat:** I couldn't open the book itself. These points come from Wikipedia's summaries of it [J1, J2]. **(my reasoning)** marks my inference.

## Summary

- The writing language (Ctrl+G) is Dog-Ear's riskiest mode. Show it inside the field where the reader is typing.
- Offer a hold-to-use shortcut (Alt-click to look up) that can't be left on by mistake.
- One menu, wherever it's opened from. Undo for everything; no "Are you sure?".

---

## The principle

- **Modes:** in Raskin's terms, an interface is modal when the same action does different things depending on a state the user isn't paying attention to. Modes are a frequent cause of errors [J1].
- **Quasimodes:** a state that lasts only while a key is held, like Shift. It can't be forgotten [J1].
- **His remedies:** get rid of modes or use quasimodes; give each task one way to do it; rely on universal undo instead of "Are you sure?" warnings, which people learn to ignore [J2].

## 1. List Dog-Ear's modes (my application)

| Mode | Risk |
|---|---|
| **Writing language (Ctrl+G)** | **Highest.** Typing "page" in Tamil mode brings up Tamil suggestions, but the indicator is in the top bar, far from the field. |
| Interface language | Low: it's obvious |
| Read vs Notes tab | Low: the whole screen changes |
| Phone selection | Medium: does a tap select a word or turn the page? |

## 2. Show the writing language where the reader is typing

- **A marker in every field:** a small "த" or "EN" at the end of each text field.
- **Ctrl+G** makes it pulse briefly.

## 3. A hold-to-use shortcut for frequent readers (my reasoning)

Hold Alt and click a word to look it up at once. It ends when the key is released, so it can't be left on by mistake.

## 4. One menu, wherever it's opened from

Right-click, the selection toolbar and the keyboard shortcut all open **the same menu, in the same order**. That gives one way per task [J2], and still works with every input method, as [Pickering](05-heydon-pickering.md) asks.

## 5. Undo, not confirmations

Adding a word, a note or a character gets a toast with Undo. No "Are you sure?". Dog-Ear already works this way; keep it for the reader.

## Changes to the prototype

| Change | Screen |
|---|---|
| Writing-language marker inside every text field | Everywhere |
| Alt-click to look up | Main |
| One menu for every trigger | Main, Phone |
| Undo on every reader action | Main, Phone |

## Sources

- **[J1]** Wikipedia, ["Mode (user interface)"](https://en.wikipedia.org/wiki/Mode_(user_interface)), citing Jef Raskin, *The Humane Interface* (2000).
- **[J2]** Wikipedia, ["The Humane Interface"](https://en.wikipedia.org/wiki/The_Humane_Interface).
