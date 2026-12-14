import { describe, expect, it } from 'vitest';
import { FileRule, isScriptFile, isTestFile, wholeFileRule } from '../src/pipeline/file-rules.js';

describe('wholeFileRule', () => {
  it.each([
    'package-lock.json',
    'npm-shrinkwrap.json',
    'pnpm-lock.yaml',
    'yarn.lock',
    'bun.lock',
    'bun.lockb',
    'deno.lock',
    'apps/web/pnpm-lock.yaml',
  ])('%s is a lockfile', (path) => {
    expect(wholeFileRule(path)).toBe(FileRule.lockfile);
  });

  it.each([
    'src/api.generated.ts',
    'src/schema.gen.ts',
    'public/app.min.js',
    'public/site.min.css',
    'dist/app.js.map',
    'src/proto/user_pb.ts',
    'src/proto/user_pb.js',
    'src/proto/user.pb.ts',
    'src/generated/client.ts',
    'src/__generated__/types.ts',
    'Views/Home.g.cs',
    'Views/Home.g.i.cs',
    'Forms/Main.Designer.cs',
    'Migrations/AppDbModelSnapshot.cs',
    'Service References/Billing/Reference.cs',
    'Connected Services/Billing/Reference.cs',
  ])('%s is generated', (path) => {
    expect(wholeFileRule(path)).toBe(FileRule.generated);
  });

  it.each([
    'package.json',
    'packages/core/package.json',
    'tsconfig.json',
    'tsconfig.app.json',
    'jsconfig.json',
    'vite.config.ts',
    'eslint.config.js',
    'jest.config.cjs',
    'tailwind.config.mjs',
    'vitest.config.mts',
    'webpack.prod.config.js',
    'playwright.config.ts',
    'packages/web/next.config.mjs',
    'renovate.config.json',
    '.prettierrc',
    '.eslintrc.json',
    '.babelrc.js',
    '.prettierrc.cjs',
    '.prettierrc.mjs',
    '.stylelintrc.yaml',
    '.lintstagedrc.yml',
    '.editorconfig',
    'angular.json',
    'nx.json',
    'pnpm-workspace.yaml',
  ])('%s is config', (path) => {
    expect(wholeFileRule(path)).toBe(FileRule.config);
  });

  it.each([
    'src/cart.test.ts',
    'src/cart.spec.tsx',
    'src/cart.test.mjs',
    'src/cart.spec.JS',
    'src/__tests__/helpers.ts',
    'src/__tests__/data.json',
    'src/__snapshots__/cart.test.ts.snap',
    'test/output.snap',
    'e2e/app.e2e-spec.ts',
    'src/cart_test.ts',
    'cypress/e2e/login.cy.ts',
    'src/__mocks__/api.ts',
  ])('%s is a test file', (path) => {
    expect(wholeFileRule(path)).toBe(FileRule.test);
    expect(isTestFile(path)).toBe(true);
  });

  it.each([
    'src/latest.ts',
    'src/contest.ts',
    'src/attest_x.ts',
    'src/fancy.ts',
    'src/test/helpers.ts',
    'src/test/x.ts',
    'src/my.configuration.ts',
    'app.config.cts',
    'src/app/app.config.ts',
    'src/config/database.config.ts',
    'src/Foo.SPEC.ts',
    'src/cart.test.md',
    'src/Generated/client.ts',
    'src/generated.ts',
    'src/regenerated/client.ts',
    'src/Package.json',
    'src/mytsconfig.json',
    'src/config.ts',
    'src/Reference.cs',
    'Service References.cs',
    'src/lockfile.ts',
    '.gitignore',
    '.gitattributes',
    'README.md',
    'src/app.ts',
  ])('%s matches no rule', (path) => {
    expect(wholeFileRule(path)).toBeUndefined();
    expect(isTestFile(path)).toBe(false);
  });

  it('gives a path matching several rules the earliest: lockfile, generated, config, test', () => {
    expect(wholeFileRule('src/generated/yarn.lock')).toBe(FileRule.lockfile);
    expect(wholeFileRule('src/__tests__/api.generated.ts')).toBe(FileRule.generated);
    expect(wholeFileRule('src/generated/vite.config.ts')).toBe(FileRule.generated);
    expect(wholeFileRule('src/__tests__/package.json')).toBe(FileRule.config);
    expect(wholeFileRule('src/__tests__/vite.config.ts')).toBe(FileRule.config);
  });

  it('matches folder names on whole segments only, never across a slash', () => {
    expect(wholeFileRule('src/generated')).toBeUndefined();
    expect(wholeFileRule('src/not__tests__/a.ts')).toBeUndefined();
    expect(wholeFileRule('a.test/b.ts')).toBeUndefined();
  });
});

describe('isScriptFile', () => {
  it.each([
    ['src/a.ts', true],
    ['src/a.tsx', true],
    ['src/a.d.ts', true],
    ['src/a.mts', true],
    ['src/a.cjs', true],
    ['src/a.JSX', true],
    ['src/a.json', false],
    ['src/a.html', false],
    ['src/a.ts.snap', false],
  ])('%s → %s', (path, expected) => {
    expect(isScriptFile(path)).toBe(expected);
  });
});
