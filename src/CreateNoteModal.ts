import type { App } from 'obsidian';

import { Modal } from 'obsidian';

import type { DeadLinkPopoverManager } from './DeadLinkPopover.ts';

/** The popover's field in a modal, for devices without hover. */
export class CreateNoteModal extends Modal {
  public constructor(
    app: App,
    private readonly manager: DeadLinkPopoverManager,
    private readonly linktext: string,
    private readonly sourcePath: string
  ) {
    super(app);
  }

  public override onClose(): void {
    this.contentEl.empty();
  }

  public override onOpen(): void {
    this.contentEl.addClass('note-type-creator-modal');
    this.manager.buildWidget(this.contentEl, this.linktext, this.sourcePath, () => {
      this.close();
    });
  }
}
