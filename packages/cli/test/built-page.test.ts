import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { readPageFiles } from '../src/page-files.js';
import { startViewServer, type ViewServer } from '../src/view-server.js';
import { getLocal, NO_EDITOR } from './helpers/local-server.js';

const PAGE_FOLDER = path.resolve(import.meta.dirname, '../dist/page');
const WEB_PACKAGE_JSON = path.resolve(import.meta.dirname, '../../web/package.json');
const NOTICES = 'THIRD-PARTY-NOTICES.md';

const CONTENT_TYPES: Record<string, string> = {
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
};

interface PackageJson {
  name: string;
  version: string;
  private?: boolean;
  dependencies?: Record<string, string>;
}

function readJson(file: string): PackageJson {
  return JSON.parse(readFileSync(file, 'utf8')) as PackageJson;
}

function pageText(name: string): string {
  return readFileSync(path.join(PAGE_FOLDER, name), 'utf8');
}

function linksIn(html: string): string[] {
  return [...html.matchAll(/\s(?:src|href)="([^"]*)"/g)].map((match) => match[1] ?? '');
}

const LICENSE_FILE_NAMES = [/^license/i, /^licence/i, /^copying/i];

function licenseOf(folder: string): string {
  const files = readdirSync(folder).filter((name) =>
    LICENSE_FILE_NAMES.some((pattern) => pattern.test(name)),
  );

  if (files.length > 1) {
    throw new Error(
      `${folder} has more than one license file (${files.join(', ')}): Vite would pick one by folder order`,
    );
  }

  const [file] = files;

  return file === undefined ? '' : readFileSync(path.join(folder, file), 'utf8');
}

const NOT_BUNDLED = [/^@types\//, /^react-compiler-runtime$/];

function packageJsonOf(name: string, from: string): string {
  const file = path.join(path.dirname(from), 'node_modules', name, 'package.json');

  if (existsSync(file)) {
    return realpathSync(file);
  }

  if (path.dirname(from) === from) {
    throw new Error(`${name} is not installed`);
  }

  return packageJsonOf(name, path.dirname(from));
}

function bundledLicenses(): Map<string, string> {
  const found = new Map<string, string>();

  const visit = (from: string, name: string): void => {
    if (NOT_BUNDLED.some((pattern) => pattern.test(name))) {
      return;
    }

    const file = packageJsonOf(name, from);
    const pkg = readJson(file);
    const id = `${pkg.name}@${pkg.version}`;

    if (found.has(id)) {
      return;
    }

    found.set(id, licenseOf(path.dirname(file)));

    for (const dependency of Object.keys(pkg.dependencies ?? {})) {
      visit(file, dependency);
    }
  };

  for (const dependency of Object.keys(readJson(WEB_PACKAGE_JSON).dependencies ?? {})) {
    visit(WEB_PACKAGE_JSON, dependency);
  }

  return found;
}

function words(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

describe('built page', () => {
  let server: ViewServer | undefined;

  beforeAll(async () => {
    if (!existsSync(path.join(PAGE_FOLDER, 'index.html'))) {
      throw new Error(`no built page in ${PAGE_FOLDER}: run pnpm build first`);
    }

    server = await startViewServer(await readPageFiles(PAGE_FOLDER), NO_EDITOR);
  });

  afterAll(async () => {
    await server?.stop();
  });

  it('links only to its own files, each served with the right content type, icon included', async () => {
    const html = pageText('index.html');
    const links = linksIn(html);

    expect(html).toMatch(/<link rel="icon"[^>]* href="\.\//);
    expect(links.length).toBeGreaterThanOrEqual(3);

    for (const link of links) {
      expect(link).toMatch(/^\.\/[^/]/);

      const answer = await getLocal(new URL(link, server?.url).href);

      expect({ link, ...answer }).toEqual({
        link,
        status: 200,
        type: CONTENT_TYPES[path.extname(link)],
      });
    }

    for (const name of links.filter((link) => link.endsWith('.css'))) {
      expect(pageText(name)).not.toMatch(/@import|url\(\s*['"]?(?:[a-z]+:|\/\/)/i);
    }
  });

  it('has no inline script or style', () => {
    const html = pageText('index.html');
    const scripts = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)];

    expect(scripts.length).toBeGreaterThan(0);

    for (const [, attributes = '', body = ''] of scripts) {
      expect(attributes).toMatch(/\ssrc="/);
      expect(body.trim()).toBe('');
    }

    expect(html).not.toMatch(/<style\b|\sstyle=/);
  });

  it('lists exactly the bundled packages in the notices file, each with its license text', () => {
    const notices = pageText(NOTICES);
    const listed = [...notices.matchAll(/^## (\S+)(?: - (\S+))?.*$/gm)].map(
      (match) => `${match[1] ?? ''}@${match[2] ?? ''}`,
    );
    const bundled = bundledLicenses();

    expect([...listed].sort()).toEqual([...bundled.keys()].sort());

    for (const [id, license] of bundled) {
      expect({ id, hasLicense: license !== '' && words(notices).includes(words(license)) }).toEqual(
        { id, hasLicense: true },
      );
    }
  });

  it('holds the map library, and only packages whose license allows it', () => {
    const listed = [...pageText(NOTICES).matchAll(/^## (\S+)(?: - \S+)?(?: \((.+)\))?.*$/gm)];

    expect(listed.map((match) => match[1])).toContain('@xyflow/react');
    expect([...new Set(listed.map((match) => match[2]))].sort()).toEqual([
      'BSD-3-Clause',
      'ISC',
      'MIT',
    ]);
  });

  it('comes from a private web package', () => {
    expect(readJson(WEB_PACKAGE_JSON).private).toBe(true);
  });
});
