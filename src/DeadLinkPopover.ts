import type {
  App,
  EventRef
} from 'obsidian';

import { EditorView } from '@codemirror/view';
import { invokeAsyncSafely } from '@mnaoumov/typescript-lib/async';
import {
  FileView,
  Notice
} from 'obsidian';

import { createNote } from './createNote.ts';
import {
  linkAt,
  noteTarget
} from './links.ts';

// Delays (ms) before the popover appears and after the pointer leaves.
const SHOW_DELAY_MS = 100;
const HIDE_DELAY_MS = 300;
// Distances (px) from the link and from the window edge.
const ANCHOR_GAP = 6;
const WINDOW_MARGIN = 8;

/**
 * `Node.instanceOf` without its deprecation marker: a plain `instanceof` works
 * across windows only from Obsidian 1.16.0, and `minAppVersion` is lower.
 */
interface CrossWindowNode {
  readonly instanceOf: (type: typeof HTMLElement) => boolean;
}

interface UnresolvedLink {
  readonly el: HTMLElement;
  readonly linktext: string;
}

export class DeadLinkPopoverManager {
  private currentPopover: HTMLElement | null = null;
  private hideTimer: null | number = null;
  private showTimer: null | number = null;
  private workspaceEventRefs: EventRef[] = [];

  public constructor(
    private readonly app: App,
    private readonly getFrontmatterKey: () => string,
    private readonly getWikilinkFields: () => string,
    private readonly getCommaList: () => boolean
  ) {
    this.workspaceEventRefs.push(
      // Only dismiss when switching to another editor leaf, not sidebar panels
      this.app.workspace.on('active-leaf-change', (leaf) => {
        if (leaf?.view.getViewType() === 'markdown') {
          this.dismissPopover();
        }
      })
    );
  }

  /** The field input, in the hover popover or the command's modal. */
  public buildWidget(popover: HTMLElement, linktext: string, sourcePath: string, done: () => void): void {
    const key = this.getFrontmatterKey();

    const body = popover.createDiv({ cls: 'note-type-creator-body' });

    body.createDiv({
      cls: 'note-type-creator-title',
      text: `Create "${noteTarget(linktext) ?? linktext}"`
    });

    const row = body.createDiv({ cls: 'note-type-creator-row' });
    row.createSpan({ cls: 'note-type-creator-key', text: `${key}:` });

    const input = row.createEl('input', {
      attr: { placeholder: 'value…', type: 'text' },
      cls: 'note-type-creator-input'
    });

    const hint = body.createDiv({
      cls: 'note-type-creator-hint',
      text: '↵ create  ·  Esc cancel'
    });

    window.setTimeout(() => {
      input.focus();
    }, 0);

    let pendingFallback: null | string = null;

    input.addEventListener('keydown', (e: KeyboardEvent) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        const value = input.value.trim();
        if (value) {
          pendingFallback = null;
          this.submit(linktext, sourcePath, key, value);
          done();
          return;
        }
        const fallback = this.app.workspace.getActiveFile()?.basename ?? '';
        if (!fallback) {
          return;
        }
        if (pendingFallback === fallback) {
          this.submit(linktext, sourcePath, key, fallback);
          done();
        } else {
          pendingFallback = fallback;
          hint.textContent = `↵ confirm "${fallback}"  ·  Esc cancel`;
          hint.classList.add('note-type-creator-hint--confirm');
        }
      } else if (e.key === 'Escape') {
        e.stopPropagation();
        done();
      } else {
        pendingFallback = null;
        hint.textContent = '↵ create  ·  Esc cancel';
        hint.classList.remove('note-type-creator-hint--confirm');
      }
    });
  }

  /** Whether a link points at a note that does not exist yet. */
  public isCreatable(linktext: string, sourcePath: string): boolean {
    const path = noteTarget(linktext);
    return path !== null && !this.app.metadataCache.getFirstLinkpathDest(path, sourcePath);
  }

  public onMouseDown(e: MouseEvent): void {
    if (!this.currentPopover) {
      return;
    }
    if (e.target && this.currentPopover.contains(e.target as Node)) {
      return;
    }
    this.dismissPopover();
  }

  public onMouseLeave(e: MouseEvent): void {
    const target = e.relatedTarget;
    if (
      isElement(target) && (
        target.closest('.note-type-creator-popover')
        || target.closest('a.internal-link.is-unresolved')
      )
    ) {
      return;
    }
    this.scheduleHide();
  }

  public onMouseOver(e: MouseEvent): void {
    const target = e.target;
    if (!isElement(target)) {
      return;
    }

    if (target.closest('.note-type-creator-popover')) {
      this.cancelHide();
      return;
    }

    const link = this.findUnresolvedLinkElement(target);
    if (!link) {
      this.scheduleHide();
      return;
    }

    this.cancelHide();

    const { el, linktext } = link;
    if (this.currentPopover?.dataset['href'] === linktext) {
      return;
    }

    const sourcePath = this.getSourcePath(el);
    if (!this.isCreatable(linktext, sourcePath)) {
      return;
    }
    this.cancelShow();
    this.showTimer = window.setTimeout(() => {
      this.showTimer = null;
      this.showPopover(el, linktext, sourcePath);
    }, SHOW_DELAY_MS);
  }

  public onScroll(): void {
    this.dismissPopover();
  }

  public stop(): void {
    this.dismissPopover();
    for (const ref of this.workspaceEventRefs) {
      this.app.workspace.offref(ref);
    }
    this.workspaceEventRefs = [];
  }

  private cancelHide(): void {
    if (this.hideTimer !== null) {
      window.clearTimeout(this.hideTimer);
      this.hideTimer = null;
    }
  }

  private cancelShow(): void {
    if (this.showTimer !== null) {
      window.clearTimeout(this.showTimer);
      this.showTimer = null;
    }
  }

  private dismissPopover(): void {
    this.cancelHide();
    this.cancelShow();
    this.currentPopover?.detach();
    this.currentPopover = null;
  }

  private findUnresolvedLinkElement(target: HTMLElement): null | UnresolvedLink {
    // Reading view: <a class="internal-link is-unresolved">
    const readingLink = target.closest('a.internal-link.is-unresolved');
    if (isElement(readingLink)) {
      const linktext = readingLink.dataset['href'] ?? readingLink.textContent;
      return linktext ? { el: readingLink, linktext } : null;
    }

    // Live preview: <span class="cm-hmd-internal-link"> — no resolved/unresolved class,
    // Must check the metadata cache ourselves
    const editorSpan = target.closest('.cm-hmd-internal-link');
    if (isElement(editorSpan)) {
      const linktext = this.readEditorLink(editorSpan);
      return linktext ? { el: editorSpan, linktext } : null;
    }

    return null;
  }

  private getSourcePath(el: HTMLElement): string {
    let path: string | undefined;
    this.app.workspace.iterateAllLeaves((leaf) => {
      if (leaf.view instanceof FileView && leaf.view.containerEl.contains(el)) {
        path = leaf.view.file?.path;
      }
    });
    return path ?? this.app.workspace.getActiveFile()?.path ?? '';
  }

  /**
   * CodeMirror splits a link over several spans, so read it from the text: the
   * hovered span may be only the alias.
   */
  private readEditorLink(span: HTMLElement): null | string {
    const editorView = EditorView.findFromDOM(span);
    if (!editorView) {
      return null;
    }
    const position = editorView.posAtDOM(span);
    const line = editorView.state.doc.lineAt(position);
    return linkAt(line.text, position - line.from);
  }

  private scheduleHide(): void {
    this.cancelShow();
    if (this.hideTimer !== null) {
      return;
    }
    this.hideTimer = window.setTimeout(() => {
      this.hideTimer = null;
      this.dismissPopover();
    }, HIDE_DELAY_MS);
  }

  private showPopover(anchor: HTMLElement, linktext: string, sourcePath: string): void {
    this.dismissPopover();

    // In a pop-out window these are not the main window's.
    const doc = anchor.ownerDocument;
    const win = doc.defaultView ?? window;
    const popover = doc.body.createDiv({ cls: 'note-type-creator-popover' });
    popover.dataset['href'] = linktext;

    this.currentPopover = popover;
    this.buildWidget(popover, linktext, sourcePath, () => {
      this.dismissPopover();
    });

    // Clamp to viewport after the element is in the DOM and measurable
    const anchorRect = anchor.getBoundingClientRect();
    const pw = popover.offsetWidth;
    const ph = popover.offsetHeight;
    const vw = win.innerWidth;
    const vh = win.innerHeight;

    let top = anchorRect.bottom + ANCHOR_GAP;
    let left = anchorRect.left;

    // Flip above the anchor if it would overflow the bottom
    if (top + ph > vh - WINDOW_MARGIN) {
      top = anchorRect.top - ph - ANCHOR_GAP;
    }
    // Clamp right edge
    if (left + pw > vw - WINDOW_MARGIN) {
      left = vw - pw - WINDOW_MARGIN;
    }
    // Clamp left edge
    if (left < WINDOW_MARGIN) {
      left = WINDOW_MARGIN;
    }
    // Ensure top doesn't go above viewport
    if (top < WINDOW_MARGIN) {
      top = WINDOW_MARGIN;
    }

    popover.setCssStyles({ left: `${String(left)}px`, top: `${String(top)}px` });

    popover.addEventListener('mouseleave', (e) => {
      this.onMouseLeave(e);
    });
  }

  private submit(linktext: string, sourcePath: string, key: string, value: string): void {
    const linkPath = noteTarget(linktext);
    if (linkPath === null) {
      return;
    }
    invokeAsyncSafely(async () => {
      try {
        await createNote(this.app, {
          commaList: this.getCommaList(),
          key,
          linkPath,
          sourcePath,
          value,
          wikilinkFields: this.getWikilinkFields()
        });
      } catch (error) {
        console.error(`Note Type Creator: could not create "${linkPath}"`, error);
        new Notice(`Note Type Creator: could not create "${linkPath}". ${error instanceof Error ? error.message : String(error)}`);
      }
    });
  }
}

function isElement(target: EventTarget | null): target is HTMLElement {
  if (!target || !('instanceOf' in target)) {
    return false;
  }
  const node: CrossWindowNode = target as Node;
  return node.instanceOf(HTMLElement);
}
