import { useEffect, useRef, type JSX, type ReactNode, type RefObject } from 'react';
import type { PageMemory } from '../app/page-memory.js';
import { IconButton } from '../ui/icon-button.js';
import { IconSign } from '../ui/icons.js';
import { Tool } from '../ui/tool.js';
import { PanelLayout, closePanel, giveFocus, openList, openReadingOrder } from './panel-state.js';

const NAME = 'Code panel';

type PanelMemory = Pick<PageMemory, 'panel' | 'changePanel'>;

function useFocusAfterClosing(
  { panel, changePanel }: PanelMemory,
  isDueHere: boolean,
): RefObject<HTMLButtonElement | null> {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const isFocusDue = panel.isFocusDue && panel.layout === PanelLayout.closed && isDueHere;

  useEffect(() => {
    if (isFocusDue) {
      buttonRef.current?.focus();
      changePanel(giveFocus);
    }
  }, [isFocusDue]);

  return buttonRef;
}

interface PanelButtonProps {
  memory: PanelMemory;
  hasListButton: boolean;
  hasOnlyIcon?: boolean;
}

/** Opens the panel at the reading order, and closes it. */
export const PanelButton = ({
  memory,
  hasListButton,
  hasOnlyIcon = false,
}: PanelButtonProps): JSX.Element => {
  const { panel, changePanel } = memory;
  const buttonRef = useFocusAfterClosing(memory, !(hasListButton && panel.isDueAtListButton));
  const isListShown = hasListButton && panel.list !== undefined;
  const isOn = panel.layout !== PanelLayout.closed && !isListShown;

  const onPress = (): void => {
    changePanel(isOn ? closePanel : openReadingOrder);
  };

  return hasOnlyIcon ? (
    <IconButton ref={buttonRef} icon={IconSign.panel} name={NAME} isOn={isOn} onPress={onPress} />
  ) : (
    <Tool ref={buttonRef} isOn={isOn} onPress={onPress}>
      {NAME}
    </Tool>
  );
};

interface ListButtonProps {
  memory: PanelMemory;
  children: ReactNode;
}

/** Opens the panel at a list, and closes it. */
export const ListButton = ({ memory, children }: ListButtonProps): JSX.Element => {
  const { panel, changePanel } = memory;
  const buttonRef = useFocusAfterClosing(memory, panel.isDueAtListButton === true);
  const isOn = panel.list !== undefined;

  return (
    <Tool
      ref={buttonRef}
      isOn={isOn}
      onPress={() => {
        changePanel(isOn ? closePanel : openList);
      }}
    >
      {children}
    </Tool>
  );
};
