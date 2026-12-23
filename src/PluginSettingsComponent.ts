import type { PluginBase } from 'obsidian-dev-utils/obsidian/plugin/plugin';

import { noopAsync } from 'obsidian-dev-utils/function';
import { PluginSettingsComponentBase } from 'obsidian-dev-utils/obsidian/components/plugin-settings-component';
import { PluginDataHandler } from 'obsidian-dev-utils/obsidian/data-handler';

import { PluginSettings } from './PluginSettings.ts';

/**
 * Leaves a missing `data.json` missing until the user changes a setting, so a
 * load never writes defaults where the real file has not arrived yet.
 */
class LazyDataHandler extends PluginDataHandler {
  public isFileAbsent = false;

  public override async loadData(): Promise<unknown> {
    const data = await super.loadData();
    this.isFileAbsent = data === null || data === undefined;
    return data;
  }

  public override async saveData(data: unknown): Promise<void> {
    if (!this.isFileAbsent) {
      await super.saveData(data);
    }
  }
}

export class PluginSettingsComponent extends PluginSettingsComponentBase<PluginSettings> {
  private readonly lazyDataHandler: LazyDataHandler;
  private saveQueue: Promise<void> = noopAsync();

  public constructor(plugin: PluginBase) {
    const lazyDataHandler = new LazyDataHandler(plugin);
    super({
      dataHandler: lazyDataHandler,
      pluginEventSource: plugin,
      pluginSettingsClass: PluginSettings
    });
    this.lazyDataHandler = lazyDataHandler;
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

  /** Only a user's change comes through here; loading writes by another route. */
  public override async saveToFile(context?: unknown): Promise<void> {
    this.lazyDataHandler.isFileAbsent = false;
    await super.saveToFile(context);
  }
}
