import { useEffect, useRef, type JSX } from 'react';
import type { PageMemory } from '../app/page-memory.js';
import { Tool } from '../ui/tool.js';
import { PanelLayout, closePanel, giveFocus, openReadingOrder } from './panel-state.js';

/** Opens the panel at the reading order, and closes it. */
export const PanelButton = ({
  memory: { panel, changePanel },
}: {
  memory: Pick<PageMemory, 'panel' | 'changePanel'>;
}): JSX.Element => {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const isOpen = panel.layout !== PanelLayout.closed;
  const isFocusDue = panel.isFocusDue && !isOpen;

  useEffect(() => {
    if (isFocusDue) {
      buttonRef.current?.focus();
      changePanel(giveFocus);
    }
  }, [isFocusDue]);

  return (
    <Tool
      ref={buttonRef}
      isOn={isOpen}
      onPress={() => {
        changePanel(isOpen ? closePanel : openReadingOrder);
      }}
    >
      Code panel
    </Tool>
  );
};
