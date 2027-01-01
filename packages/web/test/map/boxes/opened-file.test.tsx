import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import type { ComponentProps } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { CardButton } from '../../../src/map/boxes/card-button.js';
import { labelInBox } from '../../../src/map/boxes/card-in-box.js';
import { fileNames } from '../../../src/map/boxes/file-names.js';
import { fileLabel } from '../../../src/map/boxes/group-text.js';
import type { PlacedFile } from '../../../src/map/boxes/group-layout.js';
import { openedBox } from '../../../src/map/boxes/opened-box.js';
import { OpenedFile } from '../../../src/map/boxes/opened-file.js';
import { CardMode } from '../../../src/map/card-text.js';
import { cardLinks, userCounts } from '../../../src/model/card-links.js';
import { fileGroups } from '../../../src/model/file-groups.js';
import { LinkWay } from '../../../src/model/link-way.js';
import { FrameState, PLAIN, type FrameLook } from '../../../src/ui/frame.js';
import { openedFile } from '../../helpers/card-in-a-file.js';
import { found } from '../../helpers/found.js';
import { HIDDEN_TEXT } from '../../helpers/hidden-text.js';
import { mapByFolderChange } from '../../helpers/map-by-folder-change.js';
import { SHARED_PARTS } from '../../helpers/parts.js';

afterEach(cleanup);

const NOTHING = (): void => undefined;
const { compact, detailed } = CardMode;

type FileProps = Partial<Omit<ComponentProps<typeof OpenedFile>, 'file'>>;

function renderFile(file: PlacedFile = openedFile(), props: FileProps = {}): HTMLElement {
  render(
    <OpenedFile
      id="the-file"
      file={file}
      mode={compact}
      reviewed={{ count: 0, all: 0 }}
      checkBox={null}
      onPress={NOTHING}
      onFocus={NOTHING}
      {...props}
    >
      {file.cards?.map((card, index) => (
        <CardButton
          key={card.content.card.order}
          id={`card-${String(index)}`}
          card={card}
          mode={compact}
          isOpen={false}
          onPress={NOTHING}
          onFocus={NOTHING}
        />
      ))}
    </OpenedFile>,
  );

  return screen.getByRole('group');
}

const titleOf = (file: HTMLElement): HTMLElement => found(within(file).getAllByRole('button')[0]);

const EACH_LOOK: { what: string; look: FrameLook }[] = [
  { what: 'nothing is picked', look: PLAIN },
  { what: 'picked', look: { state: FrameState.picked } },
  { what: 'around the pick', look: { state: FrameState.around } },
  { what: 'uses the pick', look: { state: FrameState.lit, way: LinkWay.in, steps: 1 } },
  { what: 'further on', look: { state: FrameState.lit, way: LinkWay.both, steps: 2 } },
  { what: 'at a picked line', look: { state: FrameState.end } },
  { what: 'dimmed', look: { state: FrameState.dimmed } },
];

describe('an opened file', () => {
  it('has its title before its cards, for the eye and for Tab', () => {
    const file = renderFile();
    const buttons = within(file).getAllByRole('button');

    expect(buttons.map(({ id }) => id)).toEqual(['the-file', 'card-0', 'card-1']);
    expect(buttons.every(({ tabIndex }) => tabIndex === 0)).toBe(true);
    expect(file.textContent).toBe('pay.ts2sendlog');
  });

  it('has a ring for a warning, however many there are, and in both kinds of cards', () => {
    expect(renderFile().querySelector(SHARED_PARTS.ring)).toBeNull();

    for (const mode of [compact, detailed]) {
      cleanup();

      const file = renderFile(openedFile({ cardsWithWarning: 2 }), { mode });

      expect(file.querySelectorAll(SHARED_PARTS.ring)).toHaveLength(1);
      expect(file.textContent).toBe('pay.ts2sendlog');
    }
  });

  it('is in its place, and what glows in it lies under its cards', () => {
    const at = { ...openedFile(), x: 12, y: 46, width: 200, height: 100 };
    const file = renderFile(at, { behind: <i>glow</i> });
    const { left, top, width, height } = file.style;

    expect([left, top, width, height]).toEqual(['11px', '45px', '200px', '100px']);
    expect(file.firstElementChild?.textContent).toBe('glow');
    expect(file.firstElementChild?.getAttribute('aria-hidden')).toBe('true');
  });

  it('says that it is a file, so that nobody takes it for a box of files', () => {
    const file = renderFile();

    expect(file.getAttribute('aria-label')).toBe('File src/pay.ts');
    expect(file.dataset.kind).toBe('file');
    expect(file.id).toBe('');
    expect(document.querySelector(SHARED_PARTS.group)).toBeNull();
    expect(document.querySelector(SHARED_PARTS.boxTitle)).toBeNull();
    expect(document.querySelectorAll(SHARED_PARTS.card)).toHaveLength(2);
  });

  it.each([
    { holds: 'removed', about: { isRemoved: true } },
    { holds: 'unchanged', about: { isUnchanged: true } },
    { holds: 'changed', about: {} },
  ])('says what its code is: $holds', ({ holds, about }) => {
    expect(renderFile(openedFile(about)).dataset.holds).toBe(holds);
  });

  it('calls once for a press on its title, a double press too, and for the focus', () => {
    const [onPress, onFocus] = [vi.fn(), vi.fn()];
    const file = openedFile();
    const title = titleOf(renderFile(file, { onPress, onFocus }));

    fireEvent.click(title, { detail: 1 });
    fireEvent.click(title, { detail: 2 });
    expect(onPress.mock.calls).toEqual([[file.file]]);

    fireEvent.focus(title);
    expect(onFocus.mock.calls).toEqual([[file.file, title]]);
  });
});

describe('the title of an opened file', () => {
  it.each(EACH_LOOK)('says all that the closed file says: $what', ({ look }) => {
    for (const mode of [compact, detailed]) {
      for (const about of [{}, { isRemoved: true, cardsWithWarning: 1 }, { isUnchanged: true }]) {
        cleanup();

        const file = openedFile(about);
        const label = titleOf(renderFile(file, { mode, look })).getAttribute('aria-label');

        expect(label).toBe(fileLabel(file.file, { mode, look }));
      }
    }
  });

  it('has the whole path, with characters that can’t be seen written out', () => {
    const paths = HIDDEN_TEXT.map(({ text }) => {
      const file = renderFile(openedFile({ path: `src/${text}.ts` }));
      const names = [file.getAttribute('aria-label'), within(file).getByTitle(/^src/u).title];

      cleanup();

      return names;
    });

    expect(paths).toEqual(
      HIDDEN_TEXT.map(({ shown }) => [`File src/${shown}.ts`, `src/${shown}.ts`]),
    );
  });
});

describe('the names of all files and cards of a big change', () => {
  it.each([compact, detailed])('are each another, for a screen reader: %s', (mode) => {
    const { codes, connections } = mapByFolderChange();
    const links = cardLinks(codes, connections);
    const groups = fileGroups(codes, links);
    const usersOf = userCounts(links);
    const nameOf = fileNames(groups.flatMap(({ files }) => files.map(({ path }) => path)));
    const names = groups.flatMap((group) =>
      openedBox(group, { links, nameOf, usersOf })(mode).files.flatMap(({ file, cards = [] }) => [
        fileLabel(file, { mode, look: PLAIN }),
        ...cards.map(({ content }) => labelInBox(content, mode, PLAIN)),
      ]),
    );

    expect(names.length).toBeGreaterThan(300);
    expect(new Set(names).size).toBe(names.length);
  });
});
