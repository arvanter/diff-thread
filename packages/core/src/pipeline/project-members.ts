import { readdirSync } from 'node:fs';
import { posix } from 'node:path';
import { Project, ts } from 'ts-morph';
import type { Side } from '../types/index.js';
import { findWithExactCase, isMissing, slashed } from '../util/index.js';
import { createCheckoutResolution, type SideContext } from './checkout-resolution.js';
import { isBaseConfig, isTestFile } from './file-rules.js';
import { loadInChunks } from './load-in-chunks.js';
import { DEFAULT_PROJECT_NAME, readConfig } from './read-config.js';

const Naming = { files: 'files', excludeOnly: 'exclude-only', none: 'none' } as const;

type Naming = (typeof Naming)[keyof typeof Naming];

interface ConfigFacts {
  options: ts.CompilerOptions;
  naming: Naming;
  listed: ReadonlySet<string>;
  references: readonly string[];
  hasReferences: boolean;
  extendedConfigs: readonly string[];
}

interface Walked {
  seen: Set<string>;
  isComplete: boolean;
}

const CONFIG_FILE = /^tsconfig.*\.json$/;
const CHUNK_SIZE = 50;

function foldersAbove(path: string): string[] {
  const folders: string[] = [];
  let folder = posix.dirname(path);

  while (folder !== '.') {
    folders.push(folder);
    folder = posix.dirname(folder);
  }

  return [...folders, ''];
}

function inFolder(folder: string, name: string): string {
  return folder === '' ? name : `${folder}/${name}`;
}

function namingOf(raw: unknown): Naming {
  const names = (key: string): boolean => typeof raw === 'object' && raw !== null && key in raw;

  if (names('files') || names('include')) {
    return Naming.files;
  }

  return names('exclude') ? Naming.excludeOnly : Naming.none;
}

export class ProjectMembers {
  private readonly configs = new Map<string, ConfigFacts | undefined>();
  private readonly listings = new Map<string, readonly string[]>();
  private readonly walks = new Map<string, Walked>();

  constructor(private readonly place: Pick<SideContext, 'side' | 'root' | 'checkout'>) {}

  get side(): Side {
    return this.place.side;
  }

  configsFor(file: string): string[] {
    const found = new Set<string>();
    const queue = foldersAbove(file).flatMap((folder) =>
      this.namesIn(folder)
        .filter((name) => CONFIG_FILE.test(name))
        .map((name) => inFolder(folder, name)),
    );

    for (const config of queue) {
      if (!found.has(config)) {
        found.add(config);
        queue.push(...(this.facts(config)?.references ?? []));
      }
    }

    return [...found];
  }

  exists(config: string): boolean {
    return this.facts(config) !== undefined;
  }

  hasReferences(config: string): boolean {
    return this.facts(config)?.hasReferences === true;
  }

  lists(config: string, file: string): boolean {
    return this.namesFiles(config) && this.facts(config)?.listed.has(file) === true;
  }

  listsTests(config: string): boolean {
    return [...(this.facts(config)?.listed ?? [])].some(isTestFile);
  }

  takesAsLastResort(config: string, file: string): boolean {
    return (
      posix.basename(config) === DEFAULT_PROJECT_NAME &&
      !this.namesFiles(config) &&
      this.facts(config)?.listed.has(file) === true
    );
  }

  reaches(config: string, file: string): boolean {
    return this.walks.get(config)?.seen.has(file) === true;
  }

  async walk(config: string, wanted: readonly string[], signal?: AbortSignal): Promise<void> {
    const facts = this.facts(config);
    const earlier = this.walks.get(config);
    const isKnown =
      earlier?.isComplete === true || wanted.every((file) => this.reaches(config, file));

    if (facts === undefined || isKnown || !this.namesFiles(config)) {
      return;
    }

    const seen = new Set<string>();
    const isDone = (): boolean => wanted.every((file) => seen.has(file));

    await this.followImports({ config, facts, seen, isDone }, signal);
    this.walks.set(config, { seen, isComplete: !isDone() });
  }

  private async followImports(
    walk: { config: string; facts: ConfigFacts; seen: Set<string>; isDone: () => boolean },
    signal: AbortSignal | undefined,
  ): Promise<void> {
    const resolution = createCheckoutResolution({ ...this.place, project: walk.config });
    const project = new Project({
      compilerOptions: walk.facts.options,
      resolutionHost: resolution.factory,
    });

    const dependenciesOf = (file: ts.SourceFile): string[] => {
      const own = resolution
        .dependenciesOf(file)
        .filter((path) => !slashed(path).split('/').includes('node_modules'));

      for (const path of own) {
        walk.seen.add(this.relative(path) ?? path);
      }

      return own;
    };

    const seeds = [...walk.facts.listed]
      .map((file) => `${this.place.root}/${file}`)
      .filter((path) => ts.sys.fileExists(path));

    await loadInChunks(
      project,
      { seeds, dependenciesOf },
      {
        chunkSize: CHUNK_SIZE,
        isDone: walk.isDone,
        ...(signal !== undefined ? { signal } : {}),
      },
    );
  }

  private namesFiles(config: string): boolean {
    const naming = this.facts(config)?.naming ?? Naming.none;

    return (
      naming === Naming.files ||
      (naming === Naming.excludeOnly && !isBaseConfig(config) && !this.isSharedBase(config))
    );
  }

  private isSharedBase(config: string): boolean {
    return [...this.configs].some(
      ([other, facts]) =>
        posix.dirname(other) !== posix.dirname(config) &&
        facts?.extendedConfigs.includes(config) === true,
    );
  }

  private facts(config: string): ConfigFacts | undefined {
    if (!this.configs.has(config)) {
      this.configs.set(config, this.read(config));
    }

    return this.configs.get(config);
  }

  private read(config: string): ConfigFacts | undefined {
    const { parsed, readFiles } = readConfig({ ...this.place, project: config });

    if (this.exactPath(config) === undefined || parsed === undefined) {
      return undefined;
    }

    const relative = (paths: readonly string[]): string[] =>
      paths.flatMap((path) => this.relative(path) ?? []);
    const references = parsed.projectReferences ?? [];

    return {
      options: parsed.options,
      naming: namingOf(parsed.raw),
      listed: new Set(relative(parsed.fileNames)),
      references: relative(
        references.map((reference) => ts.resolveProjectReferencePath(reference)),
      ).flatMap((path) => this.exactPath(path) ?? []),
      hasReferences: references.length > 0,
      extendedConfigs: relative(readFiles),
    };
  }

  private exactPath(path: string): string | undefined {
    return findWithExactCase(this.place.root, path, (dir) => this.list(dir));
  }

  private namesIn(folder: string): readonly string[] {
    return this.list(folder === '' ? this.place.root : `${this.place.root}/${folder}`);
  }

  private list(dir: string): readonly string[] {
    const known = this.listings.get(dir);

    if (known !== undefined) {
      return known;
    }

    let names: string[];

    try {
      names = readdirSync(dir);
    } catch (error) {
      if (!isMissing(error)) {
        throw error;
      }

      names = [];
    }

    this.listings.set(dir, names);

    return names;
  }

  private relative(path: string): string | undefined {
    const prefix = `${this.place.root}/`;

    return slashed(path).startsWith(prefix) ? slashed(path).slice(prefix.length) : undefined;
  }
}
