// @ts-check
import js from '@eslint/js';
import stylistic from '@stylistic/eslint-plugin';
import tseslint from 'typescript-eslint';

const determinismSyntax = [
  {
    selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
    message: 'No wall-clock time here: the same input gives the same output, whenever it runs.',
  },
  {
    selector: "NewExpression[callee.name='Date']",
    message: 'No wall-clock time here: the same input gives the same output, whenever it runs.',
  },
  {
    selector: "CallExpression[callee.name='Date']",
    message: 'No wall-clock time here: the same input gives the same output, whenever it runs.',
  },
  {
    selector: "MemberExpression[object.name='performance']",
    message:
      'No clock here: a caller that wants timings reads it itself, as with AnalyzeOptions.onStage.',
  },
  {
    selector: "MemberExpression[object.name='process'][property.name='hrtime']",
    message:
      'No clock here: a caller that wants timings reads it itself, as with AnalyzeOptions.onStage.',
  },
  {
    selector: "CallExpression[callee.object.name='Math'][callee.property.name='random']",
    message: 'No randomness here: same input, same output.',
  },
  {
    selector: "CallExpression[callee.property.name='localeCompare']",
    message:
      'localeCompare depends on the runtime locale; compare by code point with an explicit tie-break.',
  },
];

const sameInEveryBrowser = '/^(abs|ceil|floor|max|min|round|sign|trunc)$/';

const roundingSyntax = [
  `:not(MemberExpression[computed=false][property.name=${sameInEveryBrowser}]) > Identifier[name='Math']`,
  "BinaryExpression[operator='**']",
  "AssignmentExpression[operator='**=']",
].map((selector) => ({
  selector,
  message:
    'Browsers may round this differently, and then the same change gets another map. Places and lines may use only Math.abs, ceil, floor, max, min, round, sign and trunc.',
}));

const notTheSameEverywhere = {
  selector: 'Identifier[name=/^(Date|performance|crypto|Intl|localeCompare|toLocale.*)$/]',
  message:
    'Places and lines may not depend on a clock, on chance or on the language of the browser.',
};

const coreBoundarySyntax = [
  {
    selector: 'ImportExpression[source.value=/vcs-git/]',
    message: 'core must not depend on vcs-git, not even via dynamic import().',
  },
  {
    selector: 'TSImportType[argument.literal.value=/vcs-git/]',
    message: 'core must not depend on vcs-git, not even via import() types.',
  },
];

const rawHtmlNames =
  '/^(dangerouslySetInnerHTML|innerHTML|outerHTML|insertAdjacentHTML|insertHTML|setHTMLUnsafe|parseHTMLUnsafe|createContextualFragment|srcdoc|srcDoc|DOMParser)$/';
const documentWrite = '/^(write|writeln)$/';
const documentNames = '/^(document|ownerDocument|contentDocument)$/';
const rawHtmlMessage =
  'The page shows code as text only: raw HTML could run code from the change under review.';

const rawHtmlSyntax = [
  `Identifier[name=${rawHtmlNames}]`,
  `JSXIdentifier[name=${rawHtmlNames}]`,
  `MemberExpression > Literal.property[value=${rawHtmlNames}]`,
  `MemberExpression > TemplateLiteral.property > TemplateElement[value.raw=${rawHtmlNames}]`,
  `Property > Literal.key[value=${rawHtmlNames}]`,
  `Property > TemplateLiteral.key > TemplateElement[value.raw=${rawHtmlNames}]`,
  `CallExpression > Literal.arguments[value=${rawHtmlNames}]`,
  `MemberExpression[object.name='document'][property.name=${documentWrite}]`,
  `MemberExpression[object.property.name=${documentNames}][property.name=${documentWrite}]`,
  `MemberExpression[object.name='document'] > Literal.property[value=${documentWrite}]`,
  `VariableDeclarator[init.name='document'] > ObjectPattern > Property[key.name=${documentWrite}]`,
].map((selector) => ({ selector, message: rawHtmlMessage }));

const pageCoreMessage =
  'The page may import core only through @diffthread/core/types: the rest of core needs Node (docs/ARCHITECTURE.md#core-types).';

const pageCoreModules =
  '/^@diffthread\\/core(?!\\/types$)|\\/core\\/(src|dist)\\/|^(\\.\\.\\/){2,}core(\\/|$)/';

const pageCoreSyntax = [
  `ImportExpression[source.value=${pageCoreModules}]`,
  "ImportExpression[source.type!='Literal']",
  `TSImportType[argument.literal.value=${pageCoreModules}]`,
].map((selector) => ({ selector, message: pageCoreMessage }));

export default tseslint.config(
  {
    ignores: [
      '**/dist/**',
      '**/node_modules/**',
      '**/test-results/**',
      '**/playwright-report/**',
      'fixtures/**',
      '.ai/**',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: {
      parserOptions: {
        project: [
          './packages/core/tsconfig.test.json',
          './packages/cli/tsconfig.test.json',
          './packages/vcs-git/tsconfig.test.json',
          './packages/web/tsconfig.test.json',
        ],
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },

  {
    plugins: { '@stylistic': stylistic },
    rules: {
      '@stylistic/line-comment-position': ['error', { position: 'above' }],
      '@stylistic/padding-line-between-statements': [
        'error',
        { blankLine: 'always', prev: ['const', 'let', 'var'], next: '*' },
        { blankLine: 'any', prev: ['const', 'let', 'var'], next: ['const', 'let', 'var'] },
        { blankLine: 'always', prev: '*', next: 'block-like' },
        { blankLine: 'always', prev: 'block-like', next: '*' },
        { blankLine: 'always', prev: '*', next: ['return', 'throw'] },
        { blankLine: 'always', prev: 'import', next: '*' },
        { blankLine: 'any', prev: 'import', next: 'import' },
      ],

      complexity: ['error', 10],
      'max-depth': ['error', 3],
      'max-params': ['error', 3],
      'max-lines-per-function': [
        'error',
        { max: 60, skipBlankLines: true, skipComments: true, IIFEs: true },
      ],
      'max-nested-callbacks': ['error', 3],
      'no-nested-ternary': 'error',
      'no-else-return': ['error', { allowElseIf: false }],
      'no-lonely-if': 'error',
      'no-param-reassign': 'error',
      curly: ['error', 'all'],
      eqeqeq: ['error', 'always'],
      'prefer-template': 'error',
      'object-shorthand': 'error',
      'no-useless-rename': 'error',

      '@typescript-eslint/explicit-function-return-type': [
        'error',
        { allowExpressions: true, allowTypedFunctionExpressions: true },
      ],
      '@typescript-eslint/consistent-type-imports': [
        'error',
        { prefer: 'type-imports', fixStyle: 'inline-type-imports' },
      ],
      '@typescript-eslint/consistent-type-definitions': ['error', 'interface'],
      '@typescript-eslint/naming-convention': [
        'error',
        { selector: 'typeLike', format: ['PascalCase'], leadingUnderscore: 'allow' },
        {
          selector: 'variable',
          format: ['camelCase', 'UPPER_CASE', 'PascalCase'],
          leadingUnderscore: 'allow',
        },
        { selector: 'function', format: ['camelCase'] },
        { selector: 'parameter', format: ['camelCase'], leadingUnderscore: 'allow' },
      ],
      '@typescript-eslint/switch-exhaustiveness-check': [
        'error',
        { considerDefaultExhaustiveForUnions: true },
      ],

      '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true }],

      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-explicit-any': 'error',
    },
  },
  {
    files: ['packages/*/test/**'],
    rules: {
      'max-lines-per-function': 'off',
      'max-nested-callbacks': 'off',
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/require-await': 'off',
    },
  },
  {
    files: ['**/*.js'],
    ...tseslint.configs.disableTypeChecked,
  },

  {
    files: [
      'packages/cli/src/format-*.ts',
      'packages/cli/src/line-ranges.ts',
      'packages/cli/src/printable.ts',
    ],
    rules: {
      'no-restricted-syntax': ['error', ...determinismSyntax],
      '@typescript-eslint/require-array-sort-compare': ['error', { ignoreStringArrays: false }],
    },
  },
  {
    files: ['packages/web/src/**'],
    rules: {
      'no-restricted-syntax': ['error', ...rawHtmlSyntax, ...pageCoreSyntax],
      'no-restricted-imports': [
        'error',
        {
          paths: [{ name: '@diffthread/core', message: pageCoreMessage }],
          patterns: [
            {
              group: ['@diffthread/core/*', '!@diffthread/core/types'],
              message: pageCoreMessage,
            },
            { group: ['**/core/src/**', '**/core/dist/**'], message: pageCoreMessage },
            { regex: '^(\\.\\./){2,}core(/|$)', message: pageCoreMessage },
          ],
        },
      ],
    },
  },
  {
    files: [
      'packages/web/src/map/boxes/**',
      'packages/web/src/map/{fit-text,layout}.ts',
      'packages/web/src/map/movement/{curve,pieces}.ts',
      'packages/web/src/map/pick/line-words.ts',
      'packages/web/src/model/{card-links,file-groups,group-links,links-past,placed-code,reviewed}.ts',
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...rawHtmlSyntax,
        ...pageCoreSyntax,
        ...determinismSyntax,
        ...roundingSyntax,
        notTheSameEverywhere,
      ],
      '@typescript-eslint/require-array-sort-compare': ['error', { ignoreStringArrays: false }],
    },
  },
  {
    files: ['packages/core/src/**'],
    rules: {
      'no-restricted-syntax': ['error', ...determinismSyntax, ...coreBoundarySyntax],
      '@typescript-eslint/require-array-sort-compare': ['error', { ignoreStringArrays: false }],
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@diffthread/vcs-git',
              message:
                'core must not depend on vcs-git; take a VcsAdapter instead (docs/ARCHITECTURE.md#vcs-boundary).',
            },
          ],
          patterns: [
            { group: ['@diffthread/vcs-git/*'], message: 'core must not depend on vcs-git.' },
            { group: ['**/vcs-git/**'], message: 'core must not reach into vcs-git by path.' },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/vcs-git/src/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@diffthread/core',
              message:
                'vcs-git must not import core; match the VcsAdapter shape structurally (docs/ARCHITECTURE.md#vcs-boundary).',
            },
          ],
          patterns: [
            { group: ['@diffthread/core/*'], message: 'vcs-git must not import core.' },
            { group: ['**/core/**'], message: 'vcs-git must not reach into core by path.' },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ImportExpression[source.value=/@diffthread\\/core/]',
          message: 'vcs-git must not import core, not even via dynamic import().',
        },
      ],
    },
  },
);
