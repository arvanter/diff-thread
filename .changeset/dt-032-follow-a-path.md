---
'diffthread': minor
---

The page of `diffthread view` lets you follow a path through the change.

- **On the map:** pick a card to light up everything it leads to and everything that leads to it, or "Path" in a story for the story and everything it leads to, also through unchanged code and into other stories. The rest is dimmed. A line of text says how much is on the path and where it may go on.
- **A link** opens the code at the exact place where one piece uses the other, picked by its line on the map or its line numbers in the code panel. Each place says how the code is used there and whether that line changed, and "Next place" goes on to the others.
- **A circular dependency** is written out on the card where it closes (`a → b → a`). Pick it to light up the whole circle in a color and line of its own, and to see the line that makes each step.
- "Clear the path", Escape, or a press on an empty part of the map lights up everything again.
- All of it works by keyboard and with a screen reader, and nothing is told by color alone.
