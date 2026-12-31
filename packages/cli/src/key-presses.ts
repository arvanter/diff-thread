import { emitKeypressEvents } from 'node:readline';
import { PassThrough } from 'node:stream';
import type { KeyInput } from './terminal-host.js';

export const PressedKey = {
  up: 'up',
  down: 'down',
  enter: 'enter',
  stop: 'stop',
} as const;

export type PressedKey = (typeof PressedKey)[keyof typeof PressedKey];

interface NodeKey {
  name?: string;
  ctrl?: boolean;
}

const KEYS: Readonly<Record<string, PressedKey>> = {
  up: PressedKey.up,
  down: PressedKey.down,
  return: PressedKey.enter,
  enter: PressedKey.enter,
  escape: PressedKey.stop,
};

function pressedKey({ name = '', ctrl = false }: NodeKey): PressedKey | undefined {
  if (ctrl) {
    return name === 'c' ? PressedKey.stop : undefined;
  }

  return Object.hasOwn(KEYS, name) ? KEYS[name] : undefined;
}

export function listenForKeys(input: KeyInput, onKey: (key: PressedKey) => void): () => void {
  const keys = new PassThrough();

  const forward = (chunk: Buffer): void => {
    keys.write(chunk);
  };

  const onEnd = (): void => onKey(PressedKey.stop);

  emitKeypressEvents(keys);
  keys.on('keypress', (_text: string | undefined, key: NodeKey) => {
    const pressed = pressedKey(key);

    if (pressed !== undefined) {
      onKey(pressed);
    }
  });
  input.setRawMode?.(true);
  input.on('data', forward);
  input.on('end', onEnd);
  input.resume();

  return () => {
    input.off('data', forward);
    input.off('end', onEnd);
    input.setRawMode?.(false);
    input.pause();
    keys.removeAllListeners('keypress');
    keys.destroy();
  };
}
