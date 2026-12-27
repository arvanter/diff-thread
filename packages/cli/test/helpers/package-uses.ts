import { existsSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';

export interface Use {
  package: string;
  file: string;
  path: string;
}

interface Search {
  root: string;
  folders: readonly string[];
  modules: ReadonlyMap<string, string>;
}

const CODE = /\.(?:[cm]?[jt]sx?|json|css|html)$/u;
const NOT_OURS = [
  '.diffthread',
  'coverage',
  'dist',
  'node_modules',
  'playwright-report',
  'test-results',
];
const TEXT = /'([^'\n]+)'|"([^"\n]+)"|`([^`]+)`/gu;
const NAME_A_FOLDER_OF_ANOTHER_REPO = [
  'packages/cli/test/affected-tests.test.ts',
  'packages/cli/test/view-command.test.ts',
  'packages/core/src/pipeline/load-projects.ts',
  'packages/core/test/fixtures.test.ts',
];

function relativeTo(root: string, file: string): string {
  return path.relative(root, file).replaceAll('\\', '/');
}

export function packageNames(root: string): string[] {
  return readdirSync(path.join(root, 'packages')).filter((name) =>
    existsSync(path.join(root, 'packages', name, 'package.json')),
  );
}

function filesIn(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true })
    .filter((entry) => !NOT_OURS.includes(entry.name))
    .flatMap((entry) => {
      const found = path.join(folder, entry.name);

      if (entry.isDirectory()) {
        return filesIn(found);
      }

      return CODE.test(entry.name) ? [found] : [];
    });
}

function foldersByModule(root: string): Map<string, string> {
  return new Map(
    packageNames(root).map((name) => {
      const manifest = readFileSync(path.join(root, 'packages', name, 'package.json'), 'utf8');

      return [(JSON.parse(manifest) as { name: string }).name, `packages/${name}`];
    }),
  );
}

function withoutUnknownParts(text: string): string {
  const [known = '', ...unknown] = text.replace(/^\$\{[^}]*\}\/?/u, '').split('${');

  return unknown.length === 0 ? known : known.slice(0, known.lastIndexOf('/') + 1);
}

function firstPart(named: string): string {
  return named.split('/')[0] ?? '';
}

function pathFromRoot(named: string, file: string, search: Search): string | undefined {
  const { root, folders } = search;

  if (
    named === firstPart(named) &&
    NAME_A_FOLDER_OF_ANOTHER_REPO.includes(relativeTo(root, file))
  ) {
    return undefined;
  }

  return folders.includes(firstPart(named)) ? named : undefined;
}

function pathNamedBy(text: string, file: string, search: Search): string | undefined {
  const { root, folders, modules } = search;
  const module = [...modules.keys()].find((name) => text === name || text.startsWith(`${name}/`));

  if (module !== undefined) {
    return modules.get(module);
  }

  const named = withoutUnknownParts(text).replace(/\/$/u, '');

  if (!named.startsWith('.') || folders.includes(firstPart(named))) {
    return pathFromRoot(named, file, search);
  }

  const found = relativeTo(root, path.resolve(path.dirname(file), named));

  return /^packages\/[^/]+/u.exec(found)?.[0] ?? found;
}

function pathsNamedIn(file: string, search: Search): Set<string> {
  const texts = [...readFileSync(file, 'utf8').matchAll(TEXT)].map(
    ([, single, double, back]) => single ?? double ?? back ?? '',
  );

  return new Set(
    texts
      .map((text) => pathNamedBy(text, file, search))
      .filter((named) => named !== undefined)
      .filter((named) => named !== '')
      .filter((named) => existsSync(path.join(search.root, named))),
  );
}

export function usesOf(name: string, root: string, folders: readonly string[]): Use[] {
  const own = `packages/${name}`;
  const search = { root, folders, modules: foldersByModule(root) };

  return filesIn(path.join(root, own)).flatMap((file) =>
    [...pathsNamedIn(file, search)]
      .filter((used) => used !== own && !used.startsWith(`${own}/`))
      .map((used) => ({ package: name, file: relativeTo(root, file), path: used })),
  );
}
