import type { ReviewPackage } from '@diffthread/core/types';
import { act, cleanup, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  FileState,
  NoAnswerError,
  OpenAnswer,
  RefusedError,
  type ReviewHost,
} from '../../src/host/review-host.js';
import { hostOf } from '../helpers/host.js';
import {
  circleButtons,
  goToStories,
  inPanel,
  nextInPanel,
  panel,
  press,
  pressLine,
  previousInPanel,
  stopNamed,
  viewNow,
} from '../helpers/map-page.js';
import { openMap } from '../helpers/map-of-app.js';
import { textOf } from '../helpers/page-text.js';
import { smallChange } from '../helpers/small-change.js';

const titleOfPanel = (): string => textOf(within(panel()).getByRole('heading', { level: 2 }));

const EDITOR = /^Open in editor/;
const PAY = /^pay, Callers/;
const ADVICE =
  'To choose one, stop diffthread view, set the variable LAUNCH_EDITOR to one command without arguments, such as code, and start it again.';

afterEach(() => {
  cleanup();
});

async function showChange(rest: Partial<ReviewHost> = {}, change = smallChange()): Promise<void> {
  await openMap(hostOf(change, rest));
  goToStories();
}

async function openCard(name: string | RegExp, rest: Partial<ReviewHost> = {}): Promise<void> {
  await showChange(rest);
  press(stopNamed(name));
}

function editorButton(): HTMLElement {
  return inPanel(EDITOR);
}

/** What the page says of the editor, and that a screen reader hears it. */
function said(): string {
  const words = panel().querySelector('.editor-words');

  expect(words?.getAttribute('aria-live')).toBe('polite');

  return words === null ? '' : textOf(words);
}

async function pressEditor(): Promise<void> {
  await act(async () => {
    press(editorButton());

    return Promise.resolve();
  });
}

function deferred(): { answer: Promise<OpenAnswer>; give: (answer: OpenAnswer) => Promise<void> } {
  let resolveAnswer!: (answer: OpenAnswer) => void;
  const answer = new Promise<OpenAnswer>((resolve) => (resolveAnswer = resolve));

  return {
    answer,
    give: async (given) =>
      act(async () => {
        resolveAnswer(given);

        return Promise.resolve();
      }),
  };
}

function withoutTexts(change: ReviewPackage): ReviewPackage {
  return { ...change, sources: [] };
}

describe('open in editor: the button', () => {
  it('opens the file at the line under the title, and says what was asked', async () => {
    const openInEditor = vi.fn(async () => Promise.resolve(OpenAnswer.opened));

    await openCard(PAY, { openInEditor });

    expect(textOf(panel())).toContain('src/pay.ts:3');
    expect(editorButton().getAttribute('aria-label')).toBe('Open in editor: src/pay.ts:3');
    expect(said()).toBe('');

    await pressEditor();

    expect(openInEditor.mock.calls).toEqual([
      [expect.objectContaining({ number: 0, line: 3 }) as unknown],
    ]);
    expect(said()).toBe('Your editor was asked to open src/pay.ts at line 3.');
  });

  it('opens the place of the link that is open', async () => {
    const openInEditor = vi.fn(async () => Promise.resolve(OpenAnswer.opened));

    await showChange({ openInEditor });
    pressLine(1);

    expect(textOf(panel())).toContain('src/log.ts:1');

    await pressEditor();

    expect(openInEditor.mock.calls).toEqual([
      [expect.objectContaining({ number: 1, line: 2 }) as unknown],
    ]);
  });

  it('is there for a piece of code only, not for the reading order or a circle', async () => {
    await openCard(PAY);
    press(inPanel('Reading order'));

    expect(within(panel()).queryByRole('button', { name: EDITOR })).toBeNull();

    const [circle] = circleButtons();

    if (circle !== undefined) {
      press(circle);
    }

    expect(textOf(panel())).toContain('It closes at');
    expect(within(panel()).queryByRole('button', { name: EDITOR })).toBeNull();
    expect(panel().querySelector('.editor-words')).toBeNull();
  });
});

describe('open in editor: a file that differs', () => {
  it('opens all the same, and the page says that the line may be off', async () => {
    await openCard(PAY, {
      lookAtFiles: async () => Promise.resolve([FileState.differs]),
      openInEditor: async () => Promise.resolve(OpenAnswer.openedOther),
    });
    await pressEditor();

    expect(said()).toBe(
      'Your editor was asked to open src/pay.ts at line 3. Your copy of the file is not the code that is reviewed here, so the line may be off.',
    );
  });
});

describe('open in editor: what can’t be opened', () => {
  const REASONS = [
    {
      what: 'code that the change removed',
      card: /^fee,/,
      change: smallChange(),
      states: [],
      reason: 'The new version doesn’t have this code, so there is nothing to open.',
    },
    {
      what: 'a file without its text',
      card: PAY,
      change: withoutTexts(smallChange()),
      states: [],
      reason: 'The review doesn’t hold the text of this file, so DiffThread can’t open it.',
    },
    {
      what: 'a file that is gone from the disk',
      card: PAY,
      change: smallChange(),
      states: [FileState.missing],
      reason:
        'This file is not in your copy of the repository any more, or it can’t be read. Load the page again to look for it again.',
    },
    {
      what: 'a link out of the repository',
      card: PAY,
      change: smallChange(),
      states: [FileState.outside],
      reason:
        'This file is a link that leads out of the repository, so DiffThread doesn’t open it.',
    },
  ] as const;

  it.each(REASONS)(
    'has a button that is off, with the reason, for $what',
    async ({ card, change, states, reason }) => {
      const openInEditor = vi.fn(async () => Promise.resolve(OpenAnswer.opened));

      await showChange({ openInEditor, lookAtFiles: async () => Promise.resolve(states) }, change);
      press(stopNamed(card));

      const words = panel().querySelector('.editor-words');

      expect(editorButton().getAttribute('aria-disabled')).toBe('true');
      expect(editorButton().getAttribute('aria-describedby')).toBe(words?.id);
      expect(said()).toBe(reason);

      await pressEditor();

      expect(openInEditor).not.toHaveBeenCalled();
      expect(editorButton().hasAttribute('disabled')).toBe(false);
    },
  );

  it('is remembered of a link out of the repository too', async () => {
    await openCard(PAY, { openInEditor: async () => Promise.resolve(OpenAnswer.outside) });
    await pressEditor();
    press(nextInPanel());

    expect(titleOfPanel()).toBe('log');

    press(previousInPanel());

    expect(titleOfPanel()).toBe('pay');

    expect(editorButton().getAttribute('aria-disabled')).toBe('true');
    expect(said()).toContain('leads out of the repository');
  });

  it('is noticed at a press too, and remembered', async () => {
    const openInEditor = vi.fn(async () => Promise.resolve(OpenAnswer.missing));

    await openCard(PAY, { openInEditor });

    expect(editorButton().getAttribute('aria-disabled')).toBeNull();

    await pressEditor();
    press(nextInPanel());

    expect(editorButton().getAttribute('aria-disabled')).toBeNull();

    press(previousInPanel());

    expect(editorButton().getAttribute('aria-disabled')).toBe('true');
    expect(said()).toContain('not in your copy');
    expect(openInEditor).toHaveBeenCalledTimes(1);
  });
});

describe('open in editor: coming back to the page', () => {
  const comeBack = async (): Promise<void> => {
    await act(async () => {
      window.dispatchEvent(new Event('focus'));

      return Promise.resolve();
    });
  };

  it('looks again at the files when one could not be opened, and turns the button on', async () => {
    const answers = [[FileState.missing], [FileState.missing], [FileState.same]];
    const lookAtFiles = vi.fn(async () => Promise.resolve(answers.shift() ?? []));

    await openCard(PAY, { lookAtFiles });
    await comeBack();

    expect(lookAtFiles).toHaveBeenCalledTimes(2);
    expect(editorButton().getAttribute('aria-disabled')).toBe('true');

    await comeBack();

    expect(editorButton().getAttribute('aria-disabled')).toBeNull();
    expect(said()).toBe('');

    await comeBack();

    expect(lookAtFiles).toHaveBeenCalledTimes(3);
  });

  it('does not look again while every file can be opened', async () => {
    const lookAtFiles = vi.fn(async () => Promise.resolve([FileState.same, FileState.differs]));

    await openCard(PAY, { lookAtFiles });
    await comeBack();

    expect(lookAtFiles).toHaveBeenCalledTimes(1);
  });
});

describe('open in editor: an editor without a line', () => {
  it('says at which line to look', async () => {
    await openCard(PAY, {
      openInEditor: async () => Promise.resolve(OpenAnswer.openedWithoutLine),
    });
    await pressEditor();

    expect(said()).toBe(
      'Your editor was asked to open src/pay.ts, but DiffThread doesn’t know how to give this editor a line. Look for line 3, or near it if your copy of the file is not the code that is reviewed here.',
    );
  });
});

describe('open in editor: when it is refused', () => {
  it('says that another editor is being started', async () => {
    await openCard(PAY, { openInEditor: async () => Promise.resolve(OpenAnswer.busy) });
    await pressEditor();

    expect(said()).toBe('DiffThread is still starting your editor. Try again in a moment.');
  });

  it('does not say that the command has stopped', async () => {
    await openCard(PAY, { openInEditor: async () => Promise.reject(new RefusedError('no')) });
    await pressEditor();

    expect(said()).toBe(
      'DiffThread didn’t accept this. If diffthread view was started again, use the address that it gave then.',
    );
  });
});

describe('open in editor: when it fails', () => {
  it.each([
    { answer: OpenAnswer.noEditor, words: `No editor was found. ${ADVICE}` },
    {
      answer: OpenAnswer.inTerminal,
      words: `The editor that was found runs in a terminal, so it can’t be opened from here. ${ADVICE}`,
    },
    {
      answer: OpenAnswer.failed,
      words: `The editor didn’t start. The terminal where DiffThread runs says why. ${ADVICE}`,
    },
  ])('says so and how to choose an editor: $answer', async ({ answer, words }) => {
    await openCard(PAY, { openInEditor: async () => Promise.resolve(answer) });
    await pressEditor();

    expect(said()).toBe(words);
    expect(editorButton().getAttribute('aria-disabled')).toBeNull();
  });

  it('says that the command is gone, and leaves the page as it is', async () => {
    await openCard(PAY, {
      openInEditor: async () => Promise.reject(new NoAnswerError('gone')),
    });

    const before = viewNow();

    await pressEditor();

    expect(said()).toBe(
      'DiffThread doesn’t answer. The diffthread view command has probably stopped.',
    );
    expect(viewNow()).toEqual(before);
    expect(textOf(panel())).toContain('return gateway.send(amount);');
  });

  it('keeps the button on when nobody can say what stands on disk', async () => {
    await openCard(PAY, { lookAtFiles: async () => Promise.reject(new NoAnswerError('gone')) });

    expect(editorButton().getAttribute('aria-disabled')).toBeNull();

    await pressEditor();

    expect(said()).toContain('was asked to open');
  });
});

describe('open in editor: while it opens', () => {
  it('says so, and asks only once however often the button is pressed', async () => {
    const { answer, give } = deferred();
    const openInEditor = vi.fn(async () => answer);

    await openCard(PAY, { openInEditor });
    await pressEditor();
    await pressEditor();

    expect(said()).toBe('Asking your editor to open it…');
    expect(openInEditor).toHaveBeenCalledTimes(1);

    await give(OpenAnswer.opened);
    await pressEditor();

    expect(openInEditor).toHaveBeenCalledTimes(2);
  });

  it('says nothing of it once other code is open', async () => {
    const { answer, give } = deferred();

    await openCard(PAY, { openInEditor: async () => answer });
    await pressEditor();
    press(nextInPanel());
    await give(OpenAnswer.failed);

    expect(said()).toBe('');

    press(previousInPanel());

    expect(said()).toBe('');
  });

  it('says nothing of it at another place in the same file', async () => {
    await openCard(PAY);
    await pressEditor();

    expect(said()).toContain('at line 3');

    press(stopNamed(/^refund(,|$)/));

    expect(textOf(panel())).toContain('src/pay.ts:8');
    expect(said()).toBe('');
  });

  it('asks what stands on disk once, together with the change', async () => {
    const asked: string[] = [];
    const change = smallChange();

    const opening = openMap(
      hostOf(change, {
        loadPackage: async () => {
          asked.push('the change');

          return Promise.resolve(change);
        },
        lookAtFiles: async () => {
          asked.push('the files');

          return Promise.resolve([]);
        },
      }),
    );

    expect([...asked].sort((left, right) => left.localeCompare(right))).toEqual([
      'the change',
      'the files',
    ]);

    await opening;
    goToStories();
    press(stopNamed(PAY));
    press(nextInPanel());

    expect(asked).toHaveLength(2);
  });
});
