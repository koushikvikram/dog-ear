# Don Norman: make the invisible visible

| | |
|---|---|
| **Perspective** | Don Norman's writing on signifiers and *The Design of Everyday Things* |
| **Focus** | Discoverability, signifiers, feedback, mapping |
| **Written** | 2026-12-08 |
| **Prototype** | [Reader canvas](https://claude.ai/artifact/2RG9tiG6RHaUvdKsv1nLDJ) (Main, Phone) |

Written in the style of his published views; the words are mine. Citations point to the sources below. **(my reasoning)** marks my inference.

## Summary

- Right-click has no signifier. Make the **selection toolbar** the main way readers discover what words can do.
- Show feedback where the action happened, and keep the book-page/PDF-page mapping visible.
- Explain why scanned pages can't be selected. On phones, work alongside the system's own text-selection menu, not against it.

---

## The principle

**Signifiers over affordances:** in 2008, Norman argued that designers should focus on **signifiers** (the visible cues that show what you can do) rather than **affordances** (what an object physically lets you do) [N1]. In 2016 he added that affordances still matter, but aren't enough on their own: signifiers are what make them known [N2]. He brought signifiers into the 2013 revision of *The Design of Everyday Things* [N3].

## 1. Right-click has no signifier

- **What the prototype does:** relies on a hint banner ("Select words on the page and right-click…") that readers dismiss and forget. Nothing on the page shows that words do anything.
- **What to add:**
  - **On desktop,** words get a faint underline and a pointer cursor on hover.
  - **On every device,** selecting text brings up a small toolbar: Look up · Note · Character. The selection itself becomes the signifier.
  - **The hint shows once,** and the toolbar teaches from then on.

## 2. Show the result where the reader acted (my reasoning)

After "Add to Lexicon", leave a small dot in the margin beside that line, as well as the toast with Undo. The reader is looking at the page, not at the toast.

## 3. Keep the page mapping visible

Show "Book p. 142 · PDF p. 156", with the book page in bold. Readers can see how the two relate, and notice when it's wrong.

## 4. Explain a missing action

On a page with no text layer, show a small badge: "Picture of text: words can't be selected". Otherwise a failed selection looks like a broken app.

## 5. Press-and-hold on phones (my reasoning)

iOS and Android each show their own menu for selected text. Don't fight it: show Dog-Ear's toolbar just above or below the system menu, triggered when the selection changes.

## Changes to the prototype

| Change | Screen |
|---|---|
| Selection toolbar (Look up · Note · Character) | Main, Phone |
| Hover underline and pointer cursor | Main |
| Hint shown once, then hidden | Main, Phone |
| Margin dot after each action | Main |
| "Book p. 142 · PDF p. 156" | Main header |
| "Picture of text" badge | Main, Phone |

## Sources

- **[N1]** Donald A. Norman, ["Signifiers, Not Affordances"](https://jnd.org/signifiers-not-affordances/), *ACM Interactions*, November–December 2008 ([ACM archive](https://interactions.acm.org/archive/view/november-december-2008/the-way-i-see-itsignifiers-not-affordances1)).
- **[N2]** Donald A. Norman, [letter in *ACM Interactions*](https://interactions.acm.org/archive/view/november-december-2016/feedback23), November–December 2016.
- **[N3]** Donald A. Norman, *The Design of Everyday Things*, revised and expanded edition, 2013 ([book page](https://jnd.org/books/the-design-of-everyday-things-revised-and-expanded-edition/); the note on signifiers via [Wikipedia](https://en.wikipedia.org/wiki/The_Design_of_Everyday_Things)).
