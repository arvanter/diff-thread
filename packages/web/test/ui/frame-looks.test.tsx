import { cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import file from '../../src/map/boxes/file-button.module.css';
import nameInBox from '../../src/map/boxes/name-in-box.module.css';
import { OpenedFile } from '../../src/map/boxes/opened-file.js';
import opened from '../../src/map/boxes/opened-file.module.css';
import { CardMode } from '../../src/map/card-text.js';
import { LinkWay } from '../../src/model/link-way.js';
import {
  CardFrame,
  CardKind,
  FrameState,
  GroupFrame,
  PLAIN,
  type FrameLook,
} from '../../src/ui/frame.js';
import frame from '../../src/ui/frame.module.css';
import { openedFile } from '../helpers/card-in-a-file.js';
import { found } from '../helpers/found.js';
import { SHARED_PARTS } from '../helpers/parts.js';
import { rulesOf, styled } from '../helpers/styled.js';

/** What a reader does with a thing. The keyboard gives it the focus too, and a press the mouse. */
const Now = {
  mouse: 'hover',
  press: 'hover active',
  focus: 'focus',
  keyboard: 'focus focus-visible',
} as const;

/** As written, but for the colors of its own frame and of the blue one: jsdom turns names into black. */
const RULES = [
  rulesOf('ui/frame.module.css', frame),
  rulesOf('map/boxes/file-button.module.css', file),
  rulesOf('map/boxes/name-in-box.module.css', nameInBox),
  rulesOf('map/boxes/opened-file.module.css', opened),
]
  .join('\n')
  .replace(/ border(-left)?-color:/g, ' --own$1:')
  .replace(/ outline-color:/g, ' --blue:');

const IN_HIGH_CONTRAST = RULES.replaceAll('@media (forced-colors: active)', '@media screen');

let drawings = 0;

/**
 * A test can’t move the mouse, so an attribute says where it is. Its words are new for each drawing:
 * jsdom weighs a selector with `:has()` wrongly from the second time on.
 */
function rulesWith(rules: string, now: string | undefined): { css: string; words: string } {
  drawings += 1;

  const drawing = String(drawings);

  return {
    css: rules.replace(
      /:(hover|active|focus-visible|focus)\b/g,
      (_, word: string) => `[data-now~='${word}-${drawing}']`,
    ),
    words: (now ?? '').replace(/[\w-]+/g, (word) => `${word}-${drawing}`),
  };
}

const { lit, picked, around, end, dimmed } = FrameState;

const LOOKS = {
  plain: PLAIN,
  dimmed: { state: dimmed },
  'coming in': { state: lit, way: LinkWay.in, steps: 1 },
  'going out': { state: lit, way: LinkWay.out, steps: 1 },
  'both ways': { state: lit, way: LinkWay.both, steps: 1 },
  'further on': { state: lit, way: LinkWay.in, steps: 2 },
  'an end': { state: end },
  around: { state: around },
  picked: { state: picked },
} as const satisfies Record<string, FrameLook>;

type LookName = keyof typeof LOOKS;

const PLACE = { left: 0, top: 0, width: 100, height: 28 };
const NOTHING = (): void => undefined;

interface Drawn {
  look: LookName;
  kind?: CardKind;
  isOpen?: boolean;
  now?: string;
  rules?: string;
}

afterEach(cleanup);

function partOf(container: Element, selector: string): HTMLElement {
  const part = container.querySelector<HTMLElement>(selector);

  if (part === null) {
    throw new Error(`Nothing is ${selector}`);
  }

  return part;
}

function drawFile({ look, kind = CardKind.changed, isOpen = false, now, rules = RULES }: Drawn) {
  cleanup();

  const { css, words } = rulesWith(rules, now);

  const { container } = render(
    <>
      <style>{css}</style>
      <GroupFrame id={undefined} name="Group tax" place={PLACE}>
        <CardFrame
          id="tax"
          name="tax"
          kind={kind}
          place={PLACE}
          hasFact={undefined}
          isOnPath={undefined}
          isOpen={isOpen}
          describedBy={undefined}
          look={LOOKS[look]}
          onPress={NOTHING}
          onFocus={NOTHING}
        >
          <span className={file.face}>
            <span className={file.name}>tax</span>
          </span>
        </CardFrame>
      </GroupFrame>
    </>,
  );
  const button = partOf(container, SHARED_PARTS.file);

  button.dataset.now = words;

  return button;
}

/** With a title that picks it, and what a reader does with that. */
function drawBox({ look, now, rules = RULES }: Pick<Drawn, 'look' | 'now' | 'rules'>): HTMLElement {
  cleanup();

  const { css, words } = rulesWith(rules, now);

  const { container } = render(
    <>
      <style>{css}</style>
      <GroupFrame id={undefined} name="Group tax" place={PLACE} look={LOOKS[look]}>
        <div>
          <button type="button" data-picks-box data-now={words} />
        </div>
      </GroupFrame>
    </>,
  );

  return partOf(container, SHARED_PARTS.group);
}

interface DrawnOpened extends Pick<Drawn, 'look' | 'now' | 'rules'> {
  holds?: CardKind;
  /** What the reader does that with. */
  on?: 'title' | 'card' | 'box';
}

/** In a box with a title of its own, and with two cards. The first one looks as asked. */
function drawOpened({
  look,
  holds = CardKind.changed,
  now,
  on = 'title',
  rules = RULES,
}: DrawnOpened): Record<'box' | 'file' | 'title' | 'card' | 'name', HTMLElement> {
  cleanup();

  const { css, words } = rulesWith(rules, now);
  const { isRemoved, isUnchanged } = {
    isRemoved: holds === CardKind.removed,
    isUnchanged: holds === CardKind.unchanged,
  };

  const { container } = render(
    <>
      <style>{css}</style>
      <GroupFrame id={undefined} name="Group tax" place={PLACE}>
        <button type="button" data-picks-box />
        <OpenedFile
          id="pay"
          file={openedFile({ isRemoved, isUnchanged })}
          mode={CardMode.compact}
          look={LOOKS[look]}
          reviewed={{ count: 0, all: 0 }}
          checkBox={null}
          onPress={NOTHING}
          onFocus={NOTHING}
        >
          <CardFrame
            id="send"
            name="send"
            kind={CardKind.changed}
            place={PLACE}
            hasFact={undefined}
            isOnPath={undefined}
            isOpen={false}
            describedBy={undefined}
            look={LOOKS[look]}
            onPress={NOTHING}
            onFocus={NOTHING}
          >
            send
          </CardFrame>
        </OpenedFile>
      </GroupFrame>
    </>,
  );
  const box = partOf(container, SHARED_PARTS.group);
  const title = partOf(box, '#pay');
  const parts = { box, title, card: partOf(box, '#send'), name: partOf(title, 'span') };

  (on === 'box' ? partOf(box, SHARED_PARTS.boxTitle) : parts[on]).dataset.now = words;

  return { ...parts, file: found(box.querySelector<HTMLElement>('[role="group"]') ?? undefined) };
}

/** Of a value that is a name, what the thing itself gives that name. */
function valueOf(part: Element, value: string): string {
  const own = value.replace(/var\((--[\w-]+)\)/g, (name: string, inside: string) => {
    const [given = ''] = styled(part, [inside]);

    return given === '' ? name : valueOf(part, given);
  });

  return own.replace(/var\(--(?:stroke-|strength-)?([\w-]+)\)/g, '$1');
}

/** Such as “in lit solid”: its color, how thick it is, and its dashes. */
function frameOf(part: Element): string {
  const read = (name: string): string => valueOf(part, `var(${name})`);
  const [outline = '', outlineColor = ''] = styled(part, ['outline', '--blue']);

  if (outline !== '') {
    const [width = '', dashes = '', color = ''] = valueOf(part, outline).split(' ');

    return [outlineColor === '' ? color : valueOf(part, outlineColor), width, dashes].join(' ');
  }

  const isOwn = read('--width') === '0';
  const width = isOwn ? 'own' : read('--width');
  const strength = read('--strength');

  return [
    ...[read('--edge'), width, read('--dashes')],
    ...(strength === '1' ? [] : [`at ${strength}`]),
  ].join(' ');
}

function ownFrameIsSeen(part: Element): boolean {
  return styled(part, ['--own']).includes('var(--edge)');
}

function groundOf(part: Element): string {
  const [background = ''] = styled(part, ['background']);
  const ground = valueOf(part, 'var(--ground)');

  return background.includes('gradient') ? `${ground} with a stripe` : ground;
}

function nameColor(button: Element): string {
  const [color = ''] = styled(partOf(button, 'span span'), ['color']);
  const [inherited = ''] = styled(button, ['color']);
  const shown = color === '' ? inherited : color;

  return /^var\(--(\w+)\)$/.exec(shown)?.[1] ?? 'ink';
}

const drawn = (state: Drawn): string[] => {
  const button = drawFile(state);

  return [groundOf(button), frameOf(button), nameColor(button)];
};

const { changed, unchanged, removed } = CardKind;

describe('the look of a file with a state', () => {
  it.each<[LookName, CardKind, string[]]>([
    ['plain', changed, ['card', 'wire own solid', 'ink']],
    ['plain', unchanged, ['lane', 'wire own dashed', 'mute']],
    ['plain', removed, ['del-bg', 'wire own solid', 'del']],
    ['dimmed', changed, ['lane', 'line own solid', 'mute']],
    ['dimmed', unchanged, ['lane', 'line own dashed', 'mute']],
    ['dimmed', removed, ['lane', 'line own solid', 'mute']],
    ['coming in', changed, ['in-bg', 'in lit solid', 'ink']],
    ['coming in', unchanged, ['in-bg', 'in lit dashed', 'mute']],
    ['coming in', removed, ['del-bg', 'in lit solid', 'del']],
    ['going out', changed, ['out-bg', 'out lit solid', 'ink']],
    ['both ways', changed, ['both-bg', 'both lit solid', 'ink']],
    ['further on', changed, ['card', 'in link solid at further', 'ink']],
    ['further on', unchanged, ['lane', 'in link dashed at further', 'mute']],
    ['further on', removed, ['card', 'in link solid at further', 'del']],
    ['an end', changed, ['card', 'path lit solid', 'ink']],
    ['an end', unchanged, ['lane', 'path lit dashed', 'mute']],
    ['an end', removed, ['del-bg', 'path lit solid', 'del']],
    ['around', changed, ['card', 'path lit solid', 'ink']],
    ['picked', changed, ['card', 'path strong solid', 'ink']],
    ['picked', unchanged, ['card', 'path strong dashed', 'mute']],
    ['picked', removed, ['del-bg', 'path strong solid', 'del']],
  ])('is that of the state that wins: %s, %s', (look, kind, expected) => {
    expect(drawn({ look, kind })).toEqual(expected);
  });

  it.each<[LookName, CardKind, string[]]>([
    ['plain', changed, ['path-bg with a stripe', 'path own solid', 'ink']],
    ['plain', unchanged, ['path-bg with a stripe', 'path own dashed', 'mute']],
    ['plain', removed, ['del-bg with a stripe', 'path own solid', 'del']],
    ['dimmed', changed, ['lane with a stripe', 'line own solid', 'mute']],
    ['coming in', changed, ['in-bg with a stripe', 'in lit solid', 'ink']],
    ['further on', changed, ['card with a stripe', 'in link solid at further', 'ink']],
    ['an end', changed, ['path-bg with a stripe', 'path lit solid', 'ink']],
    ['around', changed, ['card', 'path lit solid', 'ink']],
    ['picked', changed, ['card', 'path strong solid', 'ink']],
    ['picked', unchanged, ['card', 'path strong dashed', 'mute']],
  ])(
    'keeps the stripe of open code, but not on a pick or around it: %s, %s',
    (look, kind, expected) => {
      expect(drawn({ look, kind, isOpen: true })).toEqual(expected);
    },
  );

  it('has its own frame only where no other is drawn over that, and as wide in each', () => {
    const files = Object.keys(LOOKS).map((look) => {
      const button = drawFile({ look: look as LookName });

      return [look, ownFrameIsSeen(button), ...styled(button, ['padding'])];
    });
    const [[, , padding] = []] = files;

    expect(files).toEqual(
      Object.keys(LOOKS).map((look) => [look, ['plain', 'dimmed'].includes(look), padding]),
    );
  });
});

const ALL = Object.keys(LOOKS) as LookName[];
const NOT_PICKED = ALL.filter((look) => look !== 'picked');

describe('the frame of a press, of the focus and of a pick', () => {
  it.each([Now.press, Now.focus, Now.keyboard])(
    'is one on a file in each state, and the ground stays: %s',
    (now) => {
      expect(ALL.map((look) => frameOf(drawFile({ look, now })))).toEqual(
        ALL.map(() => 'path strong solid'),
      );
      expect(ALL.map((look) => groundOf(drawFile({ look, now })))).toEqual(
        ALL.map((look) => groundOf(drawFile({ look }))),
      );
      expect(frameOf(drawFile({ look: 'plain', kind: unchanged, now }))).toBe('path strong dashed');
      expect(groundOf(drawFile({ look: 'plain', isOpen: true, now }))).toBe(
        'path-bg with a stripe',
      );
    },
  );

  it.each([Now.press, Now.focus, Now.keyboard])(
    'is one on a box, when it is its title: %s',
    (now) => {
      expect(ALL.map((look) => frameOf(drawBox({ look, now })))).toEqual(
        ALL.map(() => 'path strong solid'),
      );
    },
  );

  it('is not on the box when it is a file in it', () => {
    const boxes = Object.values(Now).map((now) => {
      const box = drawFile({ look: 'plain', now }).closest(SHARED_PARTS.group);

      return box === null ? 'no box' : frameOf(box);
    });

    expect(boxes).toEqual(boxes.map(() => 'wire own solid'));
  });
});

describe('a box with a state', () => {
  it('always has the same ground, and the frame of its state', () => {
    const boxes = ALL.map((look) => {
      const box = drawBox({ look });

      return [look, groundOf(box), frameOf(box)];
    });

    expect(boxes).toEqual([
      ['plain', 'lane', 'wire own solid'],
      ['dimmed', 'lane', 'line own solid'],
      ['coming in', 'lane', 'in lit solid'],
      ['going out', 'lane', 'out lit solid'],
      ['both ways', 'lane', 'both lit solid'],
      ['further on', 'lane', 'in link solid at further'],
      ['an end', 'lane', 'path lit solid'],
      ['around', 'lane', 'path lit solid'],
      ['picked', 'lane', 'path strong solid'],
    ]);
  });
});

describe('a frame under the mouse', () => {
  it.each([
    ['a file', drawFile],
    ['a box by its title', drawBox],
  ])('turns dark and keeps its width, but not on a pick: %s', (_, draw) => {
    const frames = ALL.map((look) => frameOf(draw({ look, now: Now.mouse })));

    expect(frames).toEqual([
      ...['ink own solid', 'ink own solid'],
      ...['ink lit solid', 'ink lit solid', 'ink lit solid', 'ink link solid'],
      ...['ink lit solid', 'ink lit solid', 'path strong solid'],
    ]);
  });
});

describe('a frame in high contrast colors', () => {
  const frames = (draw: (state: Drawn) => HTMLElement, now?: string): string[] =>
    ALL.map((look) =>
      frameOf(draw({ look, rules: IN_HIGH_CONTRAST, ...(now === undefined ? {} : { now }) })),
    );

  it.each([
    ['a file', drawFile],
    ['a box', drawBox],
  ])('has the color of text on a pick and around it: %s', (_, draw) => {
    expect(frames(draw)).toEqual([
      ...['wire own solid', 'line own solid'],
      ...['in lit solid', 'out lit solid', 'both lit solid', 'in link solid at further'],
      ...['path lit solid', 'CanvasText lit solid', 'CanvasText strong solid'],
    ]);
  });

  it.each([
    ['a file', drawFile],
    ['a box by its title', drawBox],
  ])('has the color of a selection with the focus, but not on a pick: %s', (_, draw) => {
    for (const now of [Now.press, Now.focus, Now.keyboard]) {
      expect(frames(draw, now)).toEqual([
        ...NOT_PICKED.map(() => 'path strong solid'),
        'CanvasText strong solid',
      ]);
    }
  });

  it('has that color under the mouse too', () => {
    const [plain, , , , , , , nearPick, pick] = frames(drawFile, Now.mouse);

    expect([plain, nearPick, pick]).toEqual([
      'Highlight own solid',
      'Highlight lit solid',
      'CanvasText strong solid',
    ]);
  });

  it.each([
    ['a file', drawFile],
    ['a box by its title', drawBox],
  ])('has that color on its own border when it is dimmed: %s', (_, draw) => {
    const own = (now?: string): string[] =>
      styled(
        draw({ look: 'dimmed', rules: IN_HIGH_CONTRAST, ...(now === undefined ? {} : { now }) }),
        ['--own', '--edge'],
      );

    expect(own()).toEqual(['GrayText', 'var(--line)']);
    expect(own(Now.mouse)).toEqual(['var(--edge)', 'Highlight']);

    for (const now of [Now.press, Now.focus, Now.keyboard]) {
      expect(own(now)[0]).toBe('var(--ground)');
    }
  });

  it('has a stripe on open code, but none on a pick or around it, and the words stay in their place', () => {
    const files = ALL.map((look) => {
      const button = drawFile({ look, isOpen: true, rules: IN_HIGH_CONTRAST });
      const [left = '', own = '', ...room] = styled(button, [
        ...['--own-left', '--own', 'border-left-width', 'padding-left'],
      ]);

      return [look, valueOf(button, left === '' ? own : left), ...room];
    });
    const [[, , ...room] = []] = files;

    expect(files).toEqual(
      ALL.map((look) => [look, ['around', 'picked'].includes(look) ? 'card' : 'path', ...room]),
    );
    expect(room).toEqual(['var(--stroke-stripe)', 'calc(var(--side) - var(--stroke-stripe))']);
  });
});

describe('the look of an opened file with a state', () => {
  const looksOf = (holds: CardKind, rules = RULES): string[][] =>
    ALL.map((look) => {
      const { file: part, name } = drawOpened({ look, holds, rules });
      const colors = [name, part].flatMap((one) => styled(one, ['color']));

      return [
        ...[look, groundOf(part), frameOf(part)],
        colors.find((color) => color.startsWith('var(')) ?? 'as around it',
      ];
    });

  const inKind = (dashes: string, color: string): string[][] => [
    ['plain', 'lane', `wire own ${dashes}`, color],
    ['dimmed', 'lane', `line own ${dashes}`, 'var(--mute)'],
    ['coming in', 'lane', `in lit ${dashes}`, color],
    ['going out', 'lane', `out lit ${dashes}`, color],
    ['both ways', 'lane', `both lit ${dashes}`, color],
    ['further on', 'lane', `in link ${dashes} at further`, color],
    ['an end', 'lane', `path lit ${dashes}`, color],
    ['around', 'lane', `path lit ${dashes}`, color],
    ['picked', 'lane', `path strong ${dashes}`, color],
  ];

  it('is that of a box, with dashes when its code is unchanged, and red words when removed', () => {
    expect(looksOf(changed)).toEqual(inKind('solid', 'as around it'));
    expect(looksOf(unchanged)).toEqual(inKind('dashed', 'var(--mute)'));
    expect(looksOf(removed)).toEqual(inKind('solid', 'var(--del)'));
  });

  it('has a line through its name when it was removed, in each state', () => {
    for (const look of ALL) {
      const lines = [changed, removed].map((holds) =>
        styled(drawOpened({ look, holds }).name, ['text-decoration']),
      );

      expect(lines).toEqual([[''], ['line-through']]);
    }
  });

  it('has its own border dashed too, and as wide as that of a box', () => {
    const [dashes = '', width = ''] = styled(drawOpened({ look: 'plain', holds: unchanged }).file, [
      ...['border-style', 'border-width'],
    ]);
    const { file: part, box } = drawOpened({ look: 'plain' });

    expect(dashes).toBe('dashed');
    expect([styled(part, ['border-width']), styled(box, ['border-width'])]).toEqual([
      [width],
      [width],
    ]);
  });

  it('gives a card beside a pick a ring of plain ground, and none to a pick', () => {
    const rings = (['plain', 'coming in', 'picked'] as const).map((look) =>
      styled(drawOpened({ look }).card, ['box-shadow', '--frame']),
    );

    expect(rings).toEqual([
      ['var(--frame)', '0 0 0 var(--stroke-lit) var(--lane)'],
      ['var(--frame)', '0 0 0 var(--stroke-lit) var(--lane)'],
      ['', ''],
    ]);
  });
});

describe('what a reader does with a box, an opened file in it and a card in that', () => {
  const [PLAIN_FRAME, BLUE] = ['wire own solid', 'path strong solid'];

  const framesWith = (now: string, on: DrawnOpened['on'] = 'title', rules = RULES): string[] => {
    const { box, file: part, card } = drawOpened({ look: 'plain', now, on, rules });

    return [box, part, card].map(frameOf);
  };

  it.each([
    { now: Now.mouse, frame: 'ink own solid' },
    { now: Now.press, frame: BLUE },
    { now: Now.focus, frame: BLUE },
    { now: Now.keyboard, frame: BLUE },
  ])('lights the frame of that one alone: $now', ({ now, frame: lights }) => {
    expect(framesWith(now, 'box')).toEqual([lights, PLAIN_FRAME, PLAIN_FRAME]);
    expect(framesWith(now, 'title')).toEqual([PLAIN_FRAME, lights, PLAIN_FRAME]);
    expect(framesWith(now, 'card')).toEqual([PLAIN_FRAME, PLAIN_FRAME, lights]);
  });

  it('looks the same on a file as on a box, in each state and in high contrast too', () => {
    for (const rules of [RULES, IN_HIGH_CONTRAST]) {
      for (const now of Object.values(Now)) {
        const ofFiles = ALL.map((look) => {
          const { file: part } = drawOpened({ look, now, rules });

          return [frameOf(part), groundOf(part), ...styled(part, ['--own'])];
        });
        const ofBoxes = ALL.map((look) => {
          const box = drawBox({ look, now, rules });

          return [frameOf(box), groundOf(box), ...styled(box, ['--own'])];
        });

        expect(ofFiles).toEqual(ofBoxes);
      }
    }
  });

  it('keeps the dashes of an unchanged file', () => {
    const frames = [Now.mouse, Now.press, Now.focus].map((now) =>
      frameOf(drawOpened({ look: 'plain', holds: unchanged, now }).file),
    );

    expect(frames).toEqual(['ink own dashed', 'path strong dashed', 'path strong dashed']);
  });

  it('brings a file with the focus above what is drawn after it', () => {
    const heights = [Now.mouse, Now.focus].map((now) =>
      styled(drawOpened({ look: 'plain', now }).file, ['z-index']),
    );

    expect(heights).toEqual([[''], ['1']]);
  });
});
