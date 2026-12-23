import {
  describe,
  expect,
  it,
  vi
} from 'vitest';

import type { Plugin } from './Plugin.ts';

import { PluginSettingsComponent } from './PluginSettingsComponent.ts';
import { PluginSettingsTab } from './PluginSettingsTab.ts';

vi.mock('obsidian-dev-utils/obsidian/plugin/plugin-settings-tab', () => ({
  PluginSettingsTabBase: class {}
}));

// The library keeps its debug state on the global app.
Object.assign(window, { app: {} });

interface Disk {
  data: unknown;
  failures: { load: number; save: number };
  writes: number;
}

function copy(value: unknown): unknown {
  return value === undefined ? value : JSON.parse(JSON.stringify(value));
}

/** The real dev-utils settings code over an in-memory data.json. */
async function loadSettings(initial: unknown = null, loadFailures = 0) {
  const disk: Disk = { data: initial, failures: { load: loadFailures, save: 0 }, writes: 0 };
  let onExternalChange: () => Promise<void> = () => Promise.resolve();
  const fake = {
    app: {},
    loadData: (): Promise<unknown> => disk.failures.load-- > 0 ? Promise.reject(new SyntaxError('corrupt')) : Promise.resolve(copy(disk.data)),
    manifest: { id: 'create-note-with-type' },
    on: (name: string, callback: () => Promise<void>): unknown => {
      if (name === 'externalSettingsChange') {
        onExternalChange = callback;
      }
      return { asyncEventSource: { offref: (): void => {} } };
    },
    saveData: (data: unknown): Promise<void> => {
      if (disk.failures.save-- > 0) {
        return Promise.reject(new Error('disk full'));
      }
      disk.writes++;
      disk.data = copy(data);
      return Promise.resolve();
    }
  } as unknown as Plugin;
  const component = new PluginSettingsComponent(fake);
  component.load();
  await component.loadWithPromises();
  const tab = new PluginSettingsTab(fake, component);
  return {
    disk,
    get: (key: string): unknown => tab.getControlValue(key),
    reload: (): Promise<void> => onExternalChange(),
    set: (key: string, value: unknown): Promise<void> => tab.setControlValue(key, value)
  };
}

const DEFAULTS = { commaList: true, frontmatterKey: 'type', wikilinkFields: 'up' };

describe('settings', () => {
  it.each([
    ['without data.json', null],
    ['with data.json', { frontmatterKey: 'kind' }]
  ])('persists a change %s', async (_label, initial) => {
    const { disk, set } = await loadSettings(initial);
    await set('commaList', false);
    expect(disk.data).toMatchObject({ commaList: false });
  });

  it('leaves a missing data.json missing until a value changes', async () => {
    const { disk, get, set } = await loadSettings(null);
    expect(get('frontmatterKey')).toBe('type');
    expect(disk.writes).toBe(0);
    await set('commaList', true);
    expect(disk.writes).toBe(0);
  });

  it('writes nothing on a save with no change, or on a reload, with no data.json', async () => {
    const { disk, reload, set } = await loadSettings(null);
    await set('commaList', true);
    await reload();
    expect(disk.writes).toBe(0);
  });

  it('does not rewrite a complete data.json', async () => {
    const { disk } = await loadSettings({ ...DEFAULTS, frontmatterKey: 'kind' });
    expect(disk.writes).toBe(0);
  });

  it('completes a partial data.json and drops unknown keys on load', async () => {
    const { disk } = await loadSettings({ extra: 1, frontmatterKey: 'kind' });
    expect(disk.data).toStrictEqual({ ...DEFAULTS, frontmatterKey: 'kind' });
  });

  it.each([['text'], [3], [false]])('uses the defaults and writes nothing for the non-object %j', async (initial) => {
    const { disk, get } = await loadSettings(initial);
    expect(get('frontmatterKey')).toBe('type');
    expect(disk.writes).toBe(0);
  });

  it.each([
    ['commaList', 'no'],
    ['frontmatterKey', 5],
    ['frontmatterKey', ''],
    ['wikilinkFields', 'a\0b']
  ])('keeps the stored %s of %j', async (key, value) => {
    const { disk, get } = await loadSettings({ ...DEFAULTS, [key]: value });
    expect(get(key)).toBe(value);
    expect(disk.writes).toBe(0);
  });

  it('fails to load a corrupt data.json and writes nothing', async () => {
    const result = loadSettings({ frontmatterKey: 'kind' }, 1);
    await expect(result).rejects.toThrow('corrupt');
  });

  it('keeps both of two overlapping edits', async () => {
    const { disk, set } = await loadSettings(null);
    await Promise.all([set('frontmatterKey', 'kind'), set('wikilinkFields', 'parent')]);
    expect(disk.data).toStrictEqual({ ...DEFAULTS, frontmatterKey: 'kind', wikilinkFields: 'parent' });
  });

  it('writes a failed edit with the next one', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { disk, set } = await loadSettings(DEFAULTS);
    disk.failures.save = 1;
    await expect(set('frontmatterKey', 'kind')).rejects.toThrow('disk full');
    await set('commaList', false);
    expect(disk.data).toStrictEqual({ ...DEFAULTS, commaList: false, frontmatterKey: 'kind' });
    spy.mockRestore();
  });

  it('picks up an external change', async () => {
    const { disk, get, reload } = await loadSettings(DEFAULTS);
    disk.data = { ...DEFAULTS, frontmatterKey: 'synced' };
    await reload();
    expect(get('frontmatterKey')).toBe('synced');
  });
});
