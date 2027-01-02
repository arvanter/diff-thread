import {
  DOCUMENT,
  LIST,
  LIST_FILE,
  isAt,
  isInSameRule,
  measuredColors,
  placeOf,
  valuesOfTheList,
  withoutUse,
  type StyleDeclaration,
} from './page-styles.js';

const THIS_FILE = 'packages/web/test/helpers/listed-values.ts';

/** What to look in, and the names that count there, without their dashes. */
interface List {
  where: string;
  names: RegExp;
  /** Names of other lists that may stand in a sum with one of its own. */
  inSums?: RegExp;
}

function listOf(words: string): string {
  return `the ${words} in ${LIST_FILE}`;
}

const TEXT_SIZES = { where: listOf('text sizes (--text-…)'), names: /^text-/ };
const FONTS = { where: listOf('fonts (--font-…)'), names: /^font-/ };
const WEIGHTS = { where: `“Text” in ${DOCUMENT}, which has 400, 500 and 600`, names: /^$/ };
const SPACES = {
  where: listOf('spaces (--space-…)'),
  names: /^(space-|side$)/,
  inSums: /^(stroke-[\w-]+|icon-arrow|text-[\w-]+-line)$/,
};
const CORNERS = { where: listOf('corners (--corner-…)'), names: /^corner-/ };
const LINES = { where: listOf('line widths (--stroke-…)'), names: /^(stroke-|width$)/ };
const DISTANCES = {
  where: listOf('spaces (--space-…) or the line widths (--stroke-…)'),
  names: /^(space|stroke)-/,
};
const DASHES = { where: listOf('dashes (--dash-…)'), names: /^dash-/ };
const BLURS = {
  where: `${listOf('blurs (--glow-…-blur)')}, each inside blur()`,
  names: /^$/,
};
const TIMES = { where: listOf('times (--time-…) and the curve (--ease)'), names: /^(time-|ease$)/ };
const NO_COLOR = [
  ...['text', 'font', 'space', 'corner', 'stroke', 'dash', 'time', 'strength', 'press', 'icon'],
  ...['ease', 'glow', 'height', 'above-map', 'panel-width', 'side', 'width'],
];
const COLORS = {
  where: listOf('colors'),
  names: new RegExp(`^(?!(${NO_COLOR.join('|')})\\b)`),
};

/** For what is inside a text of each size: code fonts look larger. */
const CODE_INSIDE = {
  title: 'heading',
  heading: 'lead',
  lead: 'body',
  body: 'label',
  control: 'label',
  label: 'caption',
  caption: 'caption',
} as const;

const FREE_VALUES = /^(0|auto|inherit|none)$/;
const WEIGHT = /^(400|500|600)$/;
const LENGTH = /^[-+]?[.\d]|\(|^(thin|medium|thick)$/i;
const CURVE = /^(ease(-in)?(-out)?|linear|step-(start|end))$/i;
const FRAME = /^(border(-(top|right|bottom|left))?|outline)$/;
const LINE = /^(solid|dashed|dotted|double)$/;
const NAME = /^var\(--([\w-]+)\)$/;
const NAMES = /var\(--([\w-]+)\)/g;
const BLUR = /^blur\(var\(--glow-(near|far)-blur\)\)$/;
const CORNER_OF_THE_GLOW = /^calc\(var\(--corner-[\w-]+\) \+ var\(--glow-(near|far)-out\)\)$/;
const FACTOR = /(?<![\w.])(-1|2|3|0\.5) \*|\* (-1|2|3|0\.5)(?![\w.%])|\/ 2(?![\w.%])/g;
const FONT = /^(\S+) (var\(\S+\)) \/ (var\(\S+\)) (var\(\S+\))$/;

const SIZES_OF_THE_CONTENT = [
  ...['width', 'min-width', 'max-width', 'height', 'min-height', 'max-height'],
  ...[
    'top',
    'right',
    'bottom',
    'left',
    'inset',
    'flex',
    'flex-basis',
    'transform',
    'clip-path',
    'r',
  ],
  ...['z-index', 'order', 'text-indent', 'tab-size', '--height', '--above-map'],
  ...['grid-area', 'grid-column', 'grid-row', 'grid-template-columns', 'grid-template-rows'],
];

const ONLY_WORDS = [
  ...['align-items', 'align-self', 'border-collapse', 'border-style', 'box-sizing', 'color-scheme'],
  ...['contain', 'content', 'content-visibility', 'cursor', 'display', 'flex-direction'],
  ...['flex-wrap', 'forced-color-adjust', 'justify-content', 'justify-items', 'list-style'],
  ...['list-style-type'],
  ...['overflow', 'overflow-anchor', 'overflow-wrap', 'overflow-x', 'overflow-y', 'pointer-events'],
  ...['position', 'stroke-linecap', 'table-layout', 'text-align', 'text-overflow', 'touch-action'],
  ...['user-select', 'vertical-align', 'white-space', '--dashes'],
];

const EXCEPTIONS = [
  {
    selector: 'h1',
    property: 'letter-spacing',
    value: '-0.015em',
    why: 'The letters of the title stand a little closer.',
  },
  {
    selector: '.text-link, a.row .row-title, button.row .code-name',
    property: 'text-underline-offset',
    value: '3px',
    why: 'How far the line of a link is from its words.',
  },
  {
    selector: '.story-size, .story-warnings',
    property: 'padding-left',
    value: 'calc(var(--space-inside) + var(--icon-arrow) + var(--space-near) + 16px)',
    why: 'The room for the number of a story.',
  },
  {
    selector: '.card-top:has([data-is-warned])',
    property: 'padding-right',
    value: '28px',
    why: 'The room for the largest dot.',
  },
  {
    selector: '.visually-hidden',
    property: 'margin',
    value: '-1px',
    why: 'Hides words that only a screen reader needs.',
  },
  {
    selector: '.lines-other .line',
    property: 'stroke-dasharray',
    value: '2 4',
    why: 'The other links, on the map by story alone.',
  },
  {
    selector: '.pressable-line',
    property: 'stroke-width',
    value: '14',
    why: 'The area to press of a line.',
  },
  {
    selector: ".map-view[data-is-tiny='true'] .pressable-line",
    property: 'stroke-width',
    value: '32',
    why: 'The area to press of a line on a map that is zoomed far out.',
  },
  {
    selector: ".map-view[data-is-tiny='true'] .lines-to-press .pressable-line",
    property: 'stroke-width',
    value: '22',
    why: 'Less than twice the 12 between two lines that run side by side.',
  },
  {
    selector: '.map-title .note',
    property: 'line-height',
    value: '1',
    why: 'No higher than the title, so that the first mark doesn’t move the map.',
  },
  {
    selector: 'code, .source',
    property: 'line-height',
    value: '0',
    why: 'Code in a sentence takes the line of the words around it.',
  },
  {
    file: 'map/pick/moving-light.module.css',
    selector: '.glow',
    property: 'mask',
    value: 'var(--light-mask)',
    why: 'The soft band of the light, which moves over the glow.',
  },
  {
    file: 'map/pick/moving-light.module.css',
    selector: '.glow::before',
    property: 'filter',
    value: 'blur(var(--light-blur))',
    why: 'How soft the light is on the glow. The glow has other blurs.',
  },
  {
    file: 'map/pick/moving-light.module.css',
    selector: ".glow[data-on='box']::before",
    property: 'border-radius',
    value: 'calc(var(--corner-box) + var(--light-out))',
    why: 'A shape 3 larger than the pick, which nothing else has.',
  },
  {
    file: 'map/pick/moving-light.module.css',
    selector: ".glow[data-on='card']::before",
    property: 'border-radius',
    value: 'calc(var(--corner-control) + var(--light-out))',
    why: 'A shape 3 larger than the pick, which nothing else has.',
  },
  {
    file: 'map/pick/moving-light.module.css',
    selector: ".glow[data-on='square']::before",
    property: 'border-radius',
    value: 'calc(var(--corner-mark) + var(--light-out))',
    why: 'A shape 3 larger than the pick, which nothing else has.',
  },
  {
    file: 'map/pick/moving-light.module.css',
    selector: ".frame[data-on='square']",
    property: 'margin',
    value: 'calc(-1 * var(--stroke-lit))',
    why: 'The line of a picked square is around it, so its light is too.',
  },
  {
    file: 'map/pick/pointed-line.module.css',
    selector: '.band',
    property: 'stroke-width',
    value: '14',
    why: 'As wide as the area to press.',
  },
  {
    file: 'map/pick/pointed-line.module.css',
    selector: "[data-is-tiny='true'] .band",
    property: 'stroke-width',
    value: '22',
    why: 'As wide as the area to press on a map that is zoomed far out.',
  },
  {
    file: 'map/pick/pointed-line.module.css',
    selector: '.sides',
    property: 'stroke-width',
    value: 'calc(var(--line-width) + 2 * var(--space-hair) + 2 * var(--stroke-strong))',
    why: 'The line, and at each of its sides the gap and the line of the focus.',
  },
  {
    file: 'map/pick/pointed-line.module.css',
    selector: '.gap',
    property: 'stroke-width',
    value: 'calc(var(--line-width) + 2 * var(--space-hair))',
    why: 'The line, and the gap at each of its sides.',
  },
  {
    file: 'map/pick/moving-light.module.css',
    selector: '.line',
    property: 'stroke-width',
    value: 'var(--light-width)',
    why: 'As wide as the line that it runs along, which hands in the name of its width.',
  },
  {
    file: 'map/pick/moving-light.module.css',
    selector: '.dash',
    property: 'stroke-dasharray',
    value: 'var(--light-dash)',
    why: 'One light on a line, with a gap longer than that line.',
  },
  {
    file: 'map/pick/moving-light.module.css',
    selector: '.frame',
    property: 'mask',
    value: 'var(--light-mask)',
    why: 'The part of a frame on which the light is.',
  },
  {
    file: 'ui/tool.module.css',
    selector: ".button[data-is-place-kept='true']",
    property: 'visibility',
    value: 'hidden',
    why: 'Keeps the room of a button that comes with a box, so that nothing moves for it.',
  },
  {
    file: 'ui/kept-room.module.css',
    selector: '.longest',
    property: 'visibility',
    value: 'hidden',
    why: 'Keeps the room of the longest words, so that nothing beside it moves.',
  },
];

/** At its spaces, commas and slashes, but not at those inside parentheses. */
function partsOf(value: string): string[] {
  return value.match(/([^\s,/()]|\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\))+/g) ?? [];
}

function isSum(part: string, { names, inSums = /^$/ }: List): boolean {
  const used = [...part.matchAll(NAMES)].map(([, name = '']) => name);
  const rest = part.replace(NAMES, '').replace(FACTOR, '');

  return (
    used.some((name) => names.test(name)) &&
    used.every((name) => names.test(name) || inSums.test(name)) &&
    /^(calc|[\s()+-])*$/.test(rest)
  );
}

function isOnList(part: string, list: List): boolean {
  const [, name] = NAME.exec(part) ?? [];

  if (name !== undefined) {
    return list.names.test(name);
  }

  return part.startsWith('calc(')
    ? isSum(part, list)
    : FREE_VALUES.test(part) || (list === WEIGHTS && WEIGHT.test(part));
}

interface Wrong {
  /** What is wrong with a declaration, as the end of “It …”. */
  what: string;
  where: string;
}

function notOnList(parts: readonly string[], list: List): Wrong[] {
  return parts
    .filter((part) => !isOnList(part, list))
    .map((part) => ({ what: `has ${part}, which isn’t on the list`, where: list.where }));
}

function wrongColors(value: string): Wrong[] {
  return notOnList(
    partsOf(value).filter((part) => part.includes('var(')),
    COLORS,
  );
}

function isWidth(part: string): boolean {
  const [, name] = NAME.exec(part) ?? [];

  return name === undefined ? LENGTH.test(part) : !COLORS.names.test(name);
}

function wrongInLines(style: StyleDeclaration, styles: readonly StyleDeclaration[]): Wrong[] {
  const { property, value } = style;
  const parts = partsOf(value.replace(/[\w-]+-gradient\((.*)\)/gi, '$1'));
  const widths = parts.filter(isWidth);
  const hasNoWidth =
    FRAME.test(property) &&
    widths.length === 0 &&
    parts.some((part) => LINE.test(part)) &&
    !styles.some((other) => isInSameRule(other, style) && other.property === `${property}-width`);

  return hasNoWidth ? [{ what: 'has no width', where: LINES.where }] : notOnList(widths, LINES);
}

function wrongInMovement(value: string): Wrong[] {
  const parts = partsOf(value);
  const wrong = notOnList(
    parts.filter((part) => LENGTH.test(part) || CURVE.test(part)),
    TIMES,
  );
  const hasNoCurve = value
    .split(',')
    .some((one) => one.includes('var(--time-') && !one.includes('var(--ease)'));

  return wrong.length === 0 && hasNoCurve
    ? [{ what: 'has a time without var(--ease)', where: TIMES.where }]
    : wrong;
}

function sizeIn({ property, value }: StyleDeclaration): string | undefined {
  if (property === 'font-size') {
    return value;
  }

  return property === 'font' ? FONT.exec(value)?.[2] : undefined;
}

interface TextOfRule {
  size: string | undefined;
  /** Of the text size with a name, what the rule needs beside it. */
  needs: { 'line-height': string; '--text-code': string } | undefined;
  has: (property: string) => boolean;
}

function textOfRule(style: StyleDeclaration, styles: readonly StyleDeclaration[]): TextOfRule {
  const rule = styles.filter((other) => isInSameRule(other, style));
  const size = rule
    .map(sizeIn)
    .filter((one) => one !== undefined)
    .at(-1);
  const name = Object.keys(CODE_INSIDE).find((one) => size === `var(--text-${one})`);

  return {
    size,
    needs:
      name === undefined
        ? undefined
        : {
            'line-height': `var(--text-${name}-line)`,
            '--text-code': `var(--text-${CODE_INSIDE[name as keyof typeof CODE_INSIDE]})`,
          },
    has: (property) => rule.some((other) => other.property === property),
  };
}

function wrongText(style: StyleDeclaration, styles: readonly StyleDeclaration[]): Wrong[] {
  const { where } = TEXT_SIZES;
  const { size, needs, has } = textOfRule(style, styles);
  const missing = (properties: readonly (keyof NonNullable<typeof needs>)[]): Wrong[] =>
    properties
      .filter((property) => needs !== undefined && !has(property))
      .map((property) => ({ what: `needs ${property}: ${needs?.[property] ?? ''}`, where }));

  switch (style.property) {
    case 'font-size':
      return needs === undefined && !/^(0|inherit|var\(--text-code\))$/.test(style.value)
        ? [{ what: `has ${style.value}, which isn’t on the list`, where }]
        : missing(['line-height', '--text-code']);
    case 'font':
      return missing(['--text-code']);

    default: {
      const needed = needs?.[style.property as keyof typeof needs];

      return style.value === needed || style.value === 'inherit'
        ? []
        : [{ what: `has ${style.value} for a text of ${size ?? 'no size'}`, where }];
    }
  }
}

function wrongFont(style: StyleDeclaration, styles: readonly StyleDeclaration[]): Wrong[] {
  if (style.value === 'inherit') {
    return [];
  }

  const [, weight, size, line, font] = FONT.exec(style.value) ?? [];

  if (weight === undefined || size === undefined || line === undefined || font === undefined) {
    return [
      {
        what: 'isn’t a weight, a text size / its line and a font, each from its list',
        where: TEXT_SIZES.where,
      },
    ];
  }

  return [
    ...notOnList([weight], WEIGHTS),
    ...(line === size.replace(/\)$/, '-line)')
      ? notOnList([size], TEXT_SIZES)
      : [{ what: `has ${line} for a text of ${size}`, where: TEXT_SIZES.where }]),
    ...notOnList([font], FONTS),
    ...wrongText(style, styles),
  ];
}

const KINDS: {
  properties: RegExp;
  wrongIn: (style: StyleDeclaration, styles: readonly StyleDeclaration[]) => Wrong[];
}[] = [
  { properties: /^font$/, wrongIn: wrongFont },
  { properties: /^(font-size|line-height|--text-code)$/, wrongIn: wrongText },
  {
    properties: /^letter-spacing$/,
    wrongIn: ({ value }) => notOnList([value], { ...TEXT_SIZES, names: /^$/ }),
  },
  { properties: /^font-family$/, wrongIn: ({ value }) => notOnList([value], FONTS) },
  { properties: /^font-weight$/, wrongIn: ({ value }) => notOnList([value], WEIGHTS) },
  {
    properties: /^(padding|margin)(-[a-z]+)*$|^((row|column)-)?gap$|^--side$/,
    wrongIn: ({ value }) => notOnList(partsOf(value), SPACES),
  },
  {
    properties: /^border(-[a-z]+)*-radius$/,
    wrongIn: ({ value }) =>
      notOnList(
        partsOf(value).filter((part) => !CORNER_OF_THE_GLOW.test(part)),
        CORNERS,
      ),
  },
  {
    properties:
      /^((border(-(top|right|bottom|left))?|outline)-width|stroke-width|--width|text-decoration-thickness)$/,
    wrongIn: ({ value }) => notOnList(partsOf(value), LINES),
  },
  {
    properties:
      /^(border(-(top|right|bottom|left))?|outline|box-shadow|--frame|background|text-decoration)$/,
    wrongIn: wrongInLines,
  },
  {
    properties: /^(outline|text-underline)-offset$/,
    wrongIn: ({ value }) => notOnList(partsOf(value), DISTANCES),
  },
  {
    properties: /^filter$/,
    wrongIn: ({ value }) =>
      notOnList(
        partsOf(value).filter((part) => !BLUR.test(part)),
        BLURS,
      ),
  },
  { properties: /^stroke-dasharray$/, wrongIn: ({ value }) => notOnList([value], DASHES) },
  { properties: /^transition$/, wrongIn: ({ value }) => wrongInMovement(value) },
  {
    properties: /^(color|fill|stroke|--edge|--lit|--ground|(--xy-)?[a-z-]+-color)$/,
    wrongIn: ({ value }) => wrongColors(value),
  },
  { properties: /^(([a-z]+-)?opacity|--strength)$/, wrongIn: () => [] },
  {
    properties: new RegExp(`^(${[...SIZES_OF_THE_CONTENT, ...ONLY_WORDS].join('|')})$`),
    wrongIn: () => [],
  },
];

function inWords(style: StyleDeclaration): string {
  return `${placeOf(style)} ${style.selector} { ${style.property}: ${style.value} }`;
}

/** The colors and the strengths have a test of their own for what each is used for. */
export function valuesOnNoList(styles: readonly StyleDeclaration[]): string[] {
  return styles
    .filter(
      (style) => style.file !== LIST && !EXCEPTIONS.some((exception) => isAt(style, exception)),
    )
    .flatMap((style) => {
      const kind = KINDS.find(({ properties }) => properties.test(style.property));

      if (kind === undefined) {
        return [
          `${inWords(style)}: the check doesn’t know ${style.property}. Say in ${THIS_FILE} which list it belongs to.`,
        ];
      }

      return kind
        .wrongIn(style, styles)
        .map(
          ({ what, where }) =>
            `${inWords(style)} ${what}. Look in ${where}. ${DOCUMENT} says what each value is for and how to add one.`,
        );
    });
}

export function namesTheCheckDoesNotKnow(styles: readonly StyleDeclaration[]): string[] {
  const names = Object.keys(valuesOfTheList(styles));
  const colors = Object.keys(measuredColors(styles));
  const isNewSize = (name: string): boolean =>
    TEXT_SIZES.names.test(name) &&
    !/-(line|code)$/.test(name) &&
    !Object.keys(CODE_INSIDE).includes(name.replace(TEXT_SIZES.names, ''));

  return [
    ...names
      .filter(isNewSize)
      .map(
        (name) =>
          `--${name} is a text size without a size for code inside it. Give it one in CODE_INSIDE of ${THIS_FILE}.`,
      ),
    ...names
      .filter((name) => COLORS.names.test(name) && !colors.includes(name))
      .map(
        (name) =>
          `--${name} would count as a color. Say in NO_COLOR of ${THIS_FILE} that it is none.`,
      ),
  ];
}

export function exceptionsWithoutUse(styles: readonly StyleDeclaration[]): string[] {
  return withoutUse(EXCEPTIONS, styles).map(
    ({ selector, property, value }) =>
      `No style has ${selector} { ${property}: ${value} } any more. Take the exception out of ${THIS_FILE}.`,
  );
}
