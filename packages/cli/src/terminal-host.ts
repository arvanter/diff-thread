export interface KeyInput {
  isTTY?: boolean;
  setRawMode?: (mode: boolean) => unknown;
  on: ((event: 'data', listener: (chunk: Buffer) => void) => unknown) &
    ((event: 'end', listener: () => void) => unknown);
  off: ((event: 'data', listener: (chunk: Buffer) => void) => unknown) &
    ((event: 'end', listener: () => void) => unknown);
  resume: () => unknown;
  pause: () => unknown;
}

export interface TerminalWindow {
  columns: number;
  rows: number;
}

export interface TerminalHost {
  input: KeyInput;
  window: () => TerminalWindow | undefined;
}

export function terminalWindow(
  { isTTY, columns, rows }: { isTTY?: boolean; columns?: number; rows?: number },
  env: NodeJS.ProcessEnv,
): TerminalWindow | undefined {
  const isDrawable = isTTY === true && env.TERM !== 'dumb';

  return isDrawable && columns !== undefined && rows !== undefined && columns > 0 && rows > 0
    ? { columns, rows }
    : undefined;
}
