import { handlers } from './handlers';

export type HandlerName = keyof typeof handlers;

export function dispatch(name: HandlerName): string {
  return handlers[name]();
}

export function saveNow(): string {
  return handlers['save']();
}
