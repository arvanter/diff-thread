# DiffThread

Deterministic, guided walkthroughs of code changes.

A large change set usually reaches its reviewer as a wall of diffs in file
order, leaving them to work out how the pieces connect. DiffThread reads
the change the way a compiler does and turns it into a guided
walkthrough: changes grouped into **stories** (one per entry point),
ordered the way calls and data actually flow through the code, with each
step showing one symbol's diff alongside where it sits in that flow.

It reads TypeScript projects in git repositories.

## Running against a real repo

You need git 2.33 or later, Node 20.19+, 22.12+ or 24+, and the dependencies of your
repository installed.

```bash
cd /path/to/your-typescript-repo
npx diffthread view               # open the branch you are on as a page in your browser
npx diffthread view my-branch     # another branch
npx diffthread view 192           # a pull request on GitHub, by its number
npx diffthread analyze my-branch  # print it as text, or as JSON with --json
```

It is compared with the main branch. `--base` names another one, such as the branch your
pull request goes into. Only commits are compared. DiffThread never changes the
repository it reads, and serves its page on your own machine only.

[Using DiffThread](docs/USAGE.md) has all options, the limits and the exit codes.

## What the page shows

- **Overview:** how much changed, warnings such as callers that were not updated, and
  the stories in reading order.
- **Map:** the changed code in boxes of files that belong together, with lines for what
  references what. Each story is there as cards in reading order too.
- **Code:** each piece before and after the change, with what it references and what
  references it. Mark it as reviewed, or open it in your editor.
- **Gaps and set-aside files:** what DiffThread couldn't follow and why, and the changed
  lines that no story shows.

## Principles

1. **Deterministic.** The walkthrough comes from static analysis only, never from an
   LLM. The same input always gives the same output.
2. **Human-first.** It is for a person who reviews a pull request, so being readable
   matters more than being complete.
3. **Honest about gaps.** A call that can't be resolved statically (dependency
   injection, callbacks, event emitters, dynamic access) is listed with the reason.
   Never guessed, never hidden.
4. **LLM as support, later.** An LLM may read a finished walkthrough one day, and never
   makes one.

## Status

An early version: options and output may still change. [The roadmap](docs/ROADMAP.md)
says what works and what comes next.

## Read more

- [The architecture](docs/ARCHITECTURE.md): what each package does, and how they work
  together.
- [The decisions](docs/DECISIONS.md): what was chosen, and why.

## Contributing

Start with [Getting set up](CONTRIBUTING.md#getting-set-up), which takes
you from a fresh clone to passing checks, then the ticket → plan →
implement → review workflow in `CONTRIBUTING.md`. No AI tooling is
required.

Does the order feel wrong on a real change? Please [open an
issue](https://github.com/arvanter/diff-thread/issues).

## License

MIT — see `LICENSE`.
