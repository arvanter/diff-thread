# Reviewed marks and opening the editor

- **Status:** Accepted
- **Date:** 2026-12-23 (DT-033).
- Supersedes part of [0065 Local server for `diffthread view`](0065-local-server-for-diffthread-view.md): a POST that opens the editor is answered too
- Supersedes part of [0090 `diffthread view` analyses, then serves one review package](0090-diffthread-view-analyses-then-serves-one-review-package.md): what the reviewer's own copies of the files are gets an answer too
- Partly superseded by [0098 The map, laid out by what uses what](0098-the-map-laid-out-by-what-uses-what.md): on the map a file counts its reviewed cards, in place of the marks on tags and the count in a story's box
- Partly superseded by [0104 Two views of the map, and boxes that open](0104-two-views-of-the-map-and-boxes-that-open.md): a card and an opened file on the map have a check box that marks them, in place of a sign that only shows the mark
- Partly superseded by [0122 One button marks and goes on](0122-one-button-marks-and-goes-on.md): the button that marks code is a check box "Reviewed", and a second one marks and goes on

## Context and Problem Statement

**Why:** a reviewer of a large change wants to see what is left to read
(R10 of the [DS-001 design](../designs/DS-001-web-ui-for-understanding-a-change.md)),
and to go on in their own editor from the line they are at (R12). The
editor is a program on the reviewer's machine, and the names of the files
come from code that somebody else wrote. So the page may never choose what
is started or opened.

## Considered Options

**Rejected:**

- sending the page's path of a file to the server: every check of it would
  be a chance to get out of the repository;
- links such as `vscode://file/…`: they work for some editors only, and
  need the folder of the repository in the page;
- starting the editor from the command itself: `launch-editor` writes to
  the command's output and stops everything while it lists the programs that
  run, and on Ctrl-C the terminal would stop the editor with the command;
- `NoDefaultCurrentDirectoryInExePath` against a program in the reviewed
  repository that has the name of an editor: it works only in some of the
  ways Windows looks for a program. Another current folder works in all;
- starting an editor that runs in a terminal, such as `vim`: it would share
  the terminal with the running command;
- asking about each file when its code opens: opening code would then send
  a request each time, and the button would change after the reader saw it;
- keeping the marks on disk or in the browser's storage: out of scope for
  this version (TD12 of the
  [technical design](../designs/DS-001-web-ui-for-understanding-a-change-technical.md)),
  and they would have to be told apart by change and by commit.

## Decision Outcome

**Decision:** marks live in the page's memory and nowhere else. The editor
is opened by the server, which gets a file's number in the package and a
line, never a path.

- **A mark** belongs to one changed piece of code, and shows in four places:
  on its button, on its card, on its tags in other stories, and in the
  reading order. It does so by a sign and in words; on a card the words are
  in its name for a screen reader and in the legend. A story counts the
  pieces that it shows itself, so the counts add up to the whole change. The
  counts on the map and in the overview appear with the first mark, and
  nothing on the map moves for them.
- **It says how long a mark lasts** where the mark is made: until the page is
  closed or loaded again.
- **Two more requests,** with every check of the server before them:
  `GET editor` says of all files at once whether the reviewer's copy is the
  same, differs, is missing, or leads outside. The page asks when it loads,
  and as long as a file can't be opened, each time the reviewer comes back
  to it. `POST editor/{number}/{line}` opens one. It is the only request that
  does something, so it also needs an `Origin`, which a browser always sends
  with a POST. A number or a line that the package doesn't have is a 404.
  One editor is started at a time; who asks meanwhile is told so.
- **The answers' words** are written twice, in the page and in the command,
  since the page can't import the command. A test compares them.
- **What can be opened** is a file whose new text is in the package, and that
  is a file inside the repository once links are followed. The place is looked
  up again at each press.
- **A copy that differs** still opens, and the page says that the line may be
  off. Line endings and a byte order mark are no difference.
- **The line** is the one the panel shows: of the piece, or of the place when
  a link is open. For old code it is the new line that follows it.
  Removed code has none, so its button is off. A button that is off says why
  and can still be reached with the keyboard.
- **The editor** is found and started by `launch-editor`. It has to be 2.14.2
  or later, since earlier versions had a command injection on Windows
  ([GHSA-587h-7wmj-h5pm](https://osv.dev/GHSA-587h-7wmj-h5pm)). It is pinned
  to exactly that version, because two of its files that are not its public
  interface are used: `guess.js` says which editor it would take, and
  `get-args.js` what it would give to it. Without them, the page could not
  tell an editor for a terminal, or one that gets no line.
- **Which editor:** `LAUNCH_EDITOR`, else one that `launch-editor` knows and
  that is running, else `VISUAL`, else `EDITOR`. One for a terminal is passed
  over when a later one is not, but never the one in `LAUNCH_EDITOR`.
- **It runs in a small Node process of its own.** On macOS and Linux that is
  apart from the command's terminal; on Windows its current folder is outside
  the reviewed repository. That process says back how it went: opened, opened
  without a line, no editor, an editor for a terminal, or failed. The reason
  of a failure goes to the command's error output only.
- **No program of the reviewed repository is started.** `npx` puts the
  `node_modules/.bin` of the current project before all other folders in the
  `PATH`, so that process gets a `PATH` without the folders inside the
  repository, and without relative ones.
- **A file name with a colon and a number** in it, such as `a:5.ts`, fails for
  an editor that takes the line after a colon: it would open another file.
- **Nothing the page gets holds the folder of the repository.** The server
  has it at run time; it is not in the package or in an answer.

### Consequences

**Known limits:** "asked to open" means that the editor gave no error
within two seconds, not that the file is on the screen. A file that goes
away in the moment of the press counts as opened, and so does an editor that
a signal ends. The file is looked up just before the editor starts, so
someone who can write to the repository could swap it in between. An editor
that `launch-editor` doesn't know gets file, line and column as three
arguments when it comes from `LAUNCH_EDITOR`, and only the file when it comes
from `VISUAL` or `EDITOR`; then the page says at which line to look. On
Windows, `launch-editor` refuses files on a network drive and files with a
`%` in their path. A link inside the repository can lead to a file there that
the package doesn't list, and then that file opens. The path of the file
stands in the arguments of the process that starts the editor, where other
users of the machine can read it. The key of the page is in the process list while the browser opener
runs, as before, but someone else on the same machine who reads it can now
open listed files in the reviewer's editor. A piece that was renamed or moved
is two pieces, one removed and one added, each with a mark of its own.
