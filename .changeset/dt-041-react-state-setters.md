---
'@diffthread/core': minor
'diffthread': minor
---

Calls to the setter of React's `useState` are no longer listed as gaps.

- In `const [open, setOpen] = useState(false)`, `setOpen` is React's own function, so a call to it gives no edge, like any other call into a package. It was an unresolved edge with the reason `local-variable`. Code whose only gaps were such calls no longer has the fact `gap`, and the counts in the text output and on the page of `diffthread view` follow.
- It counts only when the same file imports `useState` or React from `react`, and takes the setter straight out of the call into a `const`. Every other call with the reason `local-variable` is still listed: the setters of the repository's own hooks, `dispatch` of `useReducer`, and what `useCallback`, a ref or a `Map` gives back.
- The schema stays 0.17.0.
