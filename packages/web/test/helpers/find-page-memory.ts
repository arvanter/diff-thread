interface Drawn {
  memoizedProps?: Partial<FoundMemory> | null;
  child: Drawn | null;
  sibling: Drawn | null;
}

interface DrawnRoot {
  stateNode: { current: Drawn };
}

export interface FoundMemory {
  review: unknown;
  memory: unknown;
}

/**
 * What React has given the open section, for a map that no button leads to. It uses nothing from
 * outside itself, so that a browser can run it too.
 */
export function findPageMemory(): FoundMemory {
  const roots = Array.from(document.querySelectorAll('*')).flatMap((element) =>
    Object.entries(element)
      .filter(([key]) => key.startsWith('__reactContainer$'))
      .map(([, root]) => (root as DrawnRoot).stateNode.current),
  );
  const toVisit: (Drawn | null)[] = [...roots];

  while (toVisit.length > 0) {
    const drawn = toVisit.pop();

    if (drawn) {
      const { review, memory } = drawn.memoizedProps ?? {};

      if (review !== undefined && memory !== undefined) {
        return { review, memory };
      }

      toVisit.push(drawn.sibling, drawn.child);
    }
  }

  throw new Error('The page shows no section of a change.');
}
