import type {
  Plugin,
  SettingDefinitionItem
} from 'obsidian';

import { PluginSettingsTabBase } from 'obsidian-dev-utils/obsidian/plugin/plugin-settings-tab';

import type { PluginSettings } from './PluginSettings.ts';
import type { PluginSettingsComponent } from './PluginSettingsComponent.ts';

export class PluginSettingsTab extends PluginSettingsTabBase<PluginSettings> {
  private readonly settingsComponent: PluginSettingsComponent;

  public constructor(plugin: Plugin, settingsComponent: PluginSettingsComponent) {
    super({ plugin, pluginSettingsComponent: settingsComponent });
    this.settingsComponent = settingsComponent;
  }

  public override getControlValue(key: string): unknown {
    return this.settingsComponent.settings[key as keyof PluginSettings];
  }

  public override getSettingDefinitions(): SettingDefinitionItem[] {
    return [
      {
        control: { key: 'frontmatterKey', type: 'text' as const },
        desc: 'The frontmatter field to populate when creating a note from an unresolved link.',
        name: 'Frontmatter key'
      },
      {
        control: { key: 'wikilinkFields', type: 'text' as const },
        desc: 'Comma-separated field names whose values will be auto-wrapped as [[wikilinks]]. Example: up, parent',
        name: 'Wikilink fields'
      },
      {
        control: { key: 'commaList', type: 'toggle' as const },
        desc: 'When enabled, commas in the input create a YAML list. Each item is wrapped as a [[wikilink]] if the field is in the wikilink list.',
        name: 'Comma-separated list'
      }
    ];
  }

  public override async setControlValue(key: string, value: unknown): Promise<void> {
    await this.settingsComponent.editAndSave((settings) => {
      Object.assign(settings, { [key]: value });
    });
  }
}
