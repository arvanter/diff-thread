---
'@diffthread/core': patch
'diffthread': patch
---

A changed blank line is no longer shown on its own: it goes with the code it touches.

- A blank line between or around added or removed code joins that code, above first. A class whose only changes were such blank lines, between methods it gained or lost, no longer gets a step or a `formatting-only` entry, and stray blank top-level lines no longer make `outside-declarations` entries.
- A blank piece with no changed code beside it also shows its nearest unchanged line of code; when none can be reached, it joins the changed code next to it.
- A step's location in the text output is its first changed line with code.
