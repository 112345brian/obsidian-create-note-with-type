export class FileView {
  public constructor(public containerEl: HTMLElement, public file: TFile) {}
  public getViewType(): string {
    return 'markdown';
  }
}

/** Minimal runtime stand-in for the `obsidian` module in unit tests. */
export class TAbstractFile {
  public path = '';
}

export class TFile extends TAbstractFile {
  public basename: string;
  public extension: string;

  public constructor(path = '') {
    super();
    this.path = path;
    const name = path.split('/').at(-1) ?? '';
    const dot = name.lastIndexOf('.');
    this.basename = dot === -1 ? name : name.slice(0, dot);
    this.extension = dot === -1 ? '' : name.slice(dot + 1);
  }
}

export class TFolder extends TAbstractFile {
  public constructor(path = '') {
    super();
    this.path = path;
  }
}

export const notices: string[] = [];

export class Notice {
  public constructor(message: string) {
    notices.push(message);
  }
}

export const apiVersion = { current: '1.16.0' };

interface ElementInfo {
  readonly attr?: Record<string, string>;
  readonly cls?: string;
  readonly text?: string;
}

export class Component {
  public _children: Component[] = [];
  public _loaded = false;
  public load(): void {
    this._loaded = true;
    this.onload();
  }

  public onload(): void {}
  public register(): void {}
  public registerEvent(): void {}
}

export class Events {}

export class Modal {
  public contentEl = document.createElement('div');
  public constructor(public app: unknown) {}
  public close(): void {
    this.onClose();
    this.contentEl.remove();
  }

  public onClose(): void {}
  public onOpen(): void {}
  public open(): void {
    document.body.append(this.contentEl);
    this.onOpen();
  }

  public setTitle(): void {}
}
export class Plugin extends Component {}
export class PluginSettingTab {
  public containerEl = document.createElement('div');
  public constructor(public app: unknown, _plugin: unknown) {}
  public hide(): void {}
  public update(): void {}
}
export function installDomExtensions(win: typeof globalThis & Window): void {
  Object.assign(win.HTMLElement.prototype, {
    addClass(this: HTMLElement, ...classes: string[]): void {
      this.classList.add(...classes);
    },
    createDiv(this: HTMLElement, info?: ElementInfo): HTMLElement {
      return createEl.call(this, 'div', info);
    },
    createEl,
    createSpan(this: HTMLElement, info?: ElementInfo): HTMLElement {
      return createEl.call(this, 'span', info);
    },
    detach(this: HTMLElement): void {
      this.remove();
    },
    instanceOf(this: Node, type: { name: string }): boolean {
      const own = this.ownerDocument?.defaultView as unknown as null | Record<string, new () => unknown>;
      return !!own && this instanceof (own[type.name] as new () => unknown);
    },
    setCssStyles(this: HTMLElement, styles: Partial<CSSStyleDeclaration>): void {
      Object.assign(this.style, styles);
    }
  });
}
export function normalizePath(path: string): string {
  return path.replaceAll(/[\\/]+/g, '/').replaceAll(/^\/+|\/+$/g, '') || '/';
}

export function parseLinktext(linktext: string): { path: string; subpath: string } {
  const hash = linktext.indexOf('#');
  return hash === -1 ? { path: linktext, subpath: '' } : { path: linktext.slice(0, hash), subpath: linktext.slice(hash) };
}

export function requireApiVersion(version: string): boolean {
  return apiVersion.current.localeCompare(version, undefined, { numeric: true }) >= 0;
}

// Obsidian's additions to DOM nodes that the code under test reaches.
function createEl(this: HTMLElement, tag: string, info: ElementInfo = {}): HTMLElement {
  // eslint-disable-next-line obsidian-dev-toolkit/no-create-element -- This is the stand-in for `createEl`.
  const el = this.ownerDocument.createElement(tag);
  el.className = info.cls ?? '';
  el.textContent = info.text ?? '';
  for (const [name, value] of Object.entries(info.attr ?? {})) {
    el.setAttribute(name, value);
  }
  this.append(el);
  return el;
}

installDomExtensions(window);

export function debounce(callback: () => unknown): { cancel: () => void; (): void } {
  return Object.assign(() => {
    callback();
  }, { cancel: (): void => {} });
}
Object.assign(HTMLElement.prototype, {
  empty(this: HTMLElement): void {
    this.replaceChildren();
  }
});
