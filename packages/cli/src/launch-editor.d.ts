declare module 'launch-editor/guess.js' {
  /** The editor that `launchEditor` starts, and its arguments, or `[null]`. */
  export default function guessEditor(): [string | null, ...string[]];
}

declare module 'launch-editor/get-args.js' {
  /** What `launchEditor` gives an editor for a place in a file. */
  export default function argumentsFor(
    ...of: [editor: string, file: string, line: string, column: string]
  ): string[];
}
