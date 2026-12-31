import type { Project, ts } from 'ts-morph';
import { pathKey } from './checkout-resolution.js';
import { nextTurn } from './next-turn.js';

export interface Walk {
  seeds: readonly string[];
  dependenciesOf: (file: ts.SourceFile) => string[];
}

export interface ChunkOptions {
  chunkSize: number;
  signal?: AbortSignal;
  onChunk?: (parsed: number) => void;
  isDone?: () => boolean;
}

export async function loadInChunks(
  project: Project,
  walk: Walk,
  options: ChunkOptions,
): Promise<void> {
  const queue: string[] = [];
  const queued = new Set<string>();

  const enqueue = (path: string): void => {
    if (!queued.has(pathKey(path))) {
      queued.add(pathKey(path));
      queue.push(path);
    }
  };

  walk.seeds.forEach(enqueue);

  let cursor = 0;

  while (cursor < queue.length) {
    for (const path of queue.slice(cursor, cursor + options.chunkSize)) {
      walk.dependenciesOf(project.addSourceFileAtPath(path).compilerNode).forEach(enqueue);
      cursor += 1;
    }

    options.onChunk?.(cursor);
    await nextTurn();
    options.signal?.throwIfAborted();

    if (options.isDone?.() === true) {
      return;
    }
  }
}
