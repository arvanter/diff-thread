import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { normalizePath, preprocessCSS, resolveConfig } from 'vite';

const SOURCE = path.resolve(import.meta.dirname, '../../src');
const STYLES = 'packages/web/src';

export const LIST = 'ui/values.css';
const PLACES_IN_THE_LIST = [':root', '(prefers-color-scheme: dark) :root'];
const LOCAL_NAMES = ['--frame', '--height', '--lit'];
const REACT_FLOW = '--xy-';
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
  return text.replace(/\s+/g, ' ');
}

function read(file: string, node: DeclarationNode): StyleDeclaration {
  const around = nodesAround(node);

  return {
    file,
    line: node.source?.start?.line ?? 0,
    selector: inOneLine(around.find(({ type }) => type === 'rule')?.selector),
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

function filesNamed(ending: string): string[] {
  return readdirSync(SOURCE, { recursive: true, encoding: 'utf8' })
    .map(normalizePath)
    .filter((file) => file.endsWith(ending))
    .sort((a, b) => (a < b ? -1 : 1));
}

function textOfFile(file: string): string {
  return readFileSync(path.join(SOURCE, file), 'utf8');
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

function placeOf({ file, line }: StyleDeclaration): string {
  return `${STYLES}/${file}:${String(line)}`;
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

export function namesOutsideTheList(styles: readonly StyleDeclaration[]): string[] {
  return styles
    .filter((style) => givesAName(style) && !isLocal(style.property) && style.file !== LIST)
    .map(
      (style) => `${placeOf(style)} gives ${style.property} a value. Only ${STYLES}/${LIST} may.`,
    );
}

export function namesOnlyUnderACondition(styles: readonly StyleDeclaration[]): string[] {
  const names = namesInTheList(styles);
  const always = names.filter(({ media }) => media.length === 0).map(({ property }) => property);

  return names
    .filter(({ property }) => !always.includes(property))
    .map(
      (style) =>
        `${placeOf(style)} gives ${style.property} a value for ${style.media.join(' and ')} alone.`,
    );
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
        `${placeOf(style)} gives ${style.property} another value. It may have one, and one for dark colors.`,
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
