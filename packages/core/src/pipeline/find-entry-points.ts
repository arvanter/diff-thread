import type { SymbolChange, SymbolId } from '../types/index.js';
import type { ChangeGraph } from './build-change-graph.js';
import { storyLinks, type StoryLinks } from './story-links.js';

export interface FindEntryPointsOptions {
  changes: SymbolChange[];
  graph: ChangeGraph;
}

interface Frame {
  key: string;
  next: number;
}

class ComponentSearch {
  readonly componentOf = new Map<string, number>();
  readonly components: string[][] = [];
  private readonly index = new Map<string, number>();
  private readonly low = new Map<string, number>();
  private readonly stack: string[] = [];
  private readonly onStack = new Set<string>();

  constructor(private readonly links: StoryLinks) {}

  run(): void {
    for (const root of this.links.order) {
      if (!this.index.has(root)) {
        this.searchFrom(root);
      }
    }
  }

  private searchFrom(root: string): void {
    const work: Frame[] = [this.open(root)];

    for (let frame = work.at(-1); frame !== undefined; frame = work.at(-1)) {
      const link = this.links.links.get(frame.key)?.[frame.next];

      if (link === undefined) {
        work.pop();
        this.close(frame.key, work.at(-1)?.key);
        continue;
      }

      frame.next += 1;

      if (!this.index.has(link.target)) {
        work.push(this.open(link.target));
      } else if (this.onStack.has(link.target)) {
        this.lower(frame.key, this.index.get(link.target));
      }
    }
  }

  private open(key: string): Frame {
    const visitOrder = this.index.size;

    this.index.set(key, visitOrder);
    this.low.set(key, visitOrder);
    this.stack.push(key);
    this.onStack.add(key);

    return { key, next: 0 };
  }

  private lower(key: string, to: number | undefined): void {
    this.low.set(key, Math.min(this.low.get(key) ?? 0, to ?? 0));
  }

  private close(key: string, parent: string | undefined): void {
    if (parent !== undefined) {
      this.lower(parent, this.low.get(key));
    }

    if (this.low.get(key) !== this.index.get(key)) {
      return;
    }

    const component: string[] = [];

    for (let member = this.stack.pop(); member !== undefined; member = this.stack.pop()) {
      this.onStack.delete(member);
      this.componentOf.set(member, this.components.length);
      component.push(member);

      if (member === key) {
        break;
      }
    }

    this.components.push(component);
  }
}

function reachedComponents(
  links: StoryLinks,
  componentOf: ReadonlyMap<string, number>,
): Set<number> {
  const reached = new Set<number>();

  for (const [from, targets] of links.links) {
    for (const link of targets) {
      const target = componentOf.get(link.target);

      if (target !== undefined && target !== componentOf.get(from)) {
        reached.add(target);
      }
    }
  }

  return reached;
}

/**
 * Changed symbols that no other changed symbol reaches, directly or through
 * unchanged code, by any resolved edge; one per cycle that nothing outside
 * it reaches. Sorted by repo, repo-relative path, declaration line and
 * column, then qualified name.
 */
export function findEntryPoints(options: FindEntryPointsOptions): SymbolId[] {
  const links = storyLinks(options.changes, options.graph);
  const search = new ComponentSearch(links);

  search.run();

  const reached = reachedComponents(links, search.componentOf);

  return search.components
    .filter((_, component) => !reached.has(component))
    .flatMap((members) => [...members].sort(links.compareSymbols).slice(0, 1))
    .sort(links.compareSymbols)
    .flatMap((key) => links.nodes.get(key)?.symbol ?? []);
}
