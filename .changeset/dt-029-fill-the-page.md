---
'diffthread': minor
---

`diffthread view` analyses a change and shows it. It takes `--base` (required), `--head`, `--repo-id` and `--project`, as `analyze` does.

- **Overview:** the two refs, how many pieces of code changed, in how many stories and lines; the warnings (callers not updated, circular dependency, gap) with what each means and where each piece of code is; code that is widely used; and the stories in reading order, with their size, their warnings and the stories they are tied to.
- **Gaps:** the calls, uses and types that couldn't be followed, by reason, each with its file and lines; the limits on the run; and changes that fit nowhere.
- **Set aside:** the changed files and lines that no story shows, by reason, with the code each changed test covers and both paths of a renamed file.
- While the analysis runs, the command says on stderr what it is doing. An analysis that fails gives the error and exit code of `analyze`, and Ctrl-C during it ends with 130; once the page is served, Ctrl-C ends with 0.
- Names, paths and messages of the reviewed change are shown as text. Characters that hide or reorder text are written out, such as `\u{202e}`.
- Everything on the page works by keyboard, in light and dark.
