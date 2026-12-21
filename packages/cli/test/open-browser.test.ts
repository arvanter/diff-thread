import { EventEmitter } from 'node:events';
import { describe, expect, it } from 'vitest';
import { openBrowser, type OpenerProcess } from '../src/open-browser.js';

const ADDRESS = 'http://127.0.0.1:4000/key/';

class FakeOpener extends EventEmitter implements OpenerProcess {
  exitCode: number | null = null;
  signalCode: NodeJS.Signals | null = null;
}

function launching(opener: FakeOpener, urls: string[] = []) {
  return async (url: string): Promise<OpenerProcess> => {
    urls.push(url);

    return opener;
  };
}

async function settled(promise: Promise<void>): Promise<string> {
  try {
    await promise;

    return 'resolved';
  } catch (error) {
    return `rejected: ${(error as Error).message}`;
  }
}

describe('openBrowser', () => {
  it('passes the address to the opener and resolves when the opener exits with 0', async () => {
    const opener = new FakeOpener();
    const urls: string[] = [];
    const result = settled(openBrowser(ADDRESS, launching(opener, urls)));

    await new Promise((resolve) => setImmediate(resolve));
    opener.emit('exit', 0, null);

    expect(await result).toBe('resolved');
    expect(urls).toEqual([ADDRESS]);
  });

  it('rejects when the opener exits with another code', async () => {
    const opener = new FakeOpener();
    const result = settled(openBrowser(ADDRESS, launching(opener)));

    await new Promise((resolve) => setImmediate(resolve));
    opener.emit('exit', 3, null);

    expect(await result).toMatch(/^rejected: .*code 3/);
  });

  it('reads the exit code of an opener that has already ended', async () => {
    const succeeded = Object.assign(new FakeOpener(), { exitCode: 0 });
    const failed = Object.assign(new FakeOpener(), { exitCode: 1 });

    expect(await settled(openBrowser(ADDRESS, launching(succeeded)))).toBe('resolved');
    expect(await settled(openBrowser(ADDRESS, launching(failed)))).toMatch(/^rejected: .*code 1/);
  });

  it('rejects when the opener is killed, before or after it is handed over', async () => {
    const killedEarly = Object.assign(new FakeOpener(), { signalCode: 'SIGKILL' as const });
    const killedLater = new FakeOpener();
    const later = settled(openBrowser(ADDRESS, launching(killedLater)));

    await new Promise((resolve) => setImmediate(resolve));
    killedLater.emit('exit', null, 'SIGTERM');

    expect(await settled(openBrowser(ADDRESS, launching(killedEarly)))).toMatch(
      /^rejected: .*SIGKILL/,
    );
    expect(await later).toMatch(/^rejected: .*SIGTERM/);
  });

  it('rejects when the opener fails to start', async () => {
    const refused = async (): Promise<OpenerProcess> =>
      Promise.reject(new Error('spawn xdg-open ENOENT'));
    const broken = new FakeOpener();
    const later = settled(openBrowser(ADDRESS, launching(broken)));

    await new Promise((resolve) => setImmediate(resolve));
    broken.emit('error', new Error('spawn EACCES'));

    expect(await settled(openBrowser(ADDRESS, refused))).toBe('rejected: spawn xdg-open ENOENT');
    expect(await later).toBe('rejected: spawn EACCES');
  });
});
