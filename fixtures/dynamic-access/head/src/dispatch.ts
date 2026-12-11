import { handlers } from './handlers';

export type HandlerName = keyof typeof handlers;

export function dispatch(name: HandlerName): string {
  const result = handlers[name]();

  return result.trim();
}

export function saveNow(): string {
  return `${handlers['save']()}!`;
}
