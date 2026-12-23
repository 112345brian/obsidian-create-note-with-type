import type { Linter } from 'eslint';

import { obsidianDevUtilsConfigs } from 'obsidian-dev-utils/ScriptUtils/ESLint/eslint.config';

/**
 * This version of obsidian-dev-utils re-scopes every obsidianmd config except
 * the `package.json` one onto the TypeScript sources. obsidianmd 0.6.0 ships
 * `manifest.json` and `LICENSE` configs too, which would make ESLint read the
 * sources as plain text and report nothing, so drop them until
 * obsidian-dev-utils is upgraded.
 */
function isMisScopedManifestConfig(config: Linter.Config): boolean {
  const parserOptions = config.languageOptions?.['parserOptions'] as Record<string, unknown> | undefined;
  const isUntyped = parserOptions?.['projectService'] === false;
  const isNonJsLanguage = config.language === 'json/json' || config.language === 'obsidianmd/plain-text';
  return (isUntyped || isNonJsLanguage) && !JSON.stringify(config.files ?? []).includes('package.json');
}

const configs: Linter.Config[] = [
  ...obsidianDevUtilsConfigs.filter((config) => !isMisScopedManifestConfig(config)),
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
      'no-shadow': 'off'
    }
  }
];

// eslint-disable-next-line import-x/no-default-export -- ESLint infrastructure requires a default export.
export default configs;
