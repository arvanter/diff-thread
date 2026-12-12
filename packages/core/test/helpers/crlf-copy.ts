import { cp, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fixturesRoot } from './map-fixture.js';

async function convertToCrlf(dir: string): Promise<void> {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);

    if (entry.isDirectory()) {
      await convertToCrlf(path);
    } else {
      await writeFile(path, (await readFile(path, 'utf8')).replace(/\r?\n/g, '\r\n'));
    }
  }
}

/** Copies of fixtures with every file's line endings turned to CRLF, removed by `cleanup`. */
export function crlfCopies(): {
  copy: (name: string) => Promise<string>;
  cleanup: () => Promise<void>;
} {
  const parents: string[] = [];

  return {
    copy: async (name) => {
      const parent = await mkdtemp(join(tmpdir(), 'diffthread-crlf-fixture-'));
      const copy = join(parent, name);

      parents.push(parent);
      await cp(join(fixturesRoot, name), copy, { recursive: true });
      await convertToCrlf(copy);

      return copy;
    },
    cleanup: async () => {
      await Promise.all(parents.map((dir) => rm(dir, { recursive: true, force: true })));
    },
  };
}
