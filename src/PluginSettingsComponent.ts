import type { PluginBase } from '@mnaoumov/obsidian-lib/plugin/plugin';

import { PluginSettingsComponentBase } from '@mnaoumov/obsidian-lib/components/plugin-settings-component';
import {
  PluginDataHandler,
  PluginDataParseError
} from '@mnaoumov/obsidian-lib/data-handler';
import { noopAsync } from '@mnaoumov/typescript-lib/function';
import { Notice } from 'obsidian';

import { PluginSettings } from './PluginSettings.ts';

interface PendingData {
  readonly data: unknown;
}

const UNREADABLE_MESSAGE = 'Note Type Creator could not read its settings file, so it is not saving changes. Changes made before the file can be read again will be lost.';

/**
 * Obsidian's `loadData` does not reject on a bad or half-synced `data.json`: it
 * resolves with `undefined`, and with `null` only when there is no file. So:
 *
 * - No file: left missing until the user changes a setting, so a load never
 *   writes defaults where the real file has not arrived yet.
 * - A file that does not read as an object: never written over.
 */
class GuardedDataHandler extends PluginDataHandler {
  public isFileAbsent = false;
  public isUnreadable = false;

  /** Data already read, for the library's next `loadData`. */
  private pending: PendingData | undefined;

  public constructor(private readonly owner: PluginBase) {
    super(owner);
  }

  public override async loadData(): Promise<unknown> {
    const pending = this.pending;
    this.pending = undefined;
    return pending ? pending.data : await this.read();
  }

  /** Reads ahead, to learn whether the file is readable before the library acts on it. */
  public async readAhead(): Promise<void> {
    this.pending = { data: await this.read() };
  }

  public override async saveData(data: unknown): Promise<void> {
    if (!this.isFileAbsent && !this.isUnreadable) {
      await super.saveData(data);
    }
  }

  /** The notice in `read` covers this, and also says that nothing is being saved. */
  protected override reportParseError(error: PluginDataParseError): void {
    console.error(error);
  }

  private async read(): Promise<unknown> {
    let data: unknown;
    try {
      data = await super.loadData();
    } catch (error) {
      // The library has kept a copy of the file's text on this device.
      if (!(error instanceof PluginDataParseError)) {
        throw error;
      }
    }
    const isFileAbsent = data === null && !(await this.owner.app.vault.adapter.exists(`${this.owner.manifest.dir ?? ''}/data.json`));
    const isUnreadable = !isFileAbsent && (typeof data !== 'object' || data === null || Array.isArray(data));
    if (isUnreadable && !this.isUnreadable) {
      new Notice(UNREADABLE_MESSAGE);
    }
    this.isFileAbsent = isFileAbsent;
    this.isUnreadable = isUnreadable;
    return isUnreadable ? undefined : data;
  }
}

export class PluginSettingsComponent extends PluginSettingsComponentBase<PluginSettings> {
  private readonly dataGuard: GuardedDataHandler;
  private saveQueue: Promise<void> = noopAsync();

  public constructor(plugin: PluginBase) {
    const dataGuard = new GuardedDataHandler(plugin);
    super({
      dataHandler: dataGuard,
      pluginEventSource: plugin,
      pluginSettingsClass: PluginSettings
    });
    this.dataGuard = dataGuard;
  }

  /**
   * Serialized: an edit made while an earlier one is still being written would
   * otherwise be recorded as saved without reaching the disk.
   */
  public override async editAndSave(...args: Parameters<PluginSettingsComponentBase<PluginSettings>['editAndSave']>): Promise<void> {
    const save = this.saveQueue.then(() => super.editAndSave(...args));
    this.saveQueue = save.catch((error: unknown) => {
      console.error('Note Type Creator: could not save settings', error);
    });
    await save;
  }

  /** An unreadable file must not reset the settings that are live. */
  public override async loadFromFile(isInitialLoad: boolean): Promise<void> {
    await this.dataGuard.readAhead();
    if (this.dataGuard.isUnreadable && !isInitialLoad) {
      return;
    }
    await super.loadFromFile(isInitialLoad);
  }

  /** Only a user's change comes through here; loading writes by another route. */
  public override async saveToFile(context?: unknown): Promise<void> {
    this.dataGuard.isFileAbsent = false;
    await super.saveToFile(context);
  }
}
