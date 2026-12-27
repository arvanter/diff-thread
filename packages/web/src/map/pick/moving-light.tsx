import { memo, type CSSProperties, type JSX, type RefCallback } from 'react';
import type { Frame } from './frame.js';
import type { Light, Part } from './light-times.js';
import { BAND, BAND_MASK, COLORS, DASHES, SPOT, colorOnLine, maskAround } from './light-values.js';
import styles from './moving-light.module.css';

export interface MovingLight {
  light: Light;
  /** On the clock of all animations of the page. The same for all three layers, so that they stay together. */
  start: number;
}

function inPixels(size: number): string {
  return `${String(size)}px`;
}

/** `share` is the part of a round after which nothing is seen any more. */
type StepsUntil = (share: number) => Keyframe[];

function movedBy(
  { light: { lead, round }, start }: MovingLight,
  part: Part,
  stepsUntil: StepsUntil,
): RefCallback<Element> {
  return (element) => {
    const animation = element?.animate(stepsUntil(part.lasts / round), {
      delay: lead + part.start,
      duration: round,
      iterations: Infinity,
      fill: 'backwards',
    });

    if (animation === undefined) {
      return undefined;
    }

    animation.startTime = start;

    return () => {
      animation.cancel();
    };
  };
}

function bandAcross(width: number, room: number): StepsUntil {
  const [before, behind] = [room - BAND.length, room + width].map((left) => ({
    maskPosition: `${inPixels(left)} ${inPixels(0)}`,
  }));

  return (share) => [
    { ...before, offset: 0 },
    { ...behind, offset: share },
    { ...behind, offset: 1 },
  ];
}

function dashAlong(dash: number, length: number, isBack: boolean): StepsUntil {
  const half = DASHES[0] / 2;
  const middleAt = (way: number): Keyframe => ({
    strokeDashoffset: inPixels(dash / 2 - (isBack ? length - way : way)),
  });
  const behind = middleAt(length + half);

  return (share) => [
    { ...middleAt(-half), offset: 0 },
    { ...behind, offset: share },
    { ...behind, offset: 1 },
  ];
}

function flash(share: number): Keyframe[] {
  return [
    { opacity: 0, offset: 0 },
    { opacity: SPOT.strength, offset: share * SPOT.strongestAt },
    { opacity: 0, offset: share },
    { opacity: 0, offset: 1 },
  ];
}

/** Lies right on the glow. `frame` is that of the pick, counted from the ground of the glow. */
export const LightOnGlow = memo(
  ({ frame: { place, kind }, ...moving }: MovingLight & { frame: Frame }): JSX.Element | null => {
    const { band } = moving.light;

    return band === undefined ? null : (
      <div
        ref={movedBy(moving, band, bandAcross(place.width, BAND.room))}
        aria-hidden="true"
        className={styles.glow}
        data-light="glow"
        data-on={kind}
        style={
          {
            left: place.x - BAND.room,
            top: place.y - BAND.room,
            width: place.width + 2 * BAND.room,
            height: place.height + 2 * BAND.room,
            '--light-mask': BAND_MASK,
            '--light-color': COLORS.bandOnGlow,
            '--light-room': inPixels(BAND.room),
            '--light-out': inPixels(BAND.out),
            '--light-blur': inPixels(BAND.blur),
          } as CSSProperties
        }
      />
    );
  },
);

/** For the drawing of the lines: above them, and below the boxes. */
export const LightOnLines = memo((moving: MovingLight): JSX.Element => (
  <g aria-hidden="true" data-light="lines">
    {moving.light.lines.map(({ line, length, isBack, ...part }, index) => (
      <g
        key={index}
        className={styles.line}
        style={
          {
            '--light-color': colorOnLine(line.color),
            '--light-width': `var(--stroke-${line.width})`,
          } as CSSProperties
        }
      >
        {DASHES.map((dash) => (
          <path
            key={dash}
            ref={movedBy(moving, part, dashAlong(dash, length, isBack))}
            className={styles.dash}
            d={line.path}
            pathLength={length}
            style={
              {
                '--light-dash': `${String(dash)} ${String(length + DASHES[0])}`,
              } as CSSProperties
            }
          />
        ))}
      </g>
    ))}
  </g>
));

interface LitFrameProps {
  ref: RefCallback<Element>;
  frame: Frame;
  mask: string;
  lightColor: string;
}

const LitFrame = ({
  ref,
  frame: { place, kind },
  mask,
  lightColor,
}: LitFrameProps): JSX.Element => (
  <div
    ref={ref}
    className={styles.frame}
    data-on={kind}
    style={
      {
        left: place.x,
        top: place.y,
        width: place.width,
        height: place.height,
        '--light-mask': mask,
        '--light-color': lightColor,
      } as CSSProperties
    }
  />
);

/** Above the boxes and cards. Its places count from the same corner as the points of the lines. */
export const LightOnFrames = memo((moving: MovingLight): JSX.Element => {
  const { band, spots } = moving.light;

  return (
    <div aria-hidden="true" data-light="frames">
      {band === undefined ? null : (
        <LitFrame
          ref={movedBy(moving, band, bandAcross(band.frame.place.width, 0))}
          frame={band.frame}
          mask={BAND_MASK}
          lightColor={COLORS.band}
        />
      )}
      {spots.map(({ frame, at, ...part }, index) => (
        <LitFrame
          key={index}
          ref={movedBy(moving, part, flash)}
          frame={frame}
          mask={maskAround(at.x - frame.place.x, at.y - frame.place.y)}
          lightColor={COLORS.spot}
        />
      ))}
    </div>
  );
});
