import {
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import { Plugin } from './Plugin.ts';
import { PluginSettings } from './PluginSettings.ts';

const cleanups: (() => void)[] = [];

// The settings component and tab are covered by PluginSettingsTab.test.ts.
vi.mock('obsidian-dev-utils/obsidian/components/plugin-settings-tab-component', () => ({
  PluginSettingsTabComponent: class {}
}));
vi.mock('./PluginSettingsComponent.ts', () => ({ PluginSettingsComponent: class {} }));
vi.mock('./PluginSettingsTab.ts', () => ({ PluginSettingsTab: class {} }));

vi.mock('obsidian-dev-utils/obsidian/plugin/plugin', () => ({
  PluginBase: class {
    public addChild(): unknown {
      return { loadWithPromises: (): null => null, settings: new PluginSettings() };
    }

    public addCommand(command: unknown): void {
      (this as unknown as { commands: unknown[] }).commands.push(command);
    }

    public register(cleanup: () => void): void {
      cleanups.push(cleanup);
    }

    public registerDomEvent(doc: Document, type: string): void {
      (this as unknown as { listened: [Document, string][] }).listened.push([doc, type]);
    }

    public registerEvent(): void {}
    protected async onloadImpl(): Promise<void> {}
  }
}));

interface Command {
  editorCheckCallback: (checking: boolean, editor: unknown, ctx: unknown) => boolean;
}

const handlers = new Map<string, (arg: unknown) => void>();
let plugin: { commands: Command[]; listened: [Document, string][] };

beforeEach(async () => {
  cleanups.length = 0;
  document.body.innerHTML = '';
  const app = {
    metadataCache: { getFirstLinkpathDest: (path: string) => path === 'Old' ? {} : null },
    workspace: {
      containerEl: document.body,
      iterateAllLeaves: () => undefined,
      on: (name: string, handler: (arg: unknown) => void) => handlers.set(name, handler),
      onLayoutReady: (fn: () => void) => {
        fn();
      }
    }
  };
  const instance = new (Plugin as unknown as new () => Record<string, unknown>)();
  Object.assign(instance, { app, commands: [], listened: [] });
  await (instance as unknown as { onloadImpl: () => Promise<void> }).onloadImpl();
  plugin = instance as unknown as typeof plugin;
});

function run(line: string, ch: number, checking: boolean): boolean {
  const editor = { getCursor: () => ({ ch, line: 0 }), getLine: () => line };
  return plugin.commands[0]!.editorCheckCallback(checking, editor, { file: { path: 'Note.md' } });
}

describe('unload', () => {
  it('stops the popover', () => {
    const offref = vi.fn();
    Object.assign((plugin as unknown as { app: { workspace: object } }).app.workspace, { offref });
    for (const cleanup of cleanups.splice(0)) {
      cleanup();
    }
    expect(offref).toHaveBeenCalled();
  });
});

describe('pop-out windows', () => {
  it('listens in each new window', () => {
    const popout = document.implementation.createHTMLDocument();
    handlers.get('window-open')?.({ doc: popout });
    expect(plugin.listened.filter(([doc]) => doc === popout).map(([, type]) => type))
      .toEqual(['mouseover', 'mousedown', 'mouseleave', 'scroll']);
  });
});

describe('command', () => {
  it.each([
    ['see [[New]]', 6, true],
    ['see [[New]]', 1, false],
    ['see [[Old]]', 6, false],
    ['[[pic.png]]', 3, false]
  ])('on %j at %i is available: %s', (line, ch, expected) => {
    expect(run(line, ch, true)).toBe(expected);
  });

  it('opens the field for the link', () => {
    run('see [[New]]', 6, false);
    expect(document.querySelector('.note-type-creator-title')?.textContent).toBe('Create "New"');
  });
});
