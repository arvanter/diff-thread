import type { SymbolId } from './symbol.js';
import type { Step } from './step.js';

/**
 * One guided walkthrough: an entry point and the ordered steps reachable
 * from it by following call edges depth-first (see
 * `docs/ARCHITECTURE.md#ordering`).
 *
 * A symbol reachable from more than one entry point appears as a full
 * `Step` in exactly one Story (conventionally its first-discovered story,
 * in entry-point order) and as a `SharedStepRef` in every other Story that
 * reaches it, so reviewers are never shown the same diff twice.
 */
export interface Story {
  entryPoint: SymbolId;
  /** Ordered list of steps and references to steps rendered in full elsewhere. */
  steps: StoryStep[];
}

export type StoryStep =
  | { type: 'full'; step: Step }
  | {
      type: 'shared-ref';
      symbol: SymbolId;
      /** Index into the Walkthrough's `stories` array where this step is rendered in full. */
      renderedInStoryIndex: number;
    };
