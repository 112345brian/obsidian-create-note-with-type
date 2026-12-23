import {
  describe,
  expect,
  it
} from 'vitest';

import type { Plugin } from './Plugin.ts';

import { PluginSettingsManager } from './PluginSettingsManager.ts';
import { PluginSettingsTab } from './PluginSettingsTab.ts';

function copy(value: unknown): unknown {
  return JSON.parse(String(JSON.stringify(value)));
}

describe('settings', () => {
  it.each([
    ['without data.json', null],
    ['with data.json', { frontmatterKey: 'kind' }]
  ])('persists a change %s', async (_label, initial) => {
    const disk = { data: initial as null | Record<string, unknown> };
    const fake = {
      app: {},
      loadData: (): Promise<unknown> => Promise.resolve(copy(disk.data)),
      manifest: { id: 'create-note-with-type' },
      saveData: (data: unknown): Promise<void> => {
        disk.data = copy(data) as Record<string, unknown>;
        return Promise.resolve();
      },
      get settings() {
        return manager.settingsWrapper.safeSettings;
      }
    } as Record<string, unknown>;
    const manager = new PluginSettingsManager(fake as unknown as Plugin);
    fake['settingsManager'] = manager;
    await manager.loadFromFile(true);
    await new PluginSettingsTab(fake as unknown as Plugin).setControlValue('commaList', false);
    expect(disk.data?.['commaList']).toBe(false);
  });
});
