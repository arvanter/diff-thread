import { realpathSync } from 'node:fs';
import path from 'node:path';
import { isInside } from './is-inside.js';

function realPlace(place: string): string {
  try {
    return realpathSync(place);
  } catch {
    return place;
  }
}

/**
 * The environment with a `PATH` that names no folder in `folder`, and none relative to where a
 * program runs. `npx` puts a folder of the current project before all others, so a program in the
 * reviewed code would be found first.
 */
export function programsOutside(folder: string, env: NodeJS.ProcessEnv): NodeJS.ProcessEnv {
  const roots = [folder, realPlace(folder)];

  const isOutside = (place: string): boolean =>
    path.isAbsolute(place) &&
    !roots.some((root) => isInside(root, place) || isInside(root, realPlace(place)));

  return Object.fromEntries(
    Object.entries(env).map(([name, value]) => [
      name,
      name.toUpperCase() === 'PATH'
        ? value?.split(path.delimiter).filter(isOutside).join(path.delimiter)
        : value,
    ]),
  );
}
