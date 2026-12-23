import type {
  Editor,
  MarkdownFileInfo,
  MarkdownView
} from 'obsidian';
import type { ReadonlyDeep } from 'type-fest';

import { PluginSettingsTabComponent } from '@mnaoumov/obsidian-lib/components/plugin-settings-tab-component';
import { PluginBase } from '@mnaoumov/obsidian-lib/plugin/plugin';

import type { PluginSettings } from './PluginSettings.ts';

import { CreateNoteModal } from './CreateNoteModal.ts';
import { DeadLinkPopoverManager } from './DeadLinkPopover.ts';
import { linkAt } from './links.ts';
import { PluginSettingsComponent } from './PluginSettingsComponent.ts';
import { PluginSettingsTab } from './PluginSettingsTab.ts';

export class Plugin extends PluginBase {
  public get noteSettings(): ReadonlyDeep<PluginSettings> {
    return this.settingsComponent.settings;
  }

  private deadLinkPopover?: DeadLinkPopoverManager;
  private readonly listeningDocuments = new WeakSet<Document>();
  // eslint-disable-next-line no-restricted-syntax -- Set in onloadImpl, before anything can read it.
  private settingsComponent!: PluginSettingsComponent;

  protected override async onloadImpl(): Promise<void> {
    await super.onloadImpl();
    this.settingsComponent = this.addChild(new PluginSettingsComponent(this));
    // Replaces the library's own empty one, which would read data.json too.
    this.pluginSettingsComponent = this.settingsComponent;
    // The handlers below read the settings, so wait for data.json. This rejects
    // if reading fails outright, where `whenLoadedFromFile` would never settle.
    await this.settingsComponent.loadWithPromises();
    this.addChild(
      new PluginSettingsTabComponent({
        plugin: this,
        pluginSettingsTab: new PluginSettingsTab(this, this.settingsComponent),
        // The library's update notice and its settings section.
        shouldShowChangelogNotice: false
      })
    );

    const popover = new DeadLinkPopoverManager(
      this.app,
      () => this.noteSettings.frontmatterKey,
      () => this.noteSettings.wikilinkFields,
      () => this.noteSettings.commaList
    );

    this.deadLinkPopover = popover;
    this.register(() => {
      popover.stop();
    });

    this.listenTo(this.app.workspace.containerEl.ownerDocument);
    // eslint-disable-next-line obsidian-dev-toolkit/prefer-for-each-window -- Changing how windows are tracked is a separate change.
    this.registerEvent(this.app.workspace.on('window-open', (workspaceWindow) => {
      this.listenTo(workspaceWindow.doc);
    }));
    // Pop-out windows that were already open.
    this.app.workspace.onLayoutReady(() => {
      this.app.workspace.iterateAllLeaves((leaf) => {
        this.listenTo(leaf.view.containerEl.ownerDocument);
      });
    });

    this.addCommand({
      editorCheckCallback: (checking: boolean, editor: Editor, ctx: MarkdownFileInfo | MarkdownView) => {
        const cursor = editor.getCursor();
        const linktext = linkAt(editor.getLine(cursor.line), cursor.ch);
        const sourcePath = ctx.file?.path ?? '';
        if (!linktext || !popover.isCreatable(linktext, sourcePath)) {
          return false;
        }
        if (!checking) {
          new CreateNoteModal(this.app, popover, linktext, sourcePath).open();
        }
        return true;
      },
      id: 'create-typed-note',
      name: 'Create typed note from link under cursor'
    });
  }

  private listenTo(doc: Document): void {
    if (this.listeningDocuments.has(doc)) {
      return;
    }
    this.listeningDocuments.add(doc);

    this.registerDomEvent(doc, 'mouseover', (e) => {
      this.deadLinkPopover?.onMouseOver(e);
    });
    this.registerDomEvent(doc, 'mousedown', (e) => {
      this.deadLinkPopover?.onMouseDown(e);
    }, true);
    this.registerDomEvent(doc, 'mouseleave', (e) => {
      this.deadLinkPopover?.onMouseLeave(e);
    }, true);
    this.registerDomEvent(doc, 'scroll', () => {
      this.deadLinkPopover?.onScroll();
    }, true);
  }
}
