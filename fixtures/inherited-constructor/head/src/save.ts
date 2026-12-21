import { Conflict } from './errors';

export function save(name: string): string {
  if (name === '') {
    throw new Conflict('empty name');
  }

  return name;
}
