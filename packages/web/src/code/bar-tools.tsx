import type { JSX } from 'react';
import { CodeName } from '../text/code-text.js';
import { nameInWords } from '../text/code-words.js';
import type { CodeRef } from '../model/code-refs.js';
import { Tool } from '../ui/tool.js';
import { Turn } from './panel-state.js';

interface StepToolsProps {
  /** What there are several of. */
  name: string;
  onTurn: (turn: Turn) => void;
}

export const StepTools = ({ name, onTurn }: StepToolsProps): JSX.Element => (
  <>
    <Tool
      onPress={() => {
        onTurn(Turn.previous);
      }}
    >
      Previous {name}
    </Tool>
    <Tool
      onPress={() => {
        onTurn(Turn.next);
      }}
    >
      Next {name}
    </Tool>
  </>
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
