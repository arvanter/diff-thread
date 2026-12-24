import { useLayoutEffect, useRef, type JSX, type KeyboardEvent } from 'react';

/** In percent of the map and the panel together, as every width here. */
const LEAST = 25;
const MOST = 75;
/** In pixels. */
const STEP = 40;

function widthAt(grip: HTMLElement, x: number): number {
  const { right, width } = (grip.parentElement ?? grip).getBoundingClientRect();

  return Math.min(MOST, Math.max(LEAST, (100 * (right - x)) / width));
}

/** Where a key moves the grip to. */
function goalOf({ key, altKey, ctrlKey, metaKey }: KeyboardEvent, x: number): number | undefined {
  const goals = new Map([
    ['ArrowLeft', x - STEP],
    ['ArrowRight', x + STEP],
    ['Home', Infinity],
    ['End', -Infinity],
  ]);

  return altKey || ctrlKey || metaKey ? undefined : goals.get(key);
}

/** The styles leave both the map and the panel a least width, whatever width was asked for. */
function sayWidth(grip: HTMLElement): void {
  const width = widthAt(grip, grip.getBoundingClientRect().right);

  if (Number.isFinite(width)) {
    grip.setAttribute('aria-valuenow', String(Math.round(width)));
  }
}

interface PanelGripProps {
  width: number;
  onResize: (width: number) => void;
}

/** Between the map and the panel, which starts at its right side. */
export const PanelGrip = ({ width, onResize }: PanelGripProps): JSX.Element => {
  const gripRef = useRef<HTMLDivElement>(null);
  const grabbedAt = useRef(0);

  useLayoutEffect(() => {
    if (gripRef.current !== null) {
      sayWidth(gripRef.current);
    }
  }, [width]);

  return (
    <div
      ref={gripRef}
      role="separator"
      aria-label="Width of the code panel"
      aria-orientation="vertical"
      aria-valuemin={LEAST}
      aria-valuemax={MOST}
      aria-valuenow={Math.round(width)}
      title="Drag it, or use the left and right arrow keys"
      tabIndex={0}
      className="panel-grip"
      onFocus={({ currentTarget }) => {
        sayWidth(currentTarget);
      }}
      onKeyDown={(event) => {
        const grip = event.currentTarget;
        const goal = goalOf(event, grip.getBoundingClientRect().right);

        if (goal !== undefined) {
          event.preventDefault();
          onResize(widthAt(grip, goal));
        }
      }}
      onPointerDown={({ button, ctrlKey, clientX, currentTarget, pointerId }) => {
        if (button === 0 && !ctrlKey) {
          grabbedAt.current = clientX - currentTarget.getBoundingClientRect().right;
          currentTarget.setPointerCapture(pointerId);
        }
      }}
      onPointerMove={({ clientX, currentTarget, pointerId }) => {
        if (currentTarget.hasPointerCapture(pointerId)) {
          onResize(widthAt(currentTarget, clientX - grabbedAt.current));
        }
      }}
    />
  );
};
