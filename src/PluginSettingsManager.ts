import { PluginSettingsManagerBase } from 'obsidian-dev-utils/obsidian/Plugin/PluginSettingsManagerBase';

import type { PluginTypes } from './PluginTypes.ts';

import { PluginSettings } from './PluginSettings.ts';

export class PluginSettingsManager extends PluginSettingsManagerBase<PluginTypes> {
  private saveQueue: Promise<void> = Promise.resolve();

  /**
   * Serialized: an edit made while an earlier one is still being written would
   * otherwise be recorded as saved without reaching the disk.
   */
  public override async editAndSave(...args: Parameters<PluginSettingsManagerBase<PluginTypes>['editAndSave']>): Promise<void> {
    const save = this.saveQueue.then(() => super.editAndSave(...args));
    this.saveQueue = save.catch((error: unknown) => {
      console.error('Note Type Creator: could not save settings', error);
    });
    await save;
  }

  protected override createDefaultSettings(): PluginSettings {
    return new PluginSettings();
  }
}
