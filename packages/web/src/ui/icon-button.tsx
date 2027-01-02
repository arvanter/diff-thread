import {
  useId,
  useRef,
  type ComponentProps,
  type JSX,
  type ReactNode,
  type RefObject,
} from 'react';
import { Icon, type IconSign } from './icons.js';
import { Tool } from './tool.js';
import { Tooltip } from './tooltip.js';

interface IconButtonProps extends Pick<
  ComponentProps<typeof Tool>,
  'isOn' | 'isOff' | 'isBare' | 'isMain' | 'isOnInk' | 'countsOnce' | 'onPress'
> {
  icon: IconSign;
  /** Also what the tooltip says. */
  name: string;
  /** Behind the name in the tooltip, such as why the button is off. */
  more?: ReactNode;
  /** The id of what says so already, and of all else there is to say of it. */
  describedBy?: string;
  ref?: RefObject<HTMLButtonElement | null>;
}

export const IconButton = ({
  icon,
  name,
  more,
  describedBy,
  ref,
  ...tool
}: IconButtonProps): JSX.Element => {
  const ownRef = useRef<HTMLButtonElement>(null);
  const buttonRef = ref ?? ownRef;
  const ownId = useId();
  const moreId = describedBy ?? (more === undefined ? undefined : ownId);

  return (
    <>
      <Tool
        ref={buttonRef}
        name={name}
        hasOnlyIcon
        {...(moreId === undefined ? {} : { describedBy: moreId })}
        {...tool}
      >
        <Icon sign={icon} />
      </Tool>
      {moreId !== ownId ? null : (
        <span id={ownId} hidden>
          {more}
        </span>
      )}
      <Tooltip of={buttonRef}>
        {name}
        {more === undefined ? null : <>. {more}</>}
      </Tooltip>
    </>
  );
};
