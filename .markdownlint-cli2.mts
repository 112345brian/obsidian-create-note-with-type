import { obsidianDevUtilsConfig } from 'obsidian-dev-utils/script-utils/linters/markdownlint-cli2-config';

export const config: typeof obsidianDevUtilsConfig = {
  ...obsidianDevUtilsConfig,
  // Towncrier fragments are pieces of CHANGELOG.md, so they have no heading.
  ignores: [...obsidianDevUtilsConfig.ignores ?? [], 'changelog.d/+*.md']
};
