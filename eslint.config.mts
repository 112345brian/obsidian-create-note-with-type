import type { Linter } from 'eslint';

import { configs } from './scripts/eslint-config.ts';

const pluginConfigs: Linter.Config[] = [
  ...configs,
  {
    rules: {
      'obsidianmd/ui/sentence-case': [
        'error',
        {
          brands: ['Note Type Creator']
        }
      ]
    }
  },
  {
    // Test code: stubs are empty on purpose, and fixtures are literals.
    files: ['src/**/*.test.ts', 'src/__mocks__/**/*.ts'],
    rules: {
      '@typescript-eslint/explicit-function-return-type': 'off',
      '@typescript-eslint/no-confusing-void-expression': 'off',
      '@typescript-eslint/no-empty-function': 'off',
      '@typescript-eslint/no-extraneous-class': 'off',
      '@typescript-eslint/no-non-null-assertion': 'off',
      'func-style': 'off',
      'no-magic-numbers': 'off',
      'no-nested-ternary': 'off',
      'no-restricted-syntax': 'off',
      'no-shadow': 'off',
      'obsidian-dev-toolkit/require-component-suffix': 'off',
      'obsidianmd/prefer-active-doc': 'off',
      'obsidianmd/prefer-create-el': 'off',
      'typescript-dev-toolkit/prefer-noop-async': 'off',
      'typescript-dev-toolkit/readonly-params-options-result-members': 'off',
      'unicorn/dom-node-dataset': 'off',
      'unicorn/no-nested-ternary': 'off',
      'unicorn/no-top-level-side-effects': 'off',
      'unicorn/no-undeclared-class-members': 'off',
      'unicorn/prefer-dom-node-replace-children': 'off',
      'unicorn/prefer-string-raw': 'off',
      'unicorn/prefer-structured-clone': 'off',
      'unicorn/require-array-join-separator': 'off'
    }
  },
  {
    // Config and script files run in Node and legitimately import Node builtins.
    files: ['vitest.config.ts', 'scripts/**/*.ts'],
    rules: {
      'import-x/no-nodejs-modules': 'off'
    }
  }
];

export default pluginConfigs;
