import { resolve } from 'node:path';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  resolve: {
    alias: {
      // The `obsidian` package ships types only, so tests run against a stub.
      obsidian: resolve(import.meta.dirname, 'src/__mocks__/obsidian.ts')
    }
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
    server: {
      // Inlined so that its `obsidian` imports resolve to the stub too.
      deps: { inline: ['obsidian-dev-utils'] }
    }
  }
});
