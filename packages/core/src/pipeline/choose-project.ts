import { posix } from 'node:path';
import { FileDiffStatus, Side, type FileDiff, type ResolvedRevisions } from '../types/index.js';
import { compareCodePoints, slashed } from '../util/index.js';
import { FileRule, isScriptFile, isTestFile, isTestProject, wholeFileRule } from './file-rules.js';
import { ProjectMembers } from './project-members.js';
import { DEFAULT_PROJECT_NAME } from './read-config.js';

export interface ChooseProjectOptions {
  files: readonly FileDiff[];
  revisions: Pick<ResolvedRevisions, 'repoRoot' | 'basePath' | 'headPath'>;
  signal?: AbortSignal;
}

export interface CandidateProject {
  /** The tsconfig, repo-relative with forward slashes. */
  project: string;
  /** The changed files this project is the nearest one of. */
  changedFiles: number;
  /** The changed files that are in it, those with a nearer project included. */
  heldFiles: number;
}

export interface ProjectChoice {
  projects: CandidateProject[];
  totalFiles: number;
}

interface ChangedFile {
  path: string;
  side: Side;
}

interface ChangedCode {
  product: ChangedFile[];
  tests: ChangedFile[];
}

const MOST_PROJECTS_TO_FOLLOW = 8;
const WAY_OUT = 'pass --project <path> to say which tsconfig to use';

function changedCode(files: readonly FileDiff[]): ChangedCode {
  const code = files
    .map(({ status, oldPath, newPath }): ChangedFile =>
      status === FileDiffStatus.deleted
        ? { path: oldPath, side: Side.base }
        : { path: newPath, side: Side.head },
    )
    .filter(({ path }) => isScriptFile(path))
    .sort((left, right) => compareCodePoints(left.path, right.path));
  const withRule = (rule: FileRule | undefined): ChangedFile[] =>
    code.filter(({ path }) => wholeFileRule(path) === rule);

  return { product: withRule(undefined), tests: withRule(FileRule.test) };
}

function commonFolders(left: readonly string[], right: readonly string[]): number {
  const different = left.findIndex((folder, index) => folder !== right[index]);

  return different === -1 ? left.length : different;
}

function foldersOf(path: string): string[] {
  return path.split('/').slice(0, -1);
}

function lowestCommonFolder(files: readonly ChangedFile[]): string[] {
  const [first = [], ...rest] = files.map(({ path }) => foldersOf(path));

  return rest.reduce((common, folders) => common.slice(0, commonFolders(common, folders)), first);
}

class Candidates {
  private readonly sides: Record<Side, ProjectMembers>;
  private configs: readonly string[] = [];
  private open: readonly string[] = [];

  constructor(
    revisions: ChooseProjectOptions['revisions'],
    private readonly signal: AbortSignal | undefined,
  ) {
    const checkout = slashed(revisions.repoRoot);

    this.sides = {
      [Side.base]: new ProjectMembers({
        side: Side.base,
        root: slashed(revisions.basePath),
        checkout,
      }),
      [Side.head]: new ProjectMembers({
        side: Side.head,
        root: slashed(revisions.headPath),
        checkout,
      }),
    };
  }

  async lookFor(files: readonly ChangedFile[]): Promise<void> {
    const found = files.flatMap(({ path, side }) => this.sides[side].configsFor(path));

    this.configs = [...new Set([...this.configs, ...found])].sort(compareCodePoints);

    for (const config of this.configs) {
      this.sides[Side.base].exists(config);
      this.sides[Side.head].exists(config);
    }

    this.open = this.configs.filter((config) => this.whyNotOpenable(config) === undefined);

    const ofTests = this.open.filter(isTestProject);
    const others = this.open.filter((config) => !isTestProject(config));
    const listedBy = (configs: readonly string[], file: ChangedFile): boolean =>
      configs.some((config) => this.lists(config, file));
    const unlisted = files.filter((file) => !listedBy(others, file));

    await this.follow(unlisted.filter((file) => !listedBy(ofTests, file)));
    await this.follow(
      unlisted.filter((file) => !isTestFile(file.path) && listedBy(ofTests, file)),
      others,
    );
  }

  async follow(files: readonly ChangedFile[], configs = this.open): Promise<void> {
    for (const config of configs) {
      for (const side of [Side.base, Side.head]) {
        const wanted = files.filter((file) => file.side === side && !this.lists(config, file));

        if (wanted.length > 0) {
          await this.sides[side].walk(
            config,
            wanted.map(({ path }) => path),
            this.signal,
          );
        }
      }
    }
  }

  whyNotOpenable(config: string): string | undefined {
    const sides = Object.values(this.sides);
    const missing = sides.find((members) => !members.exists(config));

    if (sides.some((members) => members.hasReferences(config))) {
      return 'it has project references';
    }

    return missing === undefined ? undefined : `it is not there in ${missing.side}`;
  }

  lists(config: string, { path, side }: ChangedFile): boolean {
    return this.sides[side].lists(config, path);
  }

  listsTests(config: string): boolean {
    return this.sides[Side.head].listsTests(config);
  }

  holders(file: ChangedFile): string[] {
    const holding = this.holdersAmong(this.open, file);
    const others = isTestFile(file.path) ? [] : holding.filter((config) => !isTestProject(config));

    return others.length > 0 ? others : holding;
  }

  allHolders(file: ChangedFile): string[] {
    return this.holdersAmong(this.configs, file);
  }

  private holdersAmong(configs: readonly string[], { path, side }: ChangedFile): string[] {
    const members = this.sides[side];
    const holding = configs.filter(
      (config) => members.lists(config, path) || members.reaches(config, path),
    );

    return holding.length > 0
      ? holding
      : configs.filter((config) => members.takesAsLastResort(config, path));
  }

  nearest(projects: readonly string[], files: readonly ChangedFile[]): string | undefined {
    const place = lowestCommonFolder(files);
    const ranks = new Map(projects.map((project) => [project, this.rank(project, files, place)]));

    return [...projects].sort((left, right) => {
      const ofRight = ranks.get(right) ?? [];
      const difference = (ranks.get(left) ?? [])
        .map((value, index) => value - (ofRight[index] ?? 0))
        .find((value) => value !== 0);

      return difference ?? compareCodePoints(left, right);
    })[0];
  }

  private rank(project: string, files: readonly ChangedFile[], place: readonly string[]): number[] {
    const folders = foldersOf(project);

    return [
      files.every((file) => this.lists(project, file)) ? 0 : 1,
      -commonFolders(folders, place),
      folders.length,
      this.listsTests(project) ? 1 : 0,
      posix.basename(project) === DEFAULT_PROJECT_NAME ? 0 : 1,
    ];
  }
}

async function filesThatCount(
  { product, tests }: ChangedCode,
  candidates: Candidates,
): Promise<ChangedFile[]> {
  await candidates.lookFor(product);

  const isHelper = (file: ChangedFile): boolean => {
    const holders = candidates.allHolders(file);

    return holders.length > 0 && holders.every(isTestProject);
  };

  const others = product.filter((file) => !isHelper(file));

  if (others.some((file) => candidates.allHolders(file).length > 0)) {
    return others;
  }

  await candidates.lookFor(tests);

  return [...product, ...tests];
}

function holdingAll(candidates: Candidates, files: readonly ChangedFile[]): string[] {
  const [first, ...rest] = files.map((file) => new Set(candidates.holders(file)));

  return [...(first ?? [])].filter((project) => rest.every((holders) => holders.has(project)));
}

function nearestOfEach(candidates: Candidates, files: readonly ChangedFile[]): Map<string, number> {
  const counts = new Map<string, number>();

  for (const file of files) {
    const nearest = candidates.nearest(candidates.holders(file), [file]);

    if (nearest !== undefined) {
      counts.set(nearest, (counts.get(nearest) ?? 0) + 1);
    }
  }

  return counts;
}

async function projectsFor(
  candidates: Candidates,
  files: readonly ChangedFile[],
): Promise<Map<string, number>> {
  const listingAll = holdingAll(candidates, files).filter((project) =>
    files.every((file) => candidates.lists(project, file)),
  );
  let one = candidates.nearest(listingAll, files);

  if (one === undefined && nearestOfEach(candidates, files).size <= MOST_PROJECTS_TO_FOLLOW) {
    await candidates.follow(files);
    one = candidates.nearest(holdingAll(candidates, files), files);
  }

  return one === undefined ? nearestOfEach(candidates, files) : new Map([[one, files.length]]);
}

function notHeldError(candidates: Candidates, files: readonly ChangedFile[]): Error {
  const closed = [...new Set(files.flatMap((file) => candidates.allHolders(file)))].sort(
    compareCodePoints,
  );

  if (closed.length > 0) {
    const reasons = closed.map(
      (project) => `${project} (${candidates.whyNotOpenable(project) ?? 'unknown reason'})`,
    );

    return new Error(
      `the changed code is only in projects that can't be opened: ${reasons.join(', ')}; ${WAY_OUT}`,
    );
  }

  const count =
    files.length === 1
      ? 'the changed code file is not in a project'
      : `none of the ${String(files.length)} changed code files is in a project`;

  return new Error(`${count}: no tsconfig above lists or imports it; ${WAY_OUT}`);
}

export async function chooseProject(options: ChooseProjectOptions): Promise<ProjectChoice> {
  options.signal?.throwIfAborted();

  const code = changedCode(options.files);

  if (code.product.length + code.tests.length === 0) {
    const setAside = options.files.some(({ newPath, oldPath }) =>
      [newPath, oldPath].some(isScriptFile),
    );
    const except = setAside ? ' apart from configs of tools and generated files' : '';

    throw new Error(
      `no TypeScript or JavaScript code changed${except}, so there is no project to choose; ${WAY_OUT}`,
    );
  }

  const candidates = new Candidates(options.revisions, options.signal);
  const files = await filesThatCount(code, candidates);
  const held = files.filter((file) => candidates.holders(file).length > 0);

  if (held.length === 0) {
    throw notHeldError(candidates, files);
  }

  const projects = [...(await projectsFor(candidates, held))].map(
    ([project, changedFiles]): CandidateProject => ({
      project,
      changedFiles,
      heldFiles: held.filter((file) => candidates.holders(file).includes(project)).length,
    }),
  );

  return {
    projects: projects.sort(
      (left, right) =>
        right.changedFiles - left.changedFiles || compareCodePoints(left.project, right.project),
    ),
    totalFiles: files.length,
  };
}
