import {
  LocalSettingsRecoveryStore,
  SettingsRecoveryReason
} from '@mnaoumov/obsidian-lib/settings-recovery';
import {
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import type { Plugin } from './Plugin.ts';

import { notices } from './__mocks__/obsidian.ts';
import { PluginSettingsComponent } from './PluginSettingsComponent.ts';
import { PluginSettingsTab } from './PluginSettingsTab.ts';

vi.mock('@mnaoumov/obsidian-lib/plugin/plugin-settings-tab', () => ({
  PluginSettingsTabBase: class {}
}));

// The library keeps its debug state on the global app.
// eslint-disable-next-line typescript-dev-toolkit/no-top-level-global -- Obsidian's own global, which the test has to stand in for.
Object.assign(window, { app: {} });

// The library keeps a copy of data.json in IndexedDB before changing its shape.
const keepCopy = vi.spyOn(LocalSettingsRecoveryStore.prototype, 'keep').mockResolvedValue({ id: '1', keptAt: 0, path: '', rawText: '', reason: SettingsRecoveryReason.LossyRewrite });

function copy(value: unknown): unknown {
  return value === undefined ? value : JSON.parse(JSON.stringify(value));
}

/**
 * The real library settings code over an in-memory data.json. As in Obsidian,
 * `disk.data` is `null` when there is no file and `undefined` when the file is
 * there but cannot be parsed.
 */
async function loadSettings(initial: unknown, exists = initial !== null, loadFailures = 0, rawText?: string) {
  const disk = { data: initial, exists, failures: { load: loadFailures, save: 0 }, rawText, writes: 0 };
  let onExternalChange: () => Promise<void> = () => Promise.resolve();
  const fake = {
    app: {
      vault: {
        adapter: {
          exists: (): Promise<boolean> => Promise.resolve(disk.exists),
          read: (): Promise<string> => disk.rawText === undefined ? Promise.reject(new Error('unreadable')) : Promise.resolve(disk.rawText),
          stat: (): Promise<null> => Promise.resolve(null)
        }
      }
    },
    loadData: (): Promise<unknown> => disk.failures.load-- > 0 ? Promise.reject(new SyntaxError('corrupt')) : Promise.resolve(copy(disk.data)),
    manifest: { dir: 'plugins/create-note-with-type', id: 'create-note-with-type' },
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
      disk.exists = true;
      return Promise.resolve();
    }
  } as unknown as Plugin;
  const component = new PluginSettingsComponent(fake);
  component.load();
  await component.loadWithPromises();
  const tab = new PluginSettingsTab(fake, component);
  return {
    component,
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
    const result = loadSettings({ frontmatterKey: 'kind' }, true, 1);
    await expect(result).rejects.toThrow('corrupt');
  });

  it('keeps both of two overlapping edits', async () => {
    const { disk, set } = await loadSettings(null);
    await Promise.all([set('frontmatterKey', 'kind'), set('wikilinkFields', 'parent')]);
    expect(disk.data).toStrictEqual({ ...DEFAULTS, frontmatterKey: 'kind', wikilinkFields: 'parent' });
  });

  it('reverts an edit that fails to save, and saves the next one', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const { disk, get, set } = await loadSettings(DEFAULTS);
    disk.failures.save = 1;
    await expect(set('frontmatterKey', 'kind')).rejects.toThrow('disk full');
    expect(get('frontmatterKey')).toBe('type');
    await set('commaList', false);
    expect(disk.data).toStrictEqual({ ...DEFAULTS, commaList: false });
    spy.mockRestore();
  });

  it('picks up an external change', async () => {
    const { disk, get, reload } = await loadSettings(DEFAULTS);
    disk.data = { ...DEFAULTS, frontmatterKey: 'synced' };
    await reload();
    expect(get('frontmatterKey')).toBe('synced');
  });
});

/** What Obsidian's `loadData` resolves with when data.json is bad or half-synced. */
describe.each([
  ['unparsable (undefined)', undefined],
  ['a literal null', null],
  ['a number', 5],
  ['a string', 'x'],
  ['an array', []]
])('a data.json that is %s', (_label, bad) => {
  beforeEach(() => {
    notices.length = 0;
  });

  // Not a `loadSettings` default argument, which would replace an explicit `undefined`.
  const loadBad = () => loadSettings(bad, true);

  it('at startup is not written over, and the user is told once', async () => {
    const { disk, set } = await loadBad();
    expect(disk.writes).toBe(0);
    await set('commaList', false);
    expect(disk.writes).toBe(0);
    expect(disk.data).toStrictEqual(bad);
    expect(notices).toHaveLength(1);
  });

  it('after an external change keeps the live settings', async () => {
    const { disk, get, reload, set } = await loadSettings({ ...DEFAULTS, frontmatterKey: 'kind' });
    disk.data = bad;
    await reload();
    expect(get('frontmatterKey')).toBe('kind');
    await set('commaList', false);
    expect(disk.data).toStrictEqual(bad);
    expect(disk.writes).toBe(0);
    expect(notices).toHaveLength(1);
  });

  it('is followed again once it loads', async () => {
    const { disk, get, reload, set } = await loadSettings(DEFAULTS);
    disk.data = bad;
    await reload();
    disk.data = { ...DEFAULTS, frontmatterKey: 'synced' };
    await reload();
    expect(get('frontmatterKey')).toBe('synced');
    await set('commaList', false);
    expect(disk.data).toStrictEqual({ ...DEFAULTS, commaList: false, frontmatterKey: 'synced' });
  });
});

describe('a data.json that the library also fails to parse', () => {
  it('is kept as a recovery copy, left alone, and reported once', async () => {
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    notices.length = 0;
    keepCopy.mockClear();
    const rawText = '{ "frontmatterKey": "ki';
    const { disk, reload, set } = await loadSettings(undefined, true, 0, rawText);
    await reload();
    await set('commaList', false);
    expect(disk.writes).toBe(0);
    expect(keepCopy).toHaveBeenCalledWith(expect.objectContaining({ rawText }));
    expect(notices).toHaveLength(1);
    spy.mockRestore();
  });
});

describe('a data.json that is deleted while loaded', () => {
  it('is not recreated until the user changes a setting', async () => {
    const { disk, reload, set } = await loadSettings({ ...DEFAULTS, frontmatterKey: 'kind' });
    Object.assign(disk, { data: null, exists: false, writes: 0 });
    await reload();
    expect(disk.writes).toBe(0);
    await set('wikilinkFields', 'parent');
    expect(disk.data).toMatchObject({ wikilinkFields: 'parent' });
  });
});
