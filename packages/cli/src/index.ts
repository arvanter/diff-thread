#!/usr/bin/env node
import { fileURLToPath } from 'node:url';
import { analyze, buildReviewPackage, type VcsAdapter } from '@diffthread/core';
import * as git from '@diffthread/vcs-git';
import { openBrowser } from './open-browser.js';
import { editorProcessFor, openInEditor } from './open-in-editor.js';
import { run } from './program.js';
import { rememberRoot } from './remember-root.js';
import { terminalWindow } from './terminal-host.js';

const gitAdapter: VcsAdapter = {
  resolveRevisions: git.resolveRevisions,
  getUnifiedDiff: git.getUnifiedDiff,
};

const adapter = rememberRoot(gitAdapter, git.findRevisions);

void run(process.argv, {
  analyze,
  buildReviewPackage,
  ...adapter,
  cwd: () => process.cwd(),
  now: () => performance.now(),
  stdout: (text) => process.stdout.write(text),
  stderr: (text) => process.stderr.write(text),
  terminal: {
    input: process.stdin,
    window: () => terminalWindow(process.stderr, process.env),
  },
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
