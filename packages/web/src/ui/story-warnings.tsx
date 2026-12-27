import type { JSX } from 'react';
import { amount } from '../text/amounts.js';
import type { StoryWarning } from '../model/facts.js';
import { FACT_WORDS } from '../text/words.js';
import { Chip, ChipKind } from './chip.js';

/** The items of a list. */
export const StoryWarnings = ({ warnings }: { warnings: readonly StoryWarning[] }): JSX.Element => (
  <>
    {warnings.map(({ kind, pieces }) => (
      <Chip key={kind} kind={ChipKind.warning} isItem>
        {`${FACT_WORDS[kind].title}: ${amount(pieces.length, 'piece')}`}
      </Chip>
    ))}
  </>
);
