declare const require: (name: string) => unknown;

export function loadOptional(): unknown {
  try {
    return require('not-a-real-package');
  } catch {
    return undefined;
  }
}
