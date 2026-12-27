import { readFileSync } from 'node:fs';
import path from 'node:path';

const SOURCE = path.resolve(import.meta.dirname, '../../src');

/** The rules of a style module as text, with the names that the module gives to its styles. */
export function rulesOf(module: string, names: Readonly<Record<string, string>>): string {
  return readFileSync(path.join(SOURCE, module), 'utf8').replace(
    /\.([a-z]+)(?=[ [,):])/g,
    (_, name: string) => `.${names[name] ?? name}`,
  );
}

export function styled(part: Element, names: readonly string[]): string[] {
  const style = getComputedStyle(part);

  return names.map((name) => style.getPropertyValue(name));
}
