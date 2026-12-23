import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { InMemoryFileSystemHost, Project, type RuntimeDirEntry } from 'ts-morph';
import { describe, expect, it } from 'vitest';
import { readAngularResourceLinks } from '../src/pipeline/angular-resource-links.js';
import type { ResourceLinks } from '../src/pipeline/resource-owners.js';
import { inMemoryChange, type Files } from './helpers/in-memory-change.js';

const ANGULAR = "import { Component } from '@angular/core';\n";

function read(files: Files, headPathOf?: (path: string) => string): Promise<ResourceLinks> {
  const { projects } = inMemoryChange({ base: {}, head: files });

  return readAngularResourceLinks(projects.head, headPathOf === undefined ? {} : { headPathOf });
}

function brief(resources: ResourceLinks): string[] {
  return resources.links.map(
    (link) => `${link.owner.filePath}#${link.owner.name} ${link.role} ${link.path}`,
  );
}

describe('readAngularResourceLinks', () => {
  it('links templateUrl, styleUrl and styleUrls relative to the class file', async () => {
    const result = await read({
      'src/app/card.ts': `${
        ANGULAR
      }@Component({ selector: 'x', templateUrl: './card.html', styleUrl: \`./card.css\`, styleUrls: ['../shared/table.css'] })\nexport class Card {}\n`,
      'src/app/card.html': '<p></p>\n',
      'src/app/card.css': 'p {}\n',
      'src/shared/table.css': 'table {}\n',
    });

    expect(brief(result)).toEqual([
      'src/app/card.ts#Card styles src/app/card.css',
      'src/app/card.ts#Card styles src/shared/table.css',
      'src/app/card.ts#Card template src/app/card.html',
    ]);
    expect(result.gaps).toEqual([]);
  });

  it('follows aliased and namespace imports of Component from @angular/core', async () => {
    const result = await read({
      'src/a.ts':
        "import { Component as NgComponent } from '@angular/core';\n@NgComponent({ templateUrl: './a.html' })\nexport class A {}\n",
      'src/b.ts':
        "import * as ng from '@angular/core';\n@ng.Component({ templateUrl: './b.html' })\nexport class B {}\n",
      'src/a.html': '',
      'src/b.html': '',
    });

    expect(brief(result)).toEqual([
      'src/a.ts#A template src/a.html',
      'src/b.ts#B template src/b.html',
    ]);
  });

  it('ignores a Component that is not from @angular/core, with no gap', async () => {
    const result = await read({
      'src/a.ts':
        "import { Component } from '@acme/widgets';\n@Component({ templateUrl: BASE + 'a.html' })\nexport class A {}\n",
      'src/b.ts':
        "function Component(options: object) { return (target: unknown) => target; }\n@Component({ templateUrl: './b.html' })\nexport class B {}\n",
      'src/b.html': '',
    });

    expect(result).toEqual({ links: [], gaps: [] });
  });

  it('ignores a class inside a namespace', async () => {
    const result = await read({
      'src/a.ts': `${ANGULAR}namespace N {\n  @Component({ templateUrl: './a.html' })\n  export class A {}\n}\n`,
      'src/a.html': '',
    });

    expect(result).toEqual({ links: [], gaps: [] });
  });

  it('reports values that are not string literals as gaps, and still links the literal ones', async () => {
    const result = await read({
      'src/a.ts': `${
        ANGULAR
      }@Component({ templateUrl: BASE + 'a.html', styleUrls: ['./a.css', theme()] })\nexport class A {}\n`,
      'src/b.ts': `${ANGULAR}@Component({ styleUrls: STYLES })\nexport class B {}\n`,
      'src/a.css': '',
    });

    expect(brief(result)).toEqual(['src/a.ts#A styles src/a.css']);
    expect(result.gaps).toEqual([
      'src/a.ts: A styleUrls `theme()`: not a string literal',
      "src/a.ts: A templateUrl `BASE + 'a.html'`: not a string literal",
      'src/b.ts: B styleUrls `STYLES`: not an array literal',
    ]);
  });

  it('reports options it cannot read as gaps', async () => {
    const result = await read({
      'src/a.ts': `${ANGULAR}@Component(OPTIONS)\nexport class A {}\n`,
      'src/b.ts': `${ANGULAR}@Component({ ...SHARED, templateUrl: './b.html' })\nexport class B {}\n`,
      'src/c.ts': `${ANGULAR}@Component({ ['templateUrl']: './c.html' })\nexport class C {}\n`,
      'src/b.html': '',
    });

    expect(brief(result)).toEqual(['src/b.ts#B template src/b.html']);
    expect(result.gaps).toEqual([
      'src/a.ts: A @Component `OPTIONS`: the options are not an object literal',
      'src/b.ts: B @Component `...SHARED`: a spread in the options, which can set or replace links',
      "src/c.ts: C @Component `['templateUrl']: './c.html'`: a computed property name",
    ]);
  });

  it('links an unnamed default-exported class as default', async () => {
    const result = await read({
      'src/a.ts': `${ANGULAR}@Component({ templateUrl: './a.html' })\nexport default class {}\n`,
      'src/a.html': '',
    });

    expect(brief(result)).toEqual(['src/a.ts#default template src/a.html']);
  });

  it('reads through parentheses and type assertions around literals', async () => {
    const result = await read({
      'src/a.ts': `${
        ANGULAR
      }@Component({ templateUrl: ('./a.html') as string, styleUrls: ['./a.css' satisfies string] as const })\nexport class A {}\n`,
      'src/a.html': '',
      'src/a.css': '',
    });

    expect(brief(result)).toEqual([
      'src/a.ts#A styles src/a.css',
      'src/a.ts#A template src/a.html',
    ]);
    expect(result.gaps).toEqual([]);
  });

  it('records where each link is written: every string that names the file, in the class file', async () => {
    const card = `${
      ANGULAR
    }@Component({ templateUrl: ('./card.html' as string), styleUrl: './a.css', styleUrls: ['./a.css', 'a.css'] })\nexport class Card {}\n`;
    const result = await read({ 'src/card.ts': card, 'src/card.html': '', 'src/a.css': '' });

    expect(
      result.links.map(
        (link) =>
          `${link.role} ${link.path}: ${link.entries.map(({ start, end }) => card.slice(start, end)).join(', ')}`,
      ),
    ).toEqual([
      "styles src/a.css: './a.css', './a.css', 'a.css'",
      "template src/card.html: './card.html'",
    ]);
  });

  it('links only the last of a repeated property, as Angular reads it', async () => {
    const result = await read({
      'src/a.ts': `${
        ANGULAR
      }@Component({ templateUrl: './old.html', templateUrl: './a.html' })\nexport class A {}\n`,
      'src/a.html': '',
      'src/old.html': '',
    });

    expect(brief(result)).toEqual(['src/a.ts#A template src/a.html']);
  });

  it('shortens a long value and fences one holding a backtick', async () => {
    const long = `'${'x'.repeat(100)}'`;
    const result = await read({
      'src/a.ts': `${ANGULAR}@Component({ templateUrl: ${long}, styleUrls: [\`a\${'\`'}\`] })\nexport class A {}\n`,
    });

    expect(result.gaps).toEqual([
      `src/a.ts: A styleUrls \`\` \`a\${'\`'}\` \`\`: not a string literal`,
      `src/a.ts: A templateUrl \`${long.slice(0, 79)}…\`: not found`,
    ]);
  });

  it('reports paths outside the repository, absolute, missing, wrong-case, directories and script files', async () => {
    const result = await read({
      'src/a.ts': `${
        ANGULAR
      }@Component({ styleUrls: ['../../x.css', '/src/a.css', './missing.css', './A.css', './dir', './', './b.ts'] })\nexport class A {}\n`,
      'src/a.css': '',
      'src/dir/inner.css': '',
      'src/b.ts': 'export const b = 1;\n',
    });

    expect(result.links).toEqual([]);
    expect(result.gaps).toEqual([
      "src/a.ts: A styleUrls `'../../x.css'`: outside the repository",
      "src/a.ts: A styleUrls `'./'`: not found",
      "src/a.ts: A styleUrls `'./A.css'`: not found",
      "src/a.ts: A styleUrls `'./b.ts'`: a script file",
      "src/a.ts: A styleUrls `'./dir'`: not found",
      "src/a.ts: A styleUrls `'./missing.css'`: not found",
      "src/a.ts: A styleUrls `'/src/a.css'`: not relative to the class file",
    ]);
  });

  it('on a real disk, links the exact-case path and reports a wrong-case one as not found', async () => {
    const root = mkdtempSync(join(tmpdir(), 'diffthread-case-')).replaceAll('\\', '/');

    try {
      mkdirSync(`${root}/src`);
      writeFileSync(`${root}/src/user.html`, '<p></p>\n');
      writeFileSync(
        `${root}/src/a.ts`,
        `${ANGULAR}@Component({ templateUrl: './user.html', styleUrls: ['./User.html'] })\nexport class A {}\n`,
      );

      const project = new Project({ skipAddingFilesFromTsConfig: true });

      project.addSourceFileAtPath(`${root}/src/a.ts`);

      const result = await readAngularResourceLinks({
        project,
        root,
        projectFiles: ['src/a.ts'],
        resolvedImport: () => undefined,
        resolveModule: () => undefined,
      });

      expect(brief(result)).toEqual(['src/a.ts#A template src/user.html']);
      expect(result.gaps).toEqual(["src/a.ts: A styleUrls `'./User.html'`: not found"]);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });

  it('reports a folder it cannot list by its error code, not as not found', async () => {
    class LockedHost extends InMemoryFileSystemHost {
      override readDirSync(dirPath: string): RuntimeDirEntry[] {
        if (dirPath.endsWith('/locked')) {
          throw Object.assign(new Error(`EACCES: permission denied, scandir '${dirPath}'`), {
            code: 'EACCES',
          });
        }

        return super.readDirSync(dirPath);
      }
    }

    const project = new Project({ fileSystem: new LockedHost() });

    project.createSourceFile(
      '/repo/src/a.ts',
      `${ANGULAR}@Component({ templateUrl: './locked/a.html' })\nexport class A {}\n`,
    );
    project.createSourceFile('/repo/src/locked/a.html', '');
    project.saveSync();

    const result = await readAngularResourceLinks({
      project,
      root: '/repo',
      projectFiles: ['src/a.ts'],
      resolvedImport: () => undefined,
      resolveModule: () => undefined,
    });

    expect(result.gaps).toEqual([
      "src/a.ts: A templateUrl `'./locked/a.html'`: could not be read (EACCES)",
    ]);
  });

  it('links a file by its stored name when the link writes it in another Unicode form', async () => {
    const card = `${ANGULAR}@Component({ templateUrl: './caf\u00e9.html' })\nexport class A {}\n`;
    const stored = await read({ 'src/a.ts': card, 'src/cafe\u0301.html': '' });
    const both = await read({
      'src/a.ts': card,
      'src/cafe\u0301.html': '',
      'src/caf\u00e9.html': '',
    });

    expect(brief(stored)).toEqual(['src/a.ts#A template src/cafe\u0301.html']);
    expect(stored.gaps).toEqual([]);
    expect(brief(both)).toEqual(['src/a.ts#A template src/caf\u00e9.html']);
  });

  it('links the same path once per class and role', async () => {
    const result = await read({
      'src/a.ts': `${
        ANGULAR
      }@Component({ styleUrl: './a.css', styleUrls: ['./a.css', 'a.css'] })\nexport class A {}\n`,
      'src/a.css': '',
    });

    expect(brief(result)).toEqual(['src/a.ts#A styles src/a.css']);
  });

  it('writes a multi-line value on one line, the same for CRLF and LF', async () => {
    const source = `${ANGULAR}@Component({\n  templateUrl: BASE +\n    'a.html',\n})\nexport class A {}\n`;
    const lf = await read({ 'src/a.ts': source });
    const crlf = await read({ 'src/a.ts': source.replace(/\n/g, '\r\n') });

    expect(lf.gaps).toEqual(["src/a.ts: A templateUrl `BASE + 'a.html'`: not a string literal"]);
    expect(crlf.gaps).toEqual(lf.gaps);
  });

  it('names the class file by its head-side path in gaps', async () => {
    const result = await read(
      { 'src/old.ts': `${ANGULAR}@Component({ templateUrl: URL })\nexport class A {}\n` },
      (path) => (path === 'src/old.ts' ? 'src/new.ts' : path),
    );

    expect(result.gaps).toEqual(['src/new.ts: A templateUrl `URL`: not a string literal']);
  });

  it('returns links and gaps in the same order whatever the file order', async () => {
    const files: Files = {
      'src/z.ts': `${ANGULAR}@Component({ templateUrl: './z.html', styleUrls: [Z] })\nexport class Z {}\n`,
      'src/a.ts': `${
        ANGULAR
      }@Component({ templateUrl: './a.html' })\nexport class B {}\n@Component({ templateUrl: './a.html', styleUrls: [A] })\nexport class A {}\n`,
      'src/a.html': '',
      'src/z.html': '',
    };
    const reversed = Object.fromEntries(Object.entries(files).reverse());
    const first = await read(files);

    expect(await read(reversed)).toEqual(first);
    expect(brief(first)).toEqual([
      'src/a.ts#A template src/a.html',
      'src/a.ts#B template src/a.html',
      'src/z.ts#Z template src/z.html',
    ]);
    expect(first.gaps).toEqual([
      'src/a.ts: A styleUrls `A`: not a string literal',
      'src/z.ts: Z styleUrls `Z`: not a string literal',
    ]);
  });

  function manyComponents(count: number): Files {
    const names = Array.from({ length: count }, (_, index) => `c${String(index).padStart(3, '0')}`);

    return Object.fromEntries(
      names.flatMap((name): [string, string][] => [
        [
          `src/${name}.ts`,
          `${ANGULAR}@Component({ templateUrl: './${name}.html' })\nexport class C {}\n`,
        ],
        [`src/${name}.html`, ''],
      ]),
    );
  }

  it('links components in every chunk of files', async () => {
    const result = await read(manyComponents(120));

    expect(result.links).toHaveLength(120);
    expect(result.links.at(-1)?.path).toBe('src/c119.html');
  });

  it('stops at the next chunk once aborted while reading', async () => {
    const controller = new AbortController();
    const reason = new Error('stop');
    const { projects } = inMemoryChange({ base: {}, head: manyComponents(120) });
    const pending = readAngularResourceLinks(projects.head, { signal: controller.signal });

    controller.abort(reason);

    await expect(pending).rejects.toBe(reason);
  });

  it('rejects once the signal is aborted', async () => {
    const { projects } = inMemoryChange({ base: {}, head: { 'src/a.ts': 'export {};\n' } });

    await expect(
      readAngularResourceLinks(projects.head, { signal: AbortSignal.abort(new Error('stop')) }),
    ).rejects.toThrow('stop');
  });
});
