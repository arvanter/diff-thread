import { beforeAll, describe, expect, it } from 'vitest';
import { PAGE_FILES, pageLint } from './helpers/page-lint.js';

const BANNED = [
  "import { analyze } from '@diffthread/core';",
  "import type { Walkthrough } from '@diffthread/core';",
  "import '@diffthread/core';",
  "export * from '@diffthread/core';",
  "import { analyze } from '@diffthread/core/dist/index.js';",
  "import { analyze } from '../../core/src/index.js';",
  "import { analyze } from '../../../core/dist/index.js';",
  "const core = await import('@diffthread/core');",
  "const core = await import('../../core/src/index.js');",
  "import { analyze } from '../../core';",
  "import { analyze } from '../../../core/index.js';",
  "const core = await import('../../core');",
  'const core = await import(`@diffthread/core`);',
  'const core = await import(name);',
  "type Package = import('@diffthread/core').ReviewPackage;",
  "type Core = typeof import('../../core/src/index.js');",
];

const ALLOWED = [
  "import { symbolIdToKey } from '@diffthread/core/types';",
  "import type { ReviewPackage } from '@diffthread/core/types';",
  "const types = await import('@diffthread/core/types');",
  "type Package = import('@diffthread/core/types').ReviewPackage;",
  "import { App } from './app.js';",
  "import { layout } from './core/layout.js';",
  "import { layout } from '../core/layout.js';",
  "const score = await import('./score.js');",
];

describe.each(PAGE_FILES)('core import lint, in %s', (file) => {
  let ruleHits: (code: string) => number;

  beforeAll(async () => {
    ruleHits = await pageLint(file, 'no-restricted-imports', 'no-restricted-syntax');
  }, 120_000);

  it('reports every import of core except its types', () => {
    expect(BANNED.filter((code) => ruleHits(code) === 0)).toEqual([]);
  });

  it('allows core’s types and the page’s own files', () => {
    expect(ALLOWED.filter((code) => ruleHits(code) > 0)).toEqual([]);
  });
});
