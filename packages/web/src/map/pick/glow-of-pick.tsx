import { useMemo, type JSX } from 'react';
import type { Box } from '../layout.js';
import type { FrameKind } from './frame.js';
import { Glow } from './glow.js';
import { LightOnGlow, type MovingLight } from './moving-light.js';

interface GlowOfPickProps {
  /** Of what is picked, counted from the ground of the glow. */
  place: Box;
  kind: FrameKind;
  moving: MovingLight | undefined;
}

export const GlowOfPick = ({ place, kind, moving }: GlowOfPickProps): JSX.Element => {
  const frame = useMemo(() => ({ place, kind }), [place, kind]);

  return (
    <>
      <Glow frame={frame} />
      {moving ? <LightOnGlow {...moving} frame={frame} /> : null}
    </>
  );
};
