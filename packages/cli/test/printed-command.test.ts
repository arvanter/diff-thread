import { describe, expect, it } from 'vitest';
import { commandWithProject, safeToPaste } from '../src/printed-command.js';

const PLAIN = ['packages/web/tsconfig.app.json', 'feat/x', 'a_b+c=d:e-F9', '192'];

const QUOTED = [
  'my app/tsconfig.json',
  'a,b/tsconfig.json',
  '#192',
  'packages/@acme/ui/tsconfig.json',
  'main~3',
  'app/(shop)/[id]/{x}/tsconfig.json',
];

const REFUSED = [
  '',
  '-rf/tsconfig.json',
  'a"b',
  "a'b",
  'a$b',
  'a`b',
  'a%PATH%b',
  'a!b',
  'a^b',
  'a&b',
  'a|b',
  'a;b',
  'a<b',
  'a>b',
  'a*b',
  'a?b',
  'a\\b',
  'a\nb',
  'a\u001b[2Jb',
  'a\u201cb',
  'é',
];

const VIEW = { command: 'view', what: '192', options: [] };
const PROJECT = 'packages/core/tsconfig.json';

describe('what is safe to paste into PowerShell, cmd and bash', () => {
  it.each(PLAIN)('%j stays as it is', (text) => {
    expect(safeToPaste(text)).toBe(text);
  });

  it.each(QUOTED)('%j goes in double quotes', (text) => {
    expect(safeToPaste(text)).toBe(`"${text}"`);
  });

  it.each(REFUSED)('%j is not printed as part of a command', (text) => {
    expect(safeToPaste(text)).toBeUndefined();
  });
});

describe('the full command that opens a project', () => {
  it('has the word and the project', () => {
    expect(commandWithProject(VIEW, PROJECT)).toBe(
      'npx diffthread view 192 --project packages/core/tsconfig.json',
    );
  });

  it('leaves the word out when none was given', () => {
    expect(commandWithProject({ ...VIEW, what: undefined }, PROJECT)).toBe(
      'npx diffthread view --project packages/core/tsconfig.json',
    );
  });

  it('has every option that was given', () => {
    const options = [
      { flag: '--base', value: 'main~3' },
      { flag: '--repo-id', value: 'acme/shop' },
      { flag: '--json' },
    ];

    expect(commandWithProject({ command: 'analyze', what: '#7', options }, 'my app/t.json')).toBe(
      'npx diffthread analyze "#7" --base "main~3" --repo-id acme/shop --json --project "my app/t.json"',
    );
  });

  it('has the address of a pull request without what follows its number, or a name in it', () => {
    const what = 'https://someone:secret@github.com/acme/shop/pull/7/files?w=1&x=2#diff-a';

    expect(commandWithProject({ ...VIEW, what }, PROJECT)).toBe(
      'npx diffthread view https://github.com/acme/shop/pull/7 --project packages/core/tsconfig.json',
    );
  });

  it('is not there when any part of it is not safe', () => {
    const base = [{ flag: '--base', value: 'a$(b)' }];

    expect(commandWithProject(VIEW, 'a"; rm -r x/tsconfig.json')).toBeUndefined();
    expect(commandWithProject({ ...VIEW, what: 'feat/$x' }, PROJECT)).toBeUndefined();
    expect(commandWithProject({ ...VIEW, options: base }, PROJECT)).toBeUndefined();
  });
});
