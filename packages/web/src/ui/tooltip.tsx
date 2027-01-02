import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type JSX,
  type ReactNode,
  type RefObject,
} from 'react';
import styles from './tooltip.module.css';

/** So many milliseconds the pointer rests on a button before its words come. */
const REST = 400;

function isWithin(target: EventTarget | null, element: Element | null): boolean {
  return target instanceof Node && element?.contains(target) === true;
}

/** Below what it belongs to, or above it where the window ends, and always inside the window. */
function placeBeside(owner: Element, tooltip: HTMLElement): void {
  const at = owner.getBoundingClientRect();
  const { width, height } = tooltip.getBoundingClientRect();
  const middle = at.left + at.width / 2 - width / 2;
  const left = Math.max(0, Math.min(middle, window.innerWidth - width));
  const top = at.bottom + height > window.innerHeight ? at.top - height : at.bottom;

  Object.assign(tooltip.style, { left: `${String(left)}px`, top: `${String(top)}px` });
}

type Listeners = Readonly<Record<string, (event: Event) => void>>;

/** Hears of them before what they are meant for, and lets them go on to that. */
function listenTo(target: EventTarget | null, listeners: Listeners): () => void {
  const listening = new AbortController();

  Object.entries(listeners).forEach(([type, listener]) => {
    target?.addEventListener(type, listener, { signal: listening.signal, capture: true });
  });

  return () => {
    listening.abort();
  };
}

function hasLeft(event: Event, ...elements: readonly (Element | null)[]): boolean {
  const next = event instanceof MouseEvent ? event.relatedTarget : null;

  return !elements.some((element) => isWithin(next, element));
}

interface Shown {
  isShown: boolean;
  show: () => void;
  hide: () => void;
  showOnceAtRest: () => void;
  stopWaiting: () => void;
}

function useShown(): Shown {
  const [isShown, setIsShown] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  const stopWaiting = (): void => {
    clearTimeout(timerRef.current);
  };

  const hide = (): void => {
    stopWaiting();
    setIsShown(false);
  };

  const show = (): void => {
    setIsShown(true);
  };

  useEffect(() => stopWaiting, []);

  return {
    isShown,
    show,
    hide,
    stopWaiting,
    showOnceAtRest: () => {
      stopWaiting();
      timerRef.current = setTimeout(show, REST);
    },
  };
}

/** For the pointer once it rests, and for the keyboard at once, until both have left. */
function useIsShown(
  ownerRef: RefObject<HTMLElement | null>,
  tooltipRef: RefObject<HTMLElement | null>,
): { isShown: boolean; onPointerLeave: (event: Event) => void } {
  const { isShown, show, hide, showOnceAtRest, stopWaiting } = useShown();
  const isThereRef = useRef({ pointer: false, focus: false });

  const leave = (gone: Partial<typeof isThereRef.current>): void => {
    Object.assign(isThereRef.current, gone);

    if (!isThereRef.current.pointer && !isThereRef.current.focus) {
      hide();
    }
  };

  const onPointerLeave = (event: Event): void => {
    if (hasLeft(event, tooltipRef.current, ownerRef.current)) {
      stopWaiting();
      leave({ pointer: false });
    }
  };

  useEffect(
    () =>
      listenTo(ownerRef.current, {
        pointerenter: () => {
          isThereRef.current.pointer = true;
          showOnceAtRest();
        },
        pointerleave: onPointerLeave,
        focus: () => {
          if (ownerRef.current?.matches(':focus-visible') === true) {
            isThereRef.current.focus = true;
            show();
          }
        },
        blur: () => {
          leave({ focus: false });
        },
        click: hide,
      }),
    [],
  );

  useEffect(
    () =>
      isShown
        ? listenTo(document, {
            keydown: (event) => {
              if (event instanceof KeyboardEvent && event.key === 'Escape') {
                hide();
              }
            },
          })
        : undefined,
    [isShown],
  );

  return { isShown, onPointerLeave };
}

interface TooltipProps {
  /** What it stands beside, which has the same words for a screen reader. */
  of: RefObject<HTMLElement | null>;
  children: ReactNode;
}

/** Above all else on the page, so that no edge cuts it off. */
export const Tooltip = ({ of, children }: TooltipProps): JSX.Element | null => {
  const tooltipRef = useRef<HTMLDivElement>(null);
  const { isShown, onPointerLeave } = useIsShown(of, tooltipRef);

  const place = (): void => {
    if (tooltipRef.current !== null && of.current !== null) {
      placeBeside(of.current, tooltipRef.current);
    }
  };

  useLayoutEffect(() => {
    const { current: tooltip } = tooltipRef;

    if (typeof tooltip?.showPopover === 'function') {
      tooltip.showPopover();
    }

    place();
  });
  useEffect(() => (isShown ? listenTo(document, { scroll: place }) : undefined), [isShown]);

  return isShown ? (
    <div
      ref={tooltipRef}
      popover="manual"
      aria-hidden="true"
      className={styles.tooltip}
      data-is-tooltip
      onPointerLeave={({ nativeEvent }) => {
        onPointerLeave(nativeEvent);
      }}
    >
      <div className={styles.words}>{children}</div>
    </div>
  ) : null;
};
