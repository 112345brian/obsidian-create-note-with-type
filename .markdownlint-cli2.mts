import type { MarkdownlintCli2ConfigurationSchema } from 'obsidian-dev-utils/ScriptUtils/markdownlint/@types/markdownlint-cli2-config-schema';

import { obsidianDevUtilsConfig } from 'obsidian-dev-utils/ScriptUtils/markdownlint/markdownlint-cli2-config';

export const config: MarkdownlintCli2ConfigurationSchema = {
  ...obsidianDevUtilsConfig,
  // Towncrier fragments are pieces of CHANGELOG.md, so they have no heading.
  ignores: [...obsidianDevUtilsConfig.ignores ?? [], 'changelog.d/+*.md']
};
