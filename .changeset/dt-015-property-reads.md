---
'@diffthread/core': minor
'diffthread': minor
---

Code that reads or writes a class property, accessor or enum is now linked to it.

- Such a use is a `reference` edge, found from both ends: a changed property lists its readers, and a property or enum whose signature changed marks them as affected. Destructuring, literal keys (`service['limit']`) and `#private` names count too, and a union receiver links to every class in it.
- A run-time key on an instance of a class in the repo (`service[key]`) is listed as unresolved, reason `dynamic-property-access`. Uses of plain data fields, lookups and `any` values are not listed.
- A call whose callee is in parentheses or followed by `!` is no longer also listed as a reference.
