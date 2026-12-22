---
'@diffthread/core': minor
'diffthread': minor
---

The Walkthrough now says where in Angular templates each link and gap is made, and every edge has an `edgeUses` entry. The Walkthrough schema goes to 0.14.0 (breaking for JSON consumers).

- A template binding's uses are where the member's name is written: in the template file, or in the class file for an inline `template:`. A use in a template file one class links has the new `filePath`, that file's path on the use's own side.
- A use whose place can't be confirmed, after an escape sequence in an inline template or an HTML entity earlier in the binding, has the new `exact: false` and covers the whole template: the literal with its quotes, or the whole template file. It is never a guessed position.
- A class's link to its own template or styles has one use per `templateUrl`, `styleUrl` or `styleUrls` string that names the file.
- A shared template or styles file's link back to each class that uses it has an entry with empty `uses`. Every other entry has at least one use.
- Templates are parsed with Angular's `preserveWhitespaces: true`, so places in `{{ }}` keep their positions; what a template binds is unchanged.
- Story order and the text output don't change.
- Each `LinkedResource` from `mapHunksToSymbols` gains a required `entries`: for each linking class, the offsets of the decorator strings that name the file, in its class file on the side read. A `linkedResources` built by hand for `buildChangeGraph` needs it.
