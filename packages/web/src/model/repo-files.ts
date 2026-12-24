import type { Walkthrough } from '@diffthread/core/types';
import type { ReviewStory } from './stories.js';

export interface RepoFile {
  repoId: string;
  filePath: string;
}

export function fileKey({ repoId, filePath }: RepoFile): string {
  return `${repoId}:${filePath}`;
}

export function oldPathsIn(
  { mechanicalChanges }: Walkthrough,
  stories: readonly ReviewStory[],
): (file: RepoFile) => string {
  const oldPaths = new Map<string, string>();
  const changes = stories
    .flatMap(({ pieces }) => pieces)
    .map(({ change: { symbol, oldFilePath } }) => ({ ...symbol, oldFilePath }));

  for (const { repoId, filePath, oldFilePath } of [...changes, ...mechanicalChanges]) {
    if (oldFilePath !== undefined) {
      oldPaths.set(fileKey({ repoId, filePath }), oldFilePath);
    }
  }

  return (file) => oldPaths.get(fileKey(file)) ?? file.filePath;
}
