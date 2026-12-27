import { FILLED, MARKS, WORDS } from './contrast.js';
import {
  HIGH_CONTRAST,
  LIST,
  LIST_FILE,
  isInSameRule,
  measuredColors,
  placeOf,
  strengthsOfTheList,
  SYSTEM_COLORS,
  type StyleDeclaration,
} from './page-styles.js';

const COLOR_FUNCTION = /^((rgb|hsl)a?|hwb|(ok)?(lab|lch)|color(-mix)?|light-dark)\($/i;
const FREE = ['transparent', 'currentcolor', 'none', 'inherit'];
const FREE_WITHOUT_A_JOB = [...FREE, 'initial', 'unset', 'revert', 'revert-layer'];
const FREE_IN_HIGH_CONTRAST = [...SYSTEM_COLORS, 'HighlightText'];
const STRENGTH = /^(0|1|var\(--strength(-[\w-]+)?\))$/;

/** Six digits, or a name of the list. */
const MEASURABLE = /^(#[\da-f]{6}|var\(--[\w-]+\))$/i;

const LINES = [...MARKS, 'line'];

function named(names: readonly string[]): string {
  return names.map((name) => `--${name}`).join(', ');
}

const THESE = `${LIST_FILE} has these:`;
const FILLED_NAMES = named(FILLED).replace(/, (?=[^,]*$)/, ' or ');

const JOBS = [
  {
    properties: /^color$/,
    colors: WORDS,
    words: `for words. For them ${THESE} ${named(WORDS)}, and --bg where the same rule fills the ground with ${FILLED_NAMES}.`,
  },
  {
    properties: /(^|-)(background(-color|-image)?|fill)$|^--ground$/,
    colors: undefined,
    words: `for a ground. For it ${LIST_FILE} has all of its colors.`,
  },
  {
    properties: /(^|-)(border|outline|box-shadow|stroke|text-decoration)(-|$)|^--(edge|lit|frame)$/,
    colors: LINES,
    words: `for a frame or a line. For them ${THESE} ${named(LINES)}.`,
  },
];

type Job = (typeof JOBS)[number];

const THIS_FILE = 'packages/web/test/helpers/color-jobs.ts';

const EXCEPTIONS = [
  {
    file: 'map/pick/pointed-line.module.css',
    selector: '.gap',
    property: 'stroke',
    value: 'var(--bg)',
    why: 'The gap between a line and its focus. It lies over the wider line of the focus, on the ground of the map.',
  },
];

type Exception = (typeof EXCEPTIONS)[number];

function isAt(style: StyleDeclaration, exception: Exception): boolean {
  return (['file', 'selector', 'property', 'value'] as const).every(
    (part) => style[part] === exception[part],
  );
}

function fillsItsGround(style: StyleDeclaration, styles: readonly StyleDeclaration[]): boolean {
  return styles.some(
    (other) =>
      isInSameRule(other, style) &&
      other.property === 'background' &&
      FILLED.some((name) => other.value === `var(--${name})`),
  );
}

function isColor(word: string): boolean {
  const { style } = document.createElement('span');

  style.color = word;

  return style.color !== '';
}

function isWrittenOut(part: string, job: Job | undefined, { media }: StyleDeclaration): boolean {
  if (part.endsWith('(')) {
    return COLOR_FUNCTION.test(part);
  }

  const free = job === undefined ? FREE_WITHOUT_A_JOB : FREE;
  const isOfTheSystem = media.includes(HIGH_CONTRAST) && FREE_IN_HIGH_CONTRAST.includes(part);

  return isColor(part) && !free.includes(part.toLowerCase()) && !isOfTheSystem;
}

export function colorsThatCannotBeMeasured(styles: readonly StyleDeclaration[]): string[] {
  return styles
    .filter(
      ({ file, media, property, value }) =>
        file === LIST &&
        property.startsWith('--') &&
        !media.includes(HIGH_CONTRAST) &&
        !MEASURABLE.test(value) &&
        (COLOR_FUNCTION.test(value.replace(/\(.*$/, '(')) || isColor(value)),
    )
    .map(
      (style) =>
        `${placeOf(style)} has ${style.value} for ${style.property}. Only a color like #16202a can be measured.`,
    );
}

export function colorsInTheWrongJob(styles: readonly StyleDeclaration[]): string[] {
  const measured = measuredColors(styles);

  const isNameInTheWrongJob = (
    name: string,
    job: Job | undefined,
    style: StyleDeclaration,
  ): boolean => {
    const color = measured[name];

    if (color === undefined || (job !== undefined && (job.colors ?? [color]).includes(color))) {
      return false;
    }

    const isOnFilledGround =
      style.property === 'color' && color === 'bg' && fillsItsGround(style, styles);
    const isRingInAFrame = style.property === '--frame' && color === 'lane';

    return !isOnFilledGround && !isRingInAFrame;
  };

  const wrongColors = (style: StyleDeclaration): string[] => {
    const job = JOBS.find(({ properties }) => properties.test(style.property));
    const words = job?.words ?? `for ${style.property}. No color was measured for that.`;

    return (style.value.match(/[#\w-]+\(?/g) ?? [])
      .filter((part) =>
        part.startsWith('--')
          ? isNameInTheWrongJob(part.slice(2), job, style)
          : isWrittenOut(part, job, style),
      )
      .map((part) => `${placeOf(style)} has ${part.replace('(', '()')} ${words}`);
  };

  const strengths = named(strengthsOfTheList(styles).map((name) => `strength-${name}`));

  return styles
    .filter(
      (style) => style.file !== LIST && !EXCEPTIONS.some((exception) => isAt(style, exception)),
    )
    .flatMap((style) => {
      if (!/(opacity|^--strength)$/.test(style.property)) {
        return wrongColors(style);
      }

      return STRENGTH.test(style.value)
        ? []
        : [
            `${placeOf(style)} has ${style.value} for a strength. For it ${THESE} ${strengths}, and 0 and 1 need no name.`,
          ];
    });
}

export function colorExceptionsWithoutUse(styles: readonly StyleDeclaration[]): string[] {
  return EXCEPTIONS.filter((exception) => !styles.some((style) => isAt(style, exception))).map(
    ({ file, selector, property, value }) =>
      `packages/web/src/${file} has no ${selector} { ${property}: ${value} } any more. Take the exception out of ${THIS_FILE}.`,
  );
}
