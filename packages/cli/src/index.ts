#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import {
  analyze,
  buildReviewPackage,
  type ResolvedRevisions,
  type VcsAdapter,
  type VcsResolveRevisionsOptions,
} from '@diffthread/core';
import * as git from '@diffthread/vcs-git';
import { openBrowser } from './open-browser.js';
import { editorProcessFor, openInEditor } from './open-in-editor.js';
import { run } from './program.js';
import { rememberRoot } from './remember-root.js';

const gitAdapter: VcsAdapter = {
  resolveRevisions: git.resolveRevisions,
  getUnifiedDiff: git.getUnifiedDiff,
};

const adapter = rememberRoot(gitAdapter);

/* eslint-disable @typescript-eslint/no-unnecessary-type-parameters -- comparing two generic signatures is how TypeScript checks type identity */
type Equals<A, B> =
  (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
/* eslint-enable @typescript-eslint/no-unnecessary-type-parameters */
type _AssertTrue<T extends true> = T;
export type _VcsGitMatchesCore = [
  _AssertTrue<Equals<git.ResolveRevisionsOptions, VcsResolveRevisionsOptions>>,
  _AssertTrue<Equals<git.ResolvedRevisions, ResolvedRevisions>>,
  _AssertTrue<Equals<typeof git.resolveRevisions, VcsAdapter['resolveRevisions']>>,
  _AssertTrue<Equals<typeof git.getUnifiedDiff, VcsAdapter['getUnifiedDiff']>>,
];

void run(process.argv, {
  analyze,
  buildReviewPackage,
  ...adapter,
  cwd: () => process.cwd(),
  now: () => performance.now(),
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
  signals: {
    on: (signal, listener) => process.on(signal, listener),
    off: (signal, listener) => process.off(signal, listener),
    exit: (code) => process.exit(code),
  },
  setExitCode: (code) => {
    process.exitCode = code;
  },
  pageFolder: fileURLToPath(new URL('page/', import.meta.url)),
  openBrowser: async (url) => openBrowser(url),
  openInEditor: async (place) => openInEditor(place, editorProcessFor(adapter.repoRoot())),
});
