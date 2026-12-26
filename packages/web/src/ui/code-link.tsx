import type { JSX } from 'react';
import type { CodeOpener } from '../code/panel-actions.js';
import { CodeName } from '../text/code-text.js';
import { MapLink } from './map-link.js';
import type { CodeRef } from '../model/code-refs.js';
import type { CodeSpot } from '../model/code-spots.js';

interface CodeLinkProps {
  code: CodeRef;
  /** The place in the code to go to. */
  spot?: CodeSpot;
  /** Absent in a change without a map, where the code is only named. */
  onOpen: CodeOpener | undefined;
}

/** The name of code, which leads to the map with that code beside it. */
export const CodeLink = ({ code, spot, onOpen }: CodeLinkProps): JSX.Element => {
  const name = <CodeName symbol={code.symbol} />;

  return onOpen === undefined ? (
    name
  ) : (
    <MapLink
      onOpen={() => {
        onOpen(code, spot);
      }}
    >
      {name}
    </MapLink>
  );
};
