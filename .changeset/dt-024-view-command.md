---
'diffthread': minor
---

New command: `diffthread view` serves DiffThread's page from your own machine and opens it in your browser, until Ctrl-C. For now the page shows only the DiffThread name; the review views come in later releases.

- It listens on `127.0.0.1` only, on a free port, and answers only its own page: the address holds a key made new for each run, and a request with any other `Host`, `Origin` or key is refused.
- `--no-open` only prints the address. If no browser can be opened, it prints a note and keeps serving.
- The page ships inside the package, with the licenses of the packages it bundles in `dist/page/THIRD-PARTY-NOTICES.md`, so nothing is downloaded at run time.
- The package now holds only the compiled CLI, the page and LICENSE, without its source, tests and build info.
