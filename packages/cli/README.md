# diffthread

Deterministic, guided walkthroughs of code changes in TypeScript git
repositories.

DiffThread reads a change the way a compiler does and turns it into stories,
one per entry point, ordered the way calls and data flow through the code. No
LLM is involved: the same input always gives the same output. What can't be
resolved statically is listed as a gap, never guessed.

This is an early version: options and output may still change.

```bash
cd /path/to/your-typescript-repo
npx diffthread view               # open the branch you are on as a page in your browser
npx diffthread view my-branch     # another branch
npx diffthread view 192           # a pull request on GitHub, by its number
npx diffthread analyze my-branch  # print it as text, or as JSON with --json
```

It is compared with the main branch, or with what `--base` names.

It needs git 2.33 or later, Node 20.19+, 22.12+ or 24+, and the dependencies
of your repository installed. It never changes the repository it reads, and
`view` serves its page on your own machine only.

All options, limits and exit codes are in
[Using DiffThread](https://github.com/arvanter/diff-thread/blob/main/docs/USAGE.md).
Report a security problem
[in private](https://github.com/arvanter/diff-thread/blob/main/SECURITY.md).
