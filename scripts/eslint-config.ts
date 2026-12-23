import type { Linter } from 'eslint';

// eslint-disable-next-line import-x/no-rename-default -- The plugin's own documented import name.
import obsidianmd from 'eslint-plugin-obsidianmd';
import { defineEslintConfigs } from 'obsidian-dev-utils/script-utils/linters/eslint-config';

/**
 * Obsidian-dev-utils bundles an older eslint-plugin-obsidianmd than the one this
 * plugin is checked against, so swap in the newer one and add its rules.
 */
const libraryConfigs: Linter.Config[] = defineEslintConfigs().map((config) => {
  if (!config.plugins?.['obsidianmd']) {
    return config;
  }
  const rules = Object.entries(config.rules ?? {}).filter(([name]) => !name.startsWith('obsidianmd/') || Object.hasOwn(obsidianmd.rules, name.slice('obsidianmd/'.length)));
  return { ...config, plugins: { ...config.plugins, obsidianmd }, rules: Object.fromEntries(rules) };
});

const recommended = [...obsidianmd.configs.recommended as Iterable<Linter.Config>];
const obsidianRules = Object.fromEntries(
  recommended.flatMap((config) => Object.entries(config.rules ?? {})).filter(([name]) => name.startsWith('obsidianmd/') && name !== 'obsidianmd/validate-manifest' && name !== 'obsidianmd/validate-license')
);

export const configs: Linter.Config[] = [
  ...libraryConfigs,
  {
    files: ['src/**/*.ts'],
    plugins: { obsidianmd },
    rules: obsidianRules
  },
  {
    // Naming and layout preferences of the library's own code base; adopting
    // them would rename every file and most locals without changing behavior.
    rules: {
      // Flags `this` of a `PluginBase` subclass, whose type is built by a mixin.
      '@typescript-eslint/no-unsafe-class-instance-assignment': 'off',
      'obsidian-dev-utils/require-multiline-jsdoc': 'off',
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
