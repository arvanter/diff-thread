import type { JSX } from 'react';
import { CodeName } from '../text/code-text.js';
import { nameInWords } from '../text/code-words.js';
import type { CodeRef } from '../model/code-refs.js';
import { Turn } from '../model/turn.js';
import { IconButton } from '../ui/icon-button.js';
import { IconSign } from '../ui/icons.js';
import { Joined } from '../ui/joined.js';
import { Tool } from '../ui/tool.js';

interface StepToolsProps {
  /** What there are several of. */
  name: string;
  onTurn: (turn: Turn) => void;
}

export const StepTools = ({ name, onTurn }: StepToolsProps): JSX.Element => (
  <Joined>
    <IconButton
      icon={IconSign.back}
      name={`Previous ${name}`}
      onPress={() => {
        onTurn(Turn.previous);
      }}
    />
    <IconButton
      icon={IconSign.next}
      name={`Next ${name}`}
      onPress={() => {
        onTurn(Turn.next);
      }}
    />
  </Joined>
);

interface OpenCodeToolProps {
  code: CodeRef;
  onOpen: (code: CodeRef) => void;
}

export const OpenCodeTool = ({ code, onOpen }: OpenCodeToolProps): JSX.Element => (
  <Tool
    title={nameInWords(code.symbol)}
    onPress={() => {
      onOpen(code);
    }}
  >
    Open <CodeName symbol={code.symbol} />
  </Tool>
);
