/** What can be read on every ground of the page. */
export const WORDS = ['ink', 'mute', 'path', 'out', 'both', 'circle', 'risk', 'add', 'del'];

/** What a frame, a line or a mark can have, also when it says something. */
export const MARKS = [...WORDS, 'wire'];

export const PLAIN_GROUNDS = ['bg', 'lane', 'card'];

export const GROUNDS = [
  ...PLAIN_GROUNDS,
  ...['path-bg', 'out-bg', 'both-bg', 'circle-bg', 'risk-bg', 'add-bg', 'del-bg'],
];

/** What can be filled, with words in `bg` on it. */
export const FILLED = ['ink', 'mute', 'path'];

/** What has a color of its own for the marks on it. */
export const ON_A_MARK: Readonly<Record<string, readonly string[]>> = {
  done: ['on-done', 'warning-on-done'],
};

/** Red, green and blue, each from 0 to 255. */
export type Rgb = readonly number[];

function rgbOf(hex = ''): Rgb {
  return [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16));
}

function luminanceOf(color: Rgb): number {
  const [red = NaN, green = NaN, blue = NaN] = color.map((part) => {
    const share = part / 255;

    return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
  });

  return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
}

/** As WCAG 2 works it out, from 1 to 21. */
export function ratioOf(one: Rgb, other: Rgb): number {
  const [a, b] = [luminanceOf(one), luminanceOf(other)];

  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}

export function laidOver(top: Rgb, under: Rgb, strength: number): Rgb {
  return top.map((part, index) => part * strength + (under[index] ?? NaN) * (1 - strength));
}

/**
 * The ratio between the first color and all that lies under it, as in
 * `ink on path at faint on bg`. Without a value for one of the names it isn't a number.
 */
export function contrastOf(pair: string, values: Readonly<Record<string, string>>): number {
  const [first = '', ...below] = pair.split(' on ');

  const lay = (layer: string, under: Rgb): Rgb => {
    const [color = '', strength] = layer.split(' at ');
    const share = strength === undefined ? 1 : Number(values[`strength-${strength}`]);

    return laidOver(rgbOf(values[color]), under, share);
  };

  const ground = below.reduceRight<Rgb>((under, layer) => lay(layer, under), [0, 0, 0]);

  return ratioOf(lay(first, ground), ground);
}
