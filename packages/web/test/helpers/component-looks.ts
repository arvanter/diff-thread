import ts from 'typescript';
import { DOCUMENT, LIST_FILE, placeOf } from './page-styles.js';
import { lineOf, sourceOf } from './source-of.js';

const THIS_FILE = 'packages/web/test/helpers/component-looks.ts';
const SIZES_FILE = 'packages/web/src/ui/values.ts';

const SIZES_OF_THE_CONTENT = [
  'width',
  'height',
  'left',
  'top',
  'containIntrinsicHeight',
  '--panel-width',
];

const DRAWING = /^(stroke.*|fill.*|font.*|opacity|color|stop-?(color|opacity)|rx|ry|r)$/i;
const PLAIN_SIZE = /(^|[^\w.])-?[\d.]*\d(px|ms|s|r?em|pt)(?![\w-])/i;

const EXCEPTIONS = [
  {
    file: 'map/circle-button.tsx',
    code: 'paddingTop: ROW_HEIGHTS[RowKind.warning]',
    why: 'The row of the card that the button lies over.',
  },
  {
    file: 'ui/chip.tsx',
    code: 'style',
    why: 'What the map counted for the chip to press. Its type asks for a place, a size and that row alone.',
  },
  {
    file: 'ui/tool.tsx',
    code: 'place',
    why: 'Where the map counted a small button to be. Its type asks for a place and a size alone.',
  },
  {
    file: 'code/code-table.tsx',
    code: 'number',
    why: 'As wide as the longest line number and the room beside it.',
  },
  {
    file: 'map/panel-below.ts',
    code: "'(max-width: 879px)'",
    why: 'A width of the window and no look. The styles can’t give it a name, because @media takes none.',
  },
  {
    file: 'map/pick/moving-light.tsx',
    code: "'--light-mask': BAND_MASK",
    why: 'The soft band that moves over the pick.',
  },
  {
    file: 'map/pick/moving-light.tsx',
    code: "'--light-color': COLORS.bandOnGlow",
    why: 'A color of the light alone. The design system gives it no name, because nothing else may use it.',
  },
  {
    file: 'map/pick/moving-light.tsx',
    code: "'--light-room': inPixels(BAND.room)",
    why: 'The room for the blur around the light on the glow.',
  },
  {
    file: 'map/pick/moving-light.tsx',
    code: "'--light-out': inPixels(BAND.out)",
    why: 'How much larger than the pick the light on the glow is.',
  },
  {
    file: 'map/pick/moving-light.tsx',
    code: "'--light-blur': inPixels(BAND.blur)",
    why: 'How soft the light is on the glow.',
  },
  {
    file: 'map/pick/moving-light.tsx',
    code: "'--light-color': colorOnLine(line.color)",
    why: 'Made of the color of the line that the light runs along.',
  },
  {
    file: 'map/pick/moving-light.tsx',
    code: "'--light-width': `var(--stroke-${line.width})`",
    why: 'The width of the line that the light runs along.',
  },
  {
    file: 'map/pick/moving-light.tsx',
    code: "'--light-dash': `${String(dash)} ${String(length + DASHES[0])}`",
    why: 'Counted from the length of the line.',
  },
  {
    file: 'map/pick/moving-light.tsx',
    code: "'--light-mask': mask",
    why: 'The band, or the light around the place where a line ends.',
  },
  {
    file: 'map/pick/moving-light.tsx',
    code: "'--light-color': lightColor",
    why: 'The color of the band or of the light at the end of a line. Its type allows these two alone.',
  },
  {
    file: 'map/pick/pointed-line.tsx',
    code: "'--line-width': `var(--stroke-${width})`",
    why: 'The width of the line that the focus runs along.',
  },
];

type Exception = (typeof EXCEPTIONS)[number];

interface Look {
  file: string;
  line: number;
  code: string;
  what: string;
}

function isAt({ file, code }: Look, exception: Exception): boolean {
  return file === exception.file && code === exception.code;
}

function withoutCast(node: ts.Expression): ts.Expression {
  return ts.isAsExpression(node) || ts.isParenthesizedExpression(node)
    ? withoutCast(node.expression)
    : node;
}

function textsOf(node: ts.Node): string[] {
  if (ts.isTemplateExpression(node)) {
    return [node.head.text, ...node.templateSpans.map(({ literal }) => literal.text)];
  }

  return ts.isStringLiteralLike(node) ? [node.text] : [];
}

function looksIn(file: string, text: string): Look[] {
  const looks: Look[] = [];
  const source = sourceOf(file, text);

  const add = (node: ts.Node, what: string): void => {
    looks.push({ file, line: lineOf(node), code: node.getText().replace(/\s+/g, ' '), what });
  };

  const addStyle = (style: ts.JsxAttributeValue): void => {
    const value = ts.isJsxExpression(style) ? style.expression : style;
    const given = value === undefined ? style : withoutCast(value);

    if (!ts.isObjectLiteralExpression(given)) {
      add(given, 'is a style that isn’t written out there');

      return;
    }

    for (const property of given.properties) {
      const name = property.name?.getText().replace(/['"]/g, '');

      if (name === undefined || !SIZES_OF_THE_CONTENT.includes(name)) {
        add(property, 'gives a component a look of its own');
      }
    }
  };

  const visit = (node: ts.Node): void => {
    if (ts.isJsxAttribute(node)) {
      const name = node.name.getText();

      if (name === 'style' && node.initializer !== undefined) {
        addStyle(node.initializer);
      } else if (DRAWING.test(name)) {
        add(node, 'gives a drawing a look of its own');
      }
    }

    if (textsOf(node).some((each) => PLAIN_SIZE.test(each))) {
      add(node, 'has a plain size');
    }

    ts.forEachChild(node, visit);
  };

  visit(source);

  return looks;
}

function allLooks(code: Readonly<Record<string, string>>): Look[] {
  return Object.entries(code).flatMap(([file, text]) => looksIn(file, text));
}

export function looksOfComponents(code: Readonly<Record<string, string>>): string[] {
  return allLooks(code)
    .filter((look) => !EXCEPTIONS.some((exception) => isAt(look, exception)))
    .map(
      (look) =>
        `${placeOf(look)} ${look.code} ${look.what}. A look belongs in a style, with a name of ${LIST_FILE}; a size that the code counts with is in ${SIZES_FILE}. ${DOCUMENT} says what each value is for.`,
    );
}

export function componentExceptionsWithoutUse(code: Readonly<Record<string, string>>): string[] {
  const looks = allLooks(code);

  return EXCEPTIONS.filter((exception) => !looks.some((look) => isAt(look, exception))).map(
    ({ file, code: gone }) =>
      `packages/web/src/${file} has no ${gone} in a style any more. Take the exception out of ${THIS_FILE}.`,
  );
}
