import type { CodePath, Picked } from '../model/paths.js';
import type { PathOnMap } from './path-on-map.js';

/** What the reviewer follows, and where it is on the map. */
export interface ShownPath {
  picked: Picked;
  path: CodePath;
  onMap: Pick<PathOnMap, 'withoutCard' | 'lines'>;
}
