import { useMedia } from '../ui/use-media.js';

/** Whether the panel opens below the map, as `app/styles.css` has it in a narrow window. The map is lower then. */
export function useIsPanelBelow(): boolean {
  return useMedia('(max-width: 879px)');
}
