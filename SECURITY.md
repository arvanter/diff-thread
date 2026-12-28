# Security

Please report a security problem in private, not in a public issue: open the
[Security tab](https://github.com/arvanter/diff-thread/security) of this repo
and choose "Report a vulnerability". Say which version you use, what happens
and how to repeat it.

Fixes go into the newest version only.

What matters most here: DiffThread reads code that you may not trust yet. It
must never run that code, change the repository it reads, or let a website or
another program reach the page that `diffthread view` serves.
