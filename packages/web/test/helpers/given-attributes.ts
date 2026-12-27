import ts from 'typescript';
import { placeOf, type StyleDeclaration } from './page-styles.js';
import { sourceOf } from './source-of.js';

const ATTRIBUTE = /\[((?:data|aria)-[\w-]+)(?:=['"]?([^'"\]]*)['"]?)?\]/g;
const OF_A_CONDITION = ['true', 'false'];

interface Page {
  code: Readonly<Record<string, string>>;
  styles: readonly StyleDeclaration[];
}

function wordsIn(file: string, text: string): string[] {
  const words: string[] = [];

  const visit = (node: ts.Node): void => {
    if (ts.isJsxAttribute(node)) {
      words.push(node.name.getText());
    } else if (ts.isStringLiteralLike(node)) {
      words.push(node.text);
    }

    ts.forEachChild(node, visit);
  };

  visit(sourceOf(file, text));

  return words;
}

/** Doesn’t say which element has one: a style can ask for that of any part around it. */
export function attributesNotGiven({ code, styles }: Page): string[] {
  const words = new Set(Object.entries(code).flatMap(([file, text]) => wordsIn(file, text)));
  const missing = new Map<string, StyleDeclaration>();

  for (const style of styles) {
    for (const [asked, name = '', value] of style.selector.matchAll(ATTRIBUTE)) {
      const isGiven =
        words.has(name) &&
        (value === undefined || OF_A_CONDITION.includes(value) || words.has(value));

      if (!isGiven && !missing.has(asked)) {
        missing.set(asked, style);
      }
    }
  }

  return [...missing].map(
    ([asked, style]) => `${placeOf(style)} asks for ${asked}, which no component gives.`,
  );
}
