import { beforeAll, describe, expect, it } from 'vitest';
import { HIGH_CONTRAST, pageStyles, type StyleDeclaration } from '../../helpers/page-styles.js';

const FRAME = 'ui/frame.module.css';
const FILE = 'map/boxes/file-button.module.css';
const BOX = 'map/boxes/group-box.module.css';
const IN_A_BOX = ".box[data-kind='group'] > .card";
const OPEN = "[aria-current='true']";
const REMOVED = "[data-kind='removed']";
const UNCHANGED = "[data-kind='unchanged']";

let styles: StyleDeclaration[] = [];

beforeAll(async () => {
  styles = await pageStyles();
});

interface Asked {
  file: string;
  property: string;
  media?: string;
}

/** What the last rule for one of these selectors says. They are equally strong, or ever stronger. */
function valueOf({ file, property, media = '' }: Asked, ...selectors: string[]): string {
  const rules = styles.filter(
    (one) =>
      one.file === file &&
      one.property === property &&
      one.media.join() === media &&
      one.selector.split(', ').some((selector) => selectors.includes(selector)),
  );

  return rules.at(-1)?.value ?? 'nothing';
}

const GROUND = { file: FRAME, property: '--ground' };

describe('the look of a file in a box', () => {
  it('is red with a line through its name when it was removed, also while it is open', () => {
    const name = `${REMOVED} .name`;

    expect(valueOf({ file: FILE, property: 'color' }, name)).toBe('var(--del)');
    expect(valueOf({ file: FILE, property: 'text-decoration' }, name)).toBe('line-through');
    expect(valueOf(GROUND, '.card', `.card${OPEN}`, `.card${REMOVED}`)).toBe('var(--del-bg)');
    expect(valueOf({ file: FRAME, property: 'background' }, '.card')).toBe('var(--ground)');
    expect(valueOf({ file: FRAME, property: 'background' }, `.card${OPEN}`)).toContain(
      'var(--ground)',
    );
  });

  it('is quiet with a dashed frame when its code is unchanged', () => {
    const card = ['.card', `.card${UNCHANGED}`];

    expect(valueOf({ file: FILE, property: 'color' }, `${UNCHANGED} .name`)).toBe('var(--mute)');
    expect(valueOf({ file: FRAME, property: 'border' }, ...card)).toContain(' dashed ');
    expect(valueOf(GROUND, ...card)).toBe('var(--lane)');
  });

  it('has the room at its sides that the map counts with, also beside the stripe', () => {
    const open = { file: FRAME, media: HIGH_CONTRAST };

    expect(valueOf({ file: FRAME, property: '--side' }, '.card', IN_A_BOX)).toBe(
      'var(--space-near)',
    );
    expect(valueOf({ ...open, property: 'border-left-width' }, `${IN_A_BOX}${OPEN}`)).toBe(
      'var(--stroke-stripe)',
    );
    expect(valueOf({ ...open, property: 'padding-left' }, `${IN_A_BOX}${OPEN}`)).toBe(
      'calc(var(--side) - var(--stroke-stripe))',
    );
  });
});

describe('the look of a box of files', () => {
  it('lets the pointer reach its name, which the moving map does not', () => {
    expect(valueOf({ file: BOX, property: 'pointer-events' }, '.name')).toBe('all');
  });
});

describe('the look of an opened file', () => {
  const OPENED = 'map/boxes/opened-file.module.css';

  it('lets the pointer reach its title, which the moving map does not', () => {
    expect(valueOf({ file: OPENED, property: 'pointer-events' }, '.title')).toBe('all');
  });

  it('cuts off at its edge what glows behind a card in it', () => {
    expect(valueOf({ file: OPENED, property: 'overflow' }, '.behind')).toBe('hidden');
  });

  it('gives its cards the same rules as a box gives its files', () => {
    const rulesFor = (kind: string): string[] => {
      const inside = `.box[data-kind='${kind}'] > .card`;

      return styles.flatMap(({ file, selector, media, property, value }) =>
        selector
          .split(/, (?![^(]*\))/)
          .filter((one) => file === FRAME && one.startsWith(inside))
          .map((one) => [media.join(), one.slice(inside.length), property, value].join(' | ')),
      );
    };

    expect(rulesFor('group').length).toBeGreaterThan(5);
    expect(rulesFor('file')).toEqual(rulesFor('group'));
  });
});
