import path from 'node:path';
import ts from 'typescript';
import { ALL_STYLES, isPartOfText, namesOfStyles, stylesLookedFor } from './finders.js';
import { MODULE, STYLES, isOfModule, placeOf, type StyleDeclaration } from './page-styles.js';
import { lineOf, sourceOf } from './source-of.js';
import { LIST_OF_NAMES, STYLE_EXCEPTIONS, type StyleExceptions } from './style-names.js';

const [CLASS_NAME] = ALL_STYLES;
const GAP = '\0';
const STEP_OF_A_MOVEMENT = /^(?:from|to|[\d.]+%)$/;

interface Place {
  file: string;
  line: number;
}

type Name = Place & { name: string };

type Code = Place & { code: string };

interface StylesOfCode {
  ofThePage: Name[];
  ofItsModule: Name[];
  /** With a gap for what is worked out while the page runs. */
  putTogether: (Name & Code)[];
  notWrittenOut: Code[];
  /** With the file that has the component. */
  toComponents: (Code & { of: string })[];
  /** The files of modules that aren't beside the code, or that it passes on. */
  ofOthers: Name[];
  notLast: Place[];
  lookedFor: Name[];
}

function moduleOf(file: string): string {
  return file.replace(/\.tsx?$/, MODULE);
}

function componentOf(module: string): string {
  return module.replace(MODULE, '.tsx');
}

function isPathOfModule(node: ts.Node): node is ts.StringLiteralLike {
  return ts.isStringLiteralLike(node) && node.text.includes(MODULE);
}

function wordsOf(text: string): string[] {
  return text.split(/\s+/).filter((word) => word !== '');
}

function codeOf(node: ts.Node): string {
  return node.getText().replace(/\s+/g, ' ').replace(/;$/, '');
}

function keyOf({ name }: ts.JsxAttribute | ts.PropertyAssignment | ts.BindingElement): string {
  return ts.isStringLiteral(name) ? name.text : name.getText();
}

function isNameOf(node: ts.Node, parent: ts.Node): boolean {
  return (ts.isJsxAttribute(parent) || ts.isPropertyAssignment(parent)) && parent.name === node;
}

function isValueOf(node: ts.Node, parent: ts.Node): boolean {
  return ts.isJsxExpression(parent) || (ts.isPropertyAssignment(parent) && parent.name !== node);
}

function importsOf(source: ts.SourceFile): ts.ImportDeclaration[] {
  return source.statements.filter(ts.isImportDeclaration);
}

function nameOfModule(source: ts.SourceFile): string | undefined {
  return importsOf(source).find(({ moduleSpecifier }) => isPathOfModule(moduleSpecifier))
    ?.importClause?.name?.text;
}

function fileOfComponent(file: string, tag: ts.Node): string {
  const found = importsOf(tag.getSourceFile()).find(({ importClause }) =>
    importClause?.getText().split(/\W+/).includes(tag.getText()),
  );

  return found === undefined
    ? file
    : path.posix
        .join(path.posix.dirname(file), found.moduleSpecifier.getText().slice(1, -1))
        .replace(/\.js$/, '.tsx');
}

function takenBy({ parent }: ts.Identifier): string | undefined {
  if (ts.isPropertyAccessExpression(parent)) {
    return parent.name.text;
  }

  return ts.isElementAccessExpression(parent) && ts.isStringLiteral(parent.argumentExpression)
    ? parent.argumentExpression.text
    : undefined;
}

function stylesIn(file: string, text: string): StylesOfCode {
  const found: StylesOfCode = {
    ofThePage: [],
    ofItsModule: [],
    putTogether: [],
    notWrittenOut: [],
    toComponents: [],
    ofOthers: [],
    notLast: [],
    lookedFor: [],
  };
  const source = sourceOf(file, text);
  const module = nameOfModule(source);

  const at = (node: ts.Node): Place => ({ file, line: lineOf(node) });

  const refuse = (node: ts.Node): void => {
    found.notWrittenOut.push({ ...at(node), code: codeOf(node) });
  };

  const readTemplate = (node: ts.TemplateExpression): void => {
    const texts = [node.head, ...node.templateSpans.map(({ literal }) => literal)];

    for (const name of wordsOf(texts.map((each) => each.text).join(GAP))) {
      if (name.includes(GAP)) {
        found.putTogether.push({ ...at(node), name, code: codeOf(node) });
      } else {
        found.ofThePage.push({ ...at(node), name });
      }
    }
  };

  const isTakenFromModule = (node: ts.Node): boolean =>
    (ts.isPropertyAccessExpression(node) || ts.isElementAccessExpression(node)) &&
    node.expression.getText() === module;

  const readValue = (node: ts.Node | undefined): void => {
    if (node === undefined || isTakenFromModule(node) || node.getText() === 'undefined') {
      return;
    }

    if (ts.isStringLiteralLike(node)) {
      found.ofThePage.push(...wordsOf(node.text).map((name) => ({ ...at(node), name })));
    } else if (ts.isConditionalExpression(node)) {
      readValue(node.whenTrue);
      readValue(node.whenFalse);
    } else if (ts.isJsxExpression(node) || ts.isParenthesizedExpression(node)) {
      readValue(node.expression);
    } else if (ts.isTemplateExpression(node)) {
      readTemplate(node);
    } else {
      refuse(node);
    }
  };

  const readIdentifier = (node: ts.Identifier): void => {
    const { parent } = node;

    if (node.text === module && !ts.isImportClause(parent)) {
      const name = takenBy(node);

      if (name === undefined) {
        refuse(parent);
      } else {
        found.ofItsModule.push({ ...at(node), name });
      }
    } else if (
      ALL_STYLES.includes(node.text) &&
      !isNameOf(node, parent) &&
      !isValueOf(node, parent)
    ) {
      refuse(parent);
    }
  };

  const readPathOfModule = (node: ts.StringLiteralLike): void => {
    const name = path.posix.join(path.posix.dirname(file), node.text);

    if (!ts.isImportDeclaration(node.parent) || name !== moduleOf(file)) {
      found.ofOthers.push({ ...at(node), name });
    } else if (node.parent !== importsOf(source).at(-1)) {
      found.notLast.push(at(node));
    }
  };

  const readAttribute = (node: ts.JsxAttribute): void => {
    const { tagName } = node.parent.parent;

    if (/^[A-Z]/.test(tagName.getText())) {
      const code = `<${tagName.getText()} ${codeOf(node)}>`;

      found.toComponents.push({ ...at(node), code, of: fileOfComponent(file, tagName) });
    }
  };

  const visit = (node: ts.Node): void => {
    if (isPartOfText(node)) {
      found.lookedFor.push(...stylesLookedFor(node.text).map((name) => ({ ...at(node), name })));
    }

    if (ts.isIdentifier(node)) {
      readIdentifier(node);
    } else if (isPathOfModule(node)) {
      readPathOfModule(node);
    } else if (
      (ts.isJsxAttribute(node) || ts.isPropertyAssignment(node) || ts.isBindingElement(node)) &&
      keyOf(node) === CLASS_NAME
    ) {
      readValue(node.initializer);

      if (ts.isJsxAttribute(node)) {
        readAttribute(node);
      }
    }

    ts.forEachChild(node, visit);
  };

  visit(source);

  return found;
}

interface Page {
  code: Readonly<Record<string, string>>;
  styles: readonly StyleDeclaration[];
}

function stylesOfPage({ code }: Page): StylesOfCode {
  const files = Object.entries(code).map(([file, text]) => stylesIn(file, text));

  return {
    ofThePage: files.flatMap(({ ofThePage }) => ofThePage),
    ofItsModule: files.flatMap(({ ofItsModule }) => ofItsModule),
    putTogether: files.flatMap(({ putTogether }) => putTogether),
    notWrittenOut: files.flatMap(({ notWrittenOut }) => notWrittenOut),
    toComponents: files.flatMap(({ toComponents }) => toComponents),
    ofOthers: files.flatMap(({ ofOthers }) => ofOthers),
    notLast: files.flatMap(({ notLast }) => notLast),
    lookedFor: files.flatMap(({ lookedFor }) => lookedFor),
  };
}

function isMadeAs(name: string, pattern: string): boolean {
  const start = pattern.slice(0, pattern.indexOf(GAP));
  const end = pattern.slice(pattern.lastIndexOf(GAP) + 1);

  return (
    start + end !== '' &&
    name.length > start.length + end.length &&
    name.startsWith(start) &&
    name.endsWith(end)
  );
}

/** The names on the list that a component can put together there. */
function listedFor(pattern: Name, { putTogether }: StyleExceptions): Name[] {
  return putTogether
    .filter(({ file }) => file === pattern.file)
    .flatMap(({ names }) => names)
    .filter((name) => isMadeAs(name, pattern.name))
    .map((name) => ({ ...pattern, name }));
}

function namesWithPlace(styles: readonly StyleDeclaration[]): Name[] {
  const names = new Map<string, Name>();

  for (const style of styles) {
    for (const name of namesOfStyles([style])) {
      const key = isOfModule(style) ? `${style.file} ${name}` : name;

      if (!names.has(key)) {
        names.set(key, { file: style.file, line: style.line, name });
      }
    }
  }

  return [...names.values()];
}

interface NamesOfPage {
  found: StylesOfCode;
  /** In the styles of the whole page. */
  names: Name[];
  given: Name[];
  /** Those of them that are put together. */
  listed: Name[];
}

function readPage(page: Page, exceptions: StyleExceptions): NamesOfPage {
  const found = stylesOfPage(page);
  const listed = found.putTogether.flatMap((pattern) => listedFor(pattern, exceptions));

  return {
    found,
    names: namesWithPlace(page.styles.filter((style) => !isOfModule(style))),
    given: [...found.ofThePage, ...listed],
    listed,
  };
}

function has(names: readonly { name: string }[], name: string): boolean {
  return names.some((each) => each.name === name);
}

/** Split at the commas that stand in no brackets. */
function partsOf(selector: string): string[] {
  const parts = [''];
  let depth = 0;

  for (const letter of selector) {
    depth += Number(letter === '(') - Number(letter === ')');

    if (letter === ',' && depth === 0) {
      parts.push('');
    } else {
      parts.push(`${parts.pop() ?? ''}${letter}`);
    }
  }

  return parts.map((part) => part.trim());
}

function rulesForTheWholePage(modules: readonly StyleDeclaration[]): string[] {
  const wrong = new Map<string, StyleDeclaration>();

  for (const style of modules) {
    for (const part of partsOf(style.selector)) {
      const isNamed = namesOfStyles([{ ...style, selector: part }]).size > 0;

      if (!isNamed && !STEP_OF_A_MOVEMENT.test(part) && !wrong.has(`${style.file} ${part}`)) {
        wrong.set(`${style.file} ${part}`, { ...style, selector: part });
      }
    }
  }

  return [...wrong.values()].map(
    (style) =>
      `${placeOf(style)} has a rule for “${style.selector}”, which counts for the whole page. Name a style of the module in it.`,
  );
}

function wrongUseOfModules(
  { ofOthers, notLast, lookedFor }: StylesOfCode,
  names: Name[],
): string[] {
  return [
    ...ofOthers.map(
      (each) =>
        `${placeOf(each)} uses ${STYLES}/${each.name}. Only ${STYLES}/${componentOf(each.name)} may, and only for itself.`,
    ),
    ...notLast.map(
      (each) => `${placeOf(each)} imports its styles before other files. Import them last.`,
    ),
    ...lookedFor.flatMap((each) =>
      names
        .filter(({ name }) => name === each.name)
        .map(
          ({ file, name }) =>
            `${placeOf(each)} looks for the style “${name}” of ${STYLES}/${file}, which has another name in the built page.`,
        ),
    ),
  ];
}

function wrongInModules({ styles }: Page, found: StylesOfCode): string[] {
  const { ofItsModule, ofOthers } = found;
  const modules = styles.filter(isOfModule);
  const names = namesWithPlace(modules);
  const isOfAnother = ({ file }: Name): boolean =>
    ofOthers.some((each) => each.file === file && each.name !== moduleOf(file));

  return [
    ...wrongUseOfModules(found, names),
    ...ofItsModule
      .filter(
        (one) =>
          !isOfAnother(one) &&
          !names.some((each) => each.file === moduleOf(one.file) && each.name === one.name),
      )
      .map(
        (each) =>
          `${placeOf(each)} takes the style “${each.name}”, which ${STYLES}/${moduleOf(each.file)} doesn’t have.`,
      ),
    ...names
      .filter(
        ({ file, name }) =>
          !ofItsModule.some((each) => moduleOf(each.file) === file && each.name === name),
      )
      .map(
        (each) =>
          `${placeOf(each)} has the style “${each.name}”, which ${STYLES}/${componentOf(each.file)} doesn’t take. Take the rule out.`,
      ),
    ...rulesForTheWholePage(modules),
  ];
}

export function wrongStyleNames(
  page: Page,
  exceptions: StyleExceptions = STYLE_EXCEPTIONS,
): string[] {
  const { ofLibraries, withoutStyle, fromOutside } = exceptions;
  const { found, names, given } = readPage(page, exceptions);

  return [
    ...found.notWrittenOut
      .filter(({ file }) => !fromOutside.some((each) => each.file === file))
      .map((each) => `${placeOf(each)} doesn’t write out the name of a style: ${each.code}.`),
    ...found.putTogether
      .filter((pattern) => listedFor(pattern, exceptions).length === 0)
      .map(
        (each) =>
          `${placeOf(each)} doesn’t write out the name of a style: “${each.name.replaceAll(GAP, '…')}” in ${each.code}.`,
      ),
    ...found.toComponents
      .filter(({ of }) => !fromOutside.some(({ file }) => file === of))
      .map((each) => `${placeOf(each)} gives a style to a component: ${each.code}.`),
    ...given
      .filter(({ name }) => !has(names, name) && !has(withoutStyle, name))
      .map(
        (each) =>
          `${placeOf(each)} gives the style “${each.name}”, which no style of the whole page has.`,
      ),
    ...names
      .filter(({ name }) => !has(given, name) && !has(ofLibraries, name))
      .map(
        (each) =>
          `${placeOf(each)} has the style “${each.name}”, which no component gives. Take the rule out.`,
      ),
    ...wrongInModules(page, found),
  ];
}

export function styleExceptionsWithoutUse(
  page: Page,
  exceptions: StyleExceptions = STYLE_EXCEPTIONS,
): string[] {
  const { ofLibraries, withoutStyle, putTogether, fromOutside } = exceptions;
  const { found, names, given, listed } = readPage(page, exceptions);

  return [
    ...ofLibraries.map(({ name }) => name).filter((name) => !has(names, name) || has(given, name)),
    ...withoutStyle.map(({ name }) => name).filter((name) => !has(given, name) || has(names, name)),
    ...putTogether.flatMap((entry) =>
      entry.names
        .filter((name) => !listed.some((each) => each.file === entry.file && each.name === name))
        .map((name) => `${name} in ${entry.file}`),
    ),
    ...fromOutside
      .map(({ file }) => file)
      .filter((file) => !found.notWrittenOut.some((each) => each.file === file)),
  ].map(
    (entry) =>
      `No style needs the exception for ${entry} any more. Take it out of ${LIST_OF_NAMES}.`,
  );
}
