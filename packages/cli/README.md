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
npx diffthread analyze --base main   # print the walkthrough, or --json
npx diffthread view --base main      # open it as a page in your browser
```

It needs git 2.33 or later, Node 20.19+, 22.12+ or 24+, and the dependencies
of your repository installed. It never changes the repository it reads, and
`view` serves its page on your own machine only.

All options, limits and exit codes are in the
[main README](https://github.com/arvanter/diff-thread#running-against-a-real-repo).
Report a security problem
[in private](https://github.com/arvanter/diff-thread/blob/main/SECURITY.md).
