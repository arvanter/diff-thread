import { mkdir, mkdtemp, realpath, rm, symlink } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { programsOutside } from '../src/programs-outside.js';

let folder: string;
let repo: string;
let tools: string;

beforeAll(async () => {
  folder = await realpath(await mkdtemp(path.join(os.tmpdir(), 'diffthread-programs-')));
  repo = path.join(folder, 'repo');
  tools = path.join(folder, 'tools');
  await mkdir(path.join(repo, 'bin'), { recursive: true });
  await mkdir(tools);
  await symlink(repo, path.join(folder, 'link-to-repo'), 'junction');
  await symlink(tools, path.join(repo, 'link-to-tools'), 'junction');
});

afterAll(async () => {
  await rm(folder, { recursive: true, force: true });
});

function pathOf(...places: string[]): string {
  return places.join(path.delimiter);
}

describe('programsOutside', () => {
  it('keeps the folders outside the repository, in their order', () => {
    const gone = path.join(folder, 'gone');
    const env = { PATH: pathOf(tools, gone, folder), HOME: repo };

    expect(programsOutside(repo, env)).toEqual(env);
  });

  it('leaves out each folder that is in the repository, by its name or by where it leads', () => {
    const inside = [
      repo,
      path.join(repo, 'bin'),
      path.join(repo, 'gone', '.bin'),
      path.join(repo, 'link-to-tools'),
      path.join(folder, 'link-to-repo', 'bin'),
    ];

    expect(programsOutside(repo, { PATH: pathOf(...inside, tools) })).toEqual({ PATH: tools });
    expect(
      programsOutside(path.join(folder, 'link-to-repo'), { PATH: pathOf(...inside, tools) }),
    ).toEqual({ PATH: tools });
  });

  it('leaves out what depends on the folder where a program runs', () => {
    expect(programsOutside(repo, { PATH: pathOf('', '.', 'bin', tools, '') })).toEqual({
      PATH: tools,
    });
  });

  it('reads the variable in any case, as Windows writes it', () => {
    expect(programsOutside(repo, { Path: pathOf(path.join(repo, 'bin'), tools) })).toEqual({
      Path: tools,
    });
  });
});
