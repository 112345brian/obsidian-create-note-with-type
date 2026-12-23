import type { Linter } from 'eslint';

import { defineEslintConfigs } from '@mnaoumov/obsidian-dev-toolkit/linters/eslint-config';

export const configs: Linter.Config[] = [
  ...defineEslintConfigs(),
  {
    // Naming and layout preferences of the library's own code base; adopting
    // them would rename files or locals, or change UI text.
    rules: {
      // Flags `this` of a `PluginBase` subclass, whose type is built by a mixin.
      '@typescript-eslint/no-unsafe-class-instance-assignment': 'off',
      // Both would change UI text.
      'obsidian-dev-toolkit/no-user-facing-frontmatter': 'off',
      'obsidian-dev-toolkit/plugin-name-as-code-in-ui': 'off',
      'typescript-dev-toolkit/require-multiline-jsdoc': 'off',
      'unicorn/consistent-boolean-name': 'off',
      'unicorn/filename-case': 'off',
      'unicorn/name-replacements': 'off',
      'unicorn/prefer-continue': 'off',
      'unicorn/prefer-early-return': 'off',
      'unicorn/prefer-ternary': 'off',
      'unicorn/single-line-block-comment-style': 'off'
    }
  }
];
