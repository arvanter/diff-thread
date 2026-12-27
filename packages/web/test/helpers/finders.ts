import path from 'node:path';
import ts from 'typescript';
import {
  codeIn,
  filesNamed,
  isOfModule,
  type StyleDeclaration,
  textOfFile,
} from './page-styles.js';
import { lineOf, sourceOf } from './source-of.js';
import { LIST_OF_NAMES, STYLE_NAMES, type StyleNames } from './style-names.js';

const REPO_ROOT = path.resolve(import.meta.dirname, '../../../..');
const TESTS = ['packages/web/test', 'packages/cli/test'];
const HELPERS = 'packages/web/test/helpers';

const TAGS =
  'a|b|bdi|button|code|col|colgroup|details|div|g|h[1-6]|header|li|main|mark|nav|ol|p|path|section|span|summary|svg|table|tbody|td|th|thead|tr|ul';
const STYLE_IN_SELECTOR = new RegExp(
  `(?<=(?:^|[\\s=>+~,(\\])*])(?:${TAGS})?(?:[.#:][\\w-]+)*)\\.([A-Za-z_][\\w-]*)`,
  'g',
);
const STYLE_IN_CSS = /\.([A-Za-z_][\w-]*)/g;
const CLASS_ATTRIBUTE = /\[\s*@?class\b/;

const ASKS_FOR_STYLES = ['getElementsByClassName', 'toHaveClass', 'toContainClass'];
const ASKS_FOR_AN_ATTRIBUTE = ['getAttribute', 'hasAttribute', 'toHaveAttribute'];

export const ALL_STYLES = ['className', 'classList'];

type Found = { style: string } | { asks: string };

type Finder = Found & { file: string; line: number };

function namesIn(text: string, pattern: RegExp): string[] {
  return [...text.matchAll(pattern)].map(([, name = '']) => name);
}

export function isPartOfText(node: ts.Node): node is ts.LiteralLikeNode {
  return (
    ts.isStringLiteralLike(node) ||
    ts.isTemplateHead(node) ||
    ts.isTemplateMiddle(node) ||
    ts.isTemplateTail(node)
  );
}

export function stylesLookedFor(text: string): string[] {
  return namesIn(text, STYLE_IN_SELECTOR);
}

function foundInText(text: string): Found[] {
  return [
    ...stylesLookedFor(text).map((style) => ({ style })),
    ...(CLASS_ATTRIBUTE.test(text) ? [{ asks: 'a selector for a class' }] : []),
  ];
}

function isAskedForStyles({ parent }: ts.PropertyAccessExpression, name: string): boolean {
  return (
    ASKS_FOR_STYLES.includes(name) ||
    (ASKS_FOR_AN_ATTRIBUTE.includes(name) &&
      ts.isCallExpression(parent) &&
      parent.arguments.some((each) => ts.isStringLiteralLike(each) && each.text === 'class'))
  );
}

function foundAt(node: ts.Node): Found[] {
  if (isPartOfText(node)) {
    return foundInText(node.text);
  }

  if (ts.isBindingElement(node)) {
    const name = (node.propertyName ?? node.name).getText();

    return ALL_STYLES.includes(name) ? [{ asks: name }] : [];
  }

  if (!ts.isPropertyAccessExpression(node)) {
    return [];
  }

  const { text } = node.name;

  return ALL_STYLES.includes(text) || isAskedForStyles(node, text) ? [{ asks: text }] : [];
}

function findersIn(file: string, text: string): Finder[] {
  const finders: Finder[] = [];

  const visit = (node: ts.Node): void => {
    for (const found of foundAt(node)) {
      const place = ts.isPropertyAccessExpression(node) ? node.name : node;

      finders.push({ ...found, file, line: lineOf(place) });
    }

    ts.forEachChild(node, visit);
  };

  visit(sourceOf(file, text));

  return finders;
}

/** By file, from the root of the repo. */
export function testCode(): Record<string, string> {
  return Object.fromEntries(
    TESTS.flatMap((folder) =>
      Object.entries(codeIn(path.join(REPO_ROOT, folder))).map(([file, text]) => [
        `${folder}/${file}`,
        text,
      ]),
    ),
  );
}

export function namesOfStyles(styles: readonly StyleDeclaration[]): Set<string> {
  return new Set(styles.flatMap(({ selector }) => namesIn(selector, STYLE_IN_CSS)));
}

/** Without those in a CSS Module, which get another name in the built page. */
export function keptByTheBuild(styles: readonly StyleDeclaration[]): Set<string> {
  return namesOfStyles(styles.filter((style) => !isOfModule(style)));
}

function namesInStyleFiles(): Set<string> {
  return new Set(filesNamed('.css').flatMap((file) => namesIn(textOfFile(file), STYLE_IN_CSS)));
}

function isNamed(name: string, pattern: string): boolean {
  return pattern.endsWith('*') ? name.startsWith(pattern.slice(0, -1)) : name === pattern;
}

interface Tests {
  code: Readonly<Record<string, string>>;
  styles: ReadonlySet<string>;
}

export function foundByStyle(
  { code, styles }: Tests,
  { ofOnePlace, allowed, filesAboutStyles, asked }: StyleNames = STYLE_NAMES,
): string[] {
  const mayStay = [...ofOnePlace, ...allowed.map(({ name }) => name)];
  const isWrong = (finder: Finder): boolean =>
    'style' in finder
      ? styles.has(finder.style) && !mayStay.some((each) => isNamed(finder.style, each))
      : !asked.some(({ file, asks }) => file === finder.file && asks === finder.asks);

  return Object.entries(code)
    .filter(([file]) => !filesAboutStyles.some((each) => each.file === file))
    .flatMap(([file, text]) => findersIn(file, text))
    .filter(isWrong)
    .map((finder) => {
      const what =
        'style' in finder
          ? `looks for the style “${finder.style}”`
          : `asks for styles with ${finder.asks}`;

      return `${finder.file}:${String(finder.line)} ${what}. Find a part by its role, its name, its words or a data attribute: ${HELPERS}/parts.ts has those that the page shares.`;
    });
}

export function withoutUse(
  { code, styles }: Tests,
  { ofOnePlace, allowed, filesAboutStyles, asked }: StyleNames = STYLE_NAMES,
): string[] {
  const all = Object.entries(code).flatMap(([file, text]) => findersIn(file, text));
  const isAboutStyles = ({ file }: Finder): boolean =>
    filesAboutStyles.some((each) => each.file === file);
  const names = all.flatMap((each) =>
    'style' in each && !isAboutStyles(each) ? [each.style] : [],
  );
  const isUsed = (pattern: string): boolean => names.some((name) => isNamed(name, pattern));
  const written = namesInStyleFiles();
  const needList = all.filter(
    (each) => 'asks' in each || styles.has(each.style) || written.has(each.style),
  );

  return [
    ...ofOnePlace.filter((name) => !isUsed(name) || !styles.has(name)),
    ...allowed.map(({ name }) => name).filter((pattern) => !isUsed(pattern)),
    ...filesAboutStyles
      .map(({ file }) => file)
      .filter((file) => !needList.some((each) => each.file === file)),
    ...asked
      .filter(
        (one) =>
          !all.some((each) => each.file === one.file && 'asks' in each && each.asks === one.asks),
      )
      .map(({ file, asks }) => `${asks} in ${file}`),
  ].map((entry) => `No test needs ${entry} any more. Take it out of ${LIST_OF_NAMES}.`);
}
