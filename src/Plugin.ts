import type {
  Editor,
  MarkdownFileInfo,
  MarkdownView
} from 'obsidian';

import { PluginBase } from 'obsidian-dev-utils/obsidian/Plugin/PluginBase';

import type { PluginTypes } from './PluginTypes.ts';

import { CreateNoteModal } from './CreateNoteModal.ts';
import { DeadLinkPopoverManager } from './DeadLinkPopover.ts';
import { linkAt } from './links.ts';
import { PluginSettingsManager } from './PluginSettingsManager.ts';
import { PluginSettingsTab } from './PluginSettingsTab.ts';

export class Plugin extends PluginBase<PluginTypes> {
  private deadLinkPopover?: DeadLinkPopoverManager;
  private readonly listeningDocuments = new WeakSet<Document>();

  protected override createSettingsManager(): PluginSettingsManager {
    return new PluginSettingsManager(this);
  }

  protected override createSettingsTab(): PluginSettingsTab {
    return new PluginSettingsTab(this);
  }

  protected override async onloadImpl(): Promise<void> {
    await super.onloadImpl();

    const popover = new DeadLinkPopoverManager(
      this.app,
      () => this.settings.frontmatterKey,
      () => this.settings.wikilinkFields,
      () => this.settings.commaList
    );

    this.deadLinkPopover = popover;

    this.listenTo(this.app.workspace.containerEl.ownerDocument);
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

  protected override async onunloadImpl(): Promise<void> {
    await super.onunloadImpl();
    this.deadLinkPopover?.stop();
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
