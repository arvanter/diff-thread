# Local server for `diffthread view`

- **Status:** Accepted
- **Date:** 2026-12-20 (DT-024).
- Partly superseded by [0090 `diffthread view` analyses, then serves one review package](0090-diffthread-view-analyses-then-serves-one-review-package.md): the names that get an answer
- Partly superseded by [0095 Reviewed marks and opening the editor](0095-reviewed-marks-and-opening-the-editor.md): a POST that opens the editor is answered too

## Context and Problem Statement

**Why:** the page will hold private code under review, and any website the
reviewer has open can send requests to a local port.

## Considered Options

**Rejected:** a cookie, because browsers send a `127.0.0.1` cookie to every
local port; the key after `#`, because the page itself would load without
it; relying on the browser's own protections, since past leaks from local
development servers came from missing Host and Origin checks
([GHSA-vg6x-rcgg-rjx6](https://osv.dev/vulnerability/GHSA-vg6x-rcgg-rjx6)).

## Decision Outcome

**Decision:** `diffthread view` serves the page from `127.0.0.1`, on a port
the system picks, at `http://127.0.0.1:{port}/{key}/`, where the key is 32
random bytes made on each start. The address and the expected `Host` are
built from the address and port the running server reports. Every request
is checked before its path or method is read, and a wrong or missing
`Host`, an `Origin` other than the page's own (`null` included), or a
wrong or missing key gets a 403 with no detail. `Host` must be exactly
`127.0.0.1:{port}`, so `localhost` is refused too; the key is compared in
constant time. Only GET and HEAD are answered (else 405), and only for a
name in the list of files read at start (else 404), so no path can reach
another file.

- **Headers on every answer:** a content security policy that starts from
  `default-src 'none'` and allows only `'self'` for scripts, styles,
  fonts, images and connections, and nothing for `base-uri`,
  `form-action` and `frame-ancestors`; `Cache-Control: no-store`;
  `X-Content-Type-Options: nosniff`; `Referrer-Policy: same-origin`. No
  `Access-Control-*` header. Not `no-referrer`: it can turn the `Origin`
  of a later same-page POST into `null`, which the server refuses.
- **The key is the first part of the address** (user decision,
  2026-12-20). The page links relatively, so every script, style and
  later data request carries it.
- **Stopping closes open connections itself.** Closing only the server
  waits for the browser's idle connections, and Ctrl-C appeared to hang.
  A second stop does nothing more.
- **Text only.** Reviewed code is never rendered as HTML. Lint bans, in
  `packages/web/src`, every name that renders raw HTML wherever it
  appears (as a JSX attribute, an object key, a quoted key or a member):
  `dangerouslySetInnerHTML`, `innerHTML`, `outerHTML`,
  `insertAdjacentHTML`, `insertHTML`, `setHTMLUnsafe`, `parseHTMLUnsafe`,
  `createContextualFragment`, `srcdoc`, `srcDoc` and `DOMParser`; and
  `document.write` and `writeln`. It is a `no-restricted-syntax` rule,
  like the determinism rules, so no plugin is needed.

### Consequences

**Known limits:** the address, key included, stays in the browser's
history and shows in the process list while the browser opener runs; the
key is useless once the run ends. Over SSH the same port number must be
forwarded, since `Host` is checked; for the same reason the port
forwarding of VS Code Remote, Dev Containers and Codespaces, which opens
`localhost` or another address, is refused. Lint can't see a raw-HTML
name reached through a computed name (`el[name]`) or another name for
`document` (`const d = document`); the content security policy still
blocks inline scripts. Node answers an HTTP/1.1 request without `Host`
with its own 400 before the check runs; an HTTP/1.0 one reaches the check.
