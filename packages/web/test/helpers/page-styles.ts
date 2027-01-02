import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { normalizePath, preprocessCSS, resolveConfig } from 'vite';

const SOURCE = path.resolve(import.meta.dirname, '../../src');

export const STYLES = 'packages/web/src';
export const MODULE = '.module.css';

export const LIST = 'ui/values.css';
export const LIST_FILE = `${STYLES}/${LIST}`;
export const DOCUMENT = 'docs/designs/design-system.md';
export const DARK_COLORS = '(prefers-color-scheme: dark)';
export const HIGH_CONTRAST = '(forced-colors: active)';
export const SYSTEM_COLORS = ['Canvas', 'CanvasText', 'GrayText', 'Highlight'] as const;
const ALWAYS = ':root';
const WHERE_SYSTEM_IS_DARK = `${DARK_COLORS} :root:where(:not([data-theme='light']))`;
const WHERE_DARK_IS_CHOSEN = ":root:where([data-theme='dark'])";
const PLACES_IN_THE_LIST = [
  ALWAYS,
  WHERE_SYSTEM_IS_DARK,
  WHERE_DARK_IS_CHOSEN,
  `${HIGH_CONTRAST} :root`,
];
const LOCAL_NAMES = [
  ...['--above-map', '--frame', '--ground', '--height', '--lit', '--side', '--text-code'],
  ...['--dashes', '--edge', '--strength', '--width'],
];
const REACT_FLOW = '--xy-';
const STRENGTH = 'strength-';
const NOT_A_CSS_MODULE = 'styles.css';

export interface StyleDeclaration {
  /** From `src/`, with forward slashes on every OS. */
  file: string;
  line: number;
  selector: string;
  property: string;
  value: string;
  /** The conditions of the `@media` blocks around it, the innermost first. */
  media: string[];
}

interface StyleNode {
  type: string;
  selector?: string;
  name?: string;
  params?: string;
  parent?: StyleNode | undefined;
}

interface DeclarationNode extends StyleNode {
  prop: string;
  value: string;
  source?: { start?: { line: number } | undefined } | undefined;
}

function nodesAround({ parent }: StyleNode): StyleNode[] {
  return parent === undefined ? [] : [parent, ...nodesAround(parent)];
}

function inOneLine(text = ''): string {
  return text.replace(/\s+/g, ' ').trim();
}

function read(file: string, node: DeclarationNode): StyleDeclaration {
  const around = nodesAround(node);
  const [rule, outer] = around.filter(({ type }) => type === 'rule');
  const line = node.source?.start?.line ?? 0;

  if (outer !== undefined) {
    throw new Error(
      `${placeOf({ file, line })} stands in a rule inside another one. Write that rule out below it.`,
    );
  }

  return {
    file,
    line,
    selector: inOneLine(rule?.selector),
    property: node.prop,
    value: inOneLine(node.value),
    media: around.filter(({ name }) => name === 'media').map(({ params }) => inOneLine(params)),
  };
}

/** Reads a style as it is written: the classes of a CSS Module keep their names. */
export async function declarationsIn(file: string, css: string): Promise<StyleDeclaration[]> {
  const declarations: StyleDeclaration[] = [];
  const reader = {
    postcssPlugin: 'read-declarations',
    Once: (root: { walkDecls: (each: (node: DeclarationNode) => void) => void }): void => {
      root.walkDecls((node) => {
        declarations.push(read(file, node));
      });
    },
  };
  const config = await resolveConfig(
    {
      root: SOURCE,
      configFile: false,
      logLevel: 'silent',
      css: { postcss: { plugins: [reader] } },
    },
    'build',
  );

  await preprocessCSS(css, path.join(SOURCE, path.dirname(file), NOT_A_CSS_MODULE), config);

  return declarations;
}

export function filesNamed(ending: string, folder = SOURCE): string[] {
  return readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .map(normalizePath)
    .filter((file) => file.endsWith(ending))
    .sort((a, b) => (a < b ? -1 : 1));
}

export function textOfFile(file: string): string {
  return readFileSync(path.join(SOURCE, file), 'utf8');
}

/** By file, from the folder. */
export function codeIn(folder: string): Record<string, string> {
  const files = [...filesNamed('.ts', folder), ...filesNamed('.tsx', folder)];

  return Object.fromEntries(
    files.map((file) => [file, readFileSync(path.join(folder, file), 'utf8')]),
  );
}

export function pageCode(): Record<string, string> {
  return codeIn(SOURCE);
}

export async function pageStyles(): Promise<StyleDeclaration[]> {
  const files = filesNamed('.css');

  return (await Promise.all(files.map((file) => declarationsIn(file, textOfFile(file))))).flat();
}

/** The names that a component gives a value in its `style`. */
export function namesOfComponents(): string[] {
  return filesNamed('.tsx').flatMap((file) =>
    [...textOfFile(file).matchAll(/'(--[\w-]+)':/g)].map(([, name = '']) => name),
  );
}

export function placeOf({ file, line }: Pick<StyleDeclaration, 'file' | 'line'>): string {
  return `${STYLES}/${file}:${String(line)}`;
}

export function isOfModule({ file }: Pick<StyleDeclaration, 'file'>): boolean {
  return file.endsWith(MODULE);
}

export interface StyleException {
  /** Absent where it holds for each file. */
  file?: string | undefined;
  selector: string;
  property: string;
  value: string;
}

export function isAt(
  { file, selector, property, value }: StyleDeclaration,
  exception: StyleException,
): boolean {
  return (
    (exception.file === undefined || file === exception.file) &&
    selector === exception.selector &&
    property === exception.property &&
    value === exception.value
  );
}

export function withoutUse<Each extends StyleException>(
  exceptions: readonly Each[],
  styles: readonly StyleDeclaration[],
): Each[] {
  return exceptions.filter((exception) => !styles.some((style) => isAt(style, exception)));
}

export function isInSameRule(one: StyleDeclaration, other: StyleDeclaration): boolean {
  return (
    one.file === other.file &&
    one.selector === other.selector &&
    one.media.join() === other.media.join()
  );
}

function givesAName({ property }: StyleDeclaration): boolean {
  return property.startsWith('--');
}

function isLocal(name: string): boolean {
  return LOCAL_NAMES.includes(name) || name.startsWith(REACT_FLOW);
}

function namesInTheList(styles: readonly StyleDeclaration[]): StyleDeclaration[] {
  return styles.filter((style) => givesAName(style) && style.file === LIST);
}

function whereItCounts({ media, selector }: StyleDeclaration): string {
  return [...media, selector].join(' ');
}

/** By name, without the dashes; those of a condition count over the others, as in the browser. */
export function valuesOfTheList(
  styles: readonly StyleDeclaration[],
  condition?: string,
): Record<string, string> {
  const given = Object.fromEntries(
    namesInTheList(styles)
      .filter((style) => whereItCounts(style) !== WHERE_DARK_IS_CHOSEN)
      .filter(({ media }) => media.every((each) => each === condition))
      .map(({ property, value }) => [property.slice(2), value]),
  );

  return Object.fromEntries(
    Object.entries(given).map(([name, value]) => [
      name,
      value.replace(/^var\(--([\w-]+)\)$/, (_, other: string) => given[other] ?? ''),
    ]),
  );
}

/** Without the names that only point to another color, in light and in dark. */
export function colorsOfTheList(styles: readonly StyleDeclaration[]): string[] {
  const colors = namesInTheList(styles).filter(({ value }) => value.startsWith('#'));

  return [...new Set(colors.map(({ property }) => property.slice(2)))];
}

/** By name what each color was measured as: itself, or the one that it points to. */
export function measuredColors(styles: readonly StyleDeclaration[]): Record<string, string> {
  const measured: Record<string, string> = {};

  for (const color of colorsOfTheList(styles)) {
    measured[color] = color;

    for (const { property, value } of namesInTheList(styles)) {
      if (value === `var(--${color})`) {
        measured[property.slice(2)] = color;
      }
    }
  }

  return measured;
}

export function strengthsOfTheList(styles: readonly StyleDeclaration[]): string[] {
  return Object.keys(valuesOfTheList(styles)).flatMap((name) =>
    name.startsWith(STRENGTH) ? [name.slice(STRENGTH.length)] : [],
  );
}

export function colorsNotOfTheSystem(styles: readonly StyleDeclaration[]): string[] {
  const values = valuesOfTheList(styles, HIGH_CONTRAST);

  return colorsOfTheList(styles)
    .filter((name) => !SYSTEM_COLORS.some((color) => color === values[name]))
    .map(
      (name) =>
        `--${name} is ${values[name] ?? ''} in high contrast. In ${LIST_FILE} it needs one of these there: ${SYSTEM_COLORS.join(', ')}.`,
    );
}

export function namesOutsideTheList(styles: readonly StyleDeclaration[]): string[] {
  return styles
    .filter((style) => givesAName(style) && !isLocal(style.property) && style.file !== LIST)
    .map((style) => `${placeOf(style)} gives ${style.property} a value. Only ${LIST_FILE} may.`);
}

export function namesOnlyUnderACondition(styles: readonly StyleDeclaration[]): string[] {
  const names = namesInTheList(styles);
  const always = names
    .filter((style) => whereItCounts(style) === ALWAYS)
    .map(({ property }) => property);

  return names
    .filter(({ property }) => !always.includes(property))
    .map(
      (style) =>
        `${placeOf(style)} gives ${style.property} a value for ${style.media.join(' and ')} alone.`,
    );
}

/** The dark colors stand there twice, as no style can share them between a condition and a choice. */
export function differencesInDark(styles: readonly StyleDeclaration[]): string[] {
  const valuesWhere = (place: string): Map<string, string> =>
    new Map(
      namesInTheList(styles)
        .filter((style) => whereItCounts(style) === place)
        .map(({ property, value }) => [property, value]),
    );
  const [ofSystem, chosen] = [WHERE_SYSTEM_IS_DARK, WHERE_DARK_IS_CHOSEN].map(valuesWhere);
  const names = [...new Set([...(ofSystem?.keys() ?? []), ...(chosen?.keys() ?? [])])].sort(
    (one, other) => (one < other ? -1 : 1),
  );

  return names
    .filter((name) => ofSystem?.get(name) !== chosen?.get(name))
    .map(
      (name) =>
        `${name} is ${ofSystem?.get(name) ?? 'missing'} where the system is dark, and ${chosen?.get(name) ?? 'missing'} where the reviewer chose dark.`,
    );
}

function howManyFor({ media }: StyleDeclaration): string {
  return media.includes(HIGH_CONTRAST)
    ? 'one for high contrast colors'
    : 'one, and one for dark colors';
}

export function namesWithAnotherValue(styles: readonly StyleDeclaration[]): string[] {
  const names = namesInTheList(styles);
  const isExtra = (style: StyleDeclaration, index: number): boolean =>
    !PLACES_IN_THE_LIST.includes(whereItCounts(style)) ||
    names
      .slice(0, index)
      .some(
        (other) =>
          other.property === style.property && whereItCounts(other) === whereItCounts(style),
      );

  return names
    .filter(isExtra)
    .map(
      (style) =>
        `${placeOf(style)} gives ${style.property} another value. It may have ${howManyFor(style)}.`,
    );
}

export function namesWithoutAValue(
  styles: readonly StyleDeclaration[],
  ofComponents: readonly string[],
): string[] {
  const given = new Set([
    ...styles.filter(givesAName).map(({ property }) => property),
    ...ofComponents,
  ]);

  return styles.flatMap((style) =>
    [...style.value.matchAll(/var\(\s*([^\s,)]+)/gi)]
      .map(([, name = '']) => name)
      .filter((name) => !given.has(name))
      .map((name) => `${placeOf(style)} uses ${name}, which has no value.`),
  );
}
