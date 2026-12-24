---
'diffthread': minor
---

The page of `diffthread view` lets you mark code as reviewed and open it in your editor.

- **"Mark as reviewed"** in the code panel puts a check mark on the card, also where another story shows the same code. From the first mark on, each story and the whole change say how much is reviewed. Marks last until the page is closed or loaded again; nothing is saved.
- **"Open in editor"** opens the file in your copy of the repository, at the line the panel shows. If your copy differs from the code under review, it still opens, and the page says that the line may be off. The button is off, with the reason, for removed code, for a file whose text is not part of the review, for a file that is not in your copy, and for a link that leads out of the repository.
- To choose the editor, set `LAUNCH_EDITOR` to its command, such as `code`. Editors that run in a terminal can't be opened from the page, nor on Windows files on a network drive or with a `%` in their path.
- The server opens only files that the review shows, by their number, and only for a request with the key and the origin of its page. It never starts an editor from a folder of the reviewed repository.
