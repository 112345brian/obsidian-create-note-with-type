import { EditorView } from '@codemirror/view';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import {
  apiVersion,
  FileView,
  notices,
  TFile,
  TFolder
} from './__mocks__/obsidian.ts';
import { DeadLinkPopoverManager } from './DeadLinkPopover.ts';

type Harness = ReturnType<typeof setUp>;

interface Options {
  readonly commaList?: boolean;
  readonly files?: Record<string, Record<string, unknown>>;
  readonly key?: string;
  readonly wikilinkFields?: string;
}

async function create(h: Harness, href: string, value: string): Promise<void> {
  await submit((await hover(h, readingLink(h, href)))!, value);
}

async function hover(h: Harness, el: HTMLElement): Promise<HTMLInputElement | null> {
  h.leafEl.dispatchEvent(new MouseEvent('mouseenter'));
  h.manager.onMouseOver({ target: el } as unknown as MouseEvent);
  await vi.advanceTimersByTimeAsync(100);
  return el.ownerDocument.querySelector<HTMLInputElement>('.note-type-creator-input');
}

function readingLink(h: Harness, href: string): HTMLElement {
  const a = h.leafEl.ownerDocument.createElement('a');
  a.className = 'internal-link is-unresolved';
  a.setAttribute('data-href', href);
  h.leafEl.append(a);
  return a;
}

function setUp(options: Options = {}) {
  const { commaList = true, key = 'type', wikilinkFields = 'up' } = options;
  const files = new Map(Object.entries(options.files ?? {}));
  const folders = new Set<string>();
  const leafEl = document.createElement('div');
  document.body.append(leafEl);
  const view = new FileView(leafEl, new TFile('src/Note.md'));
  const leaf = { containerEl: leafEl, view };

  const create = vi.fn((path: string) => {
    if (/[:?]/.test(path)) {
      return Promise.reject(new Error('File name cannot contain any of the following characters'));
    }
    if (files.has(path)) {
      return Promise.reject(new Error('File already exists.'));
    }
    files.set(path, {});
    return Promise.resolve(new TFile(path));
  });
  const createNewNote = vi.fn(async (note: { name: string; parent: TFolder }) => {
    const file = await create(`${note.parent.path ? `${note.parent.path}/` : ''}${note.name.replace(/\.md$/, '')}.md`);
    files.set(file.path, { fromTemplate: true });
    return file;
  });
  const app = {
    fileManager: {
      createNewNote,
      processFrontMatter: (file: TFile, fn: (fm: Record<string, unknown>) => void) => {
        fn(files.get(file.path)!);
        return Promise.resolve();
      }
    },
    metadataCache: {
      getFirstLinkpathDest: (path: string) => {
        const match = [...files.keys()].find((p) => p === path || p === `${path}.md` || p.endsWith(`/${path}.md`));
        return match === undefined ? null : new TFile(match);
      }
    },
    vault: {
      create,
      createFolder: (path: string) => {
        folders.add(path);
        return Promise.resolve();
      },
      getAbstractFileByPath: (path: string) => files.has(path) ? new TFile(path) : folders.has(path) ? new TFolder(path) : null,
      getRoot: () => new TFolder('')
    },
    workspace: {
      getActiveFile: () => new TFile('src/Active.md'),
      iterateAllLeaves: (fn: (l: unknown) => void) => {
        fn(leaf);
      },
      offref: () => undefined,
      on: () => ({}),
      onLayoutReady: (fn: () => void) => {
        fn();
      }
    }
  };
  const manager = new DeadLinkPopoverManager(app as never, () => key, () => wikilinkFields, () => commaList);
  return { create, createNewNote, files, folders, leafEl, manager };
}

async function submit(input: HTMLInputElement, value: string): Promise<void> {
  input.value = value;
  input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
  await vi.advanceTimersByTimeAsync(0);
}

const title = () => document.querySelector('.note-type-creator-title')?.textContent;

beforeEach(() => {
  vi.useFakeTimers();
  notices.length = 0;
  apiVersion.current = '1.16.0';
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  document.body.innerHTML = '';
});

describe('link parsing', () => {
  it.each([
    ['New', 'src/New.md'],
    ['New#Heading', 'src/New.md'],
    ['New#^block', 'src/New.md'],
    ['a/b/New', 'a/b/New.md'],
    ['New.md', 'src/New.md'],
    ['Version 1.5', 'src/Version 1.5.md']
  ])('creates %s as %s', async (href, path) => {
    const h = setUp();
    await create(h, href, 'x');
    expect([...h.files.keys()]).toEqual([path]);
  });

  it.each(['pic.png', 'doc.pdf#page=2', '#Heading', 'Board.canvas'])('offers nothing for %s', async (href) => {
    const h = setUp();
    expect(await hover(h, readingLink(h, href))).toBeNull();
  });

  it.each(['Old', 'Old#Heading'])('offers nothing for the existing note behind %s', async (href) => {
    const h = setUp({ files: { 'src/Old.md': {} } });
    expect(await hover(h, readingLink(h, href))).toBeNull();
  });
});

describe('Live Preview', () => {
  function editorLink(h: Harness, line: string, hovered: string): HTMLElement {
    const span = document.createElement('span');
    span.className = 'cm-hmd-internal-link';
    span.textContent = hovered;
    h.leafEl.append(span);
    vi.spyOn(EditorView, 'findFromDOM').mockReturnValue({
      posAtDOM: () => line.indexOf(hovered),
      state: { doc: { lineAt: () => ({ from: 0, text: line }) } }
    } as unknown as EditorView);
    return span;
  }

  it.each([
    ['see [[Real|Alias]] here', 'Alias'],
    ['see [[Real|Alias]] here', 'Real'],
    ['| [[Real\\|Alias]] |', 'Alias'],
    ['[[Other]] ![[Real#Part]]', 'Real']
  ])('reads the whole link of %j from %s', async (line, hovered) => {
    const h = setUp();
    expect(await hover(h, editorLink(h, line, hovered))).not.toBeNull();
    expect(title()).toBe('Create "Real"');
  });

  it('offers nothing for a heading link to an existing note', async () => {
    const h = setUp({ files: { 'src/Old.md': {} } });
    expect(await hover(h, editorLink(h, '[[Old#Heading]]', 'Old#Heading'))).toBeNull();
  });
});

describe('creating', () => {
  it('keeps the template and merges the field into its frontmatter', async () => {
    const h = setUp();
    await create(h, 'New', 'person');
    expect(h.createNewNote).toHaveBeenCalled();
    expect(h.files.get('src/New.md')).toEqual({ fromTemplate: true, type: 'person' });
  });

  it('creates an empty note before Obsidian 1.16', async () => {
    apiVersion.current = '1.13.0';
    const h = setUp();
    await create(h, 'New', 'person');
    expect(h.createNewNote).not.toHaveBeenCalled();
    expect(h.files.get('src/New.md')).toEqual({ type: 'person' });
  });

  it.each([
    ['a value', 'keep', 'keep', 1],
    ['a list', ['keep'], ['keep'], 1],
    ['an empty string', '', 'new', 0],
    ['nothing', undefined, 'new', 0]
  ])('for an existing note holding %s', async (_label, before, after, noticeCount) => {
    const h = setUp({ files: { 'src/Old.md': { type: before } } });
    // The note appeared after the popover opened.
    h.files.delete('src/Old.md');
    const input = (await hover(h, readingLink(h, 'Old')))!;
    h.files.set('src/Old.md', { type: before });
    await submit(input, 'new');
    expect(h.files.get('src/Old.md')?.['type']).toEqual(after);
    expect(notices).toHaveLength(noticeCount);
  });

  it('says why a note could not be created', async () => {
    const h = setUp();
    await create(h, 'What?', 'x');
    expect(notices.join()).toContain('File name cannot contain');
  });

  it('creates a missing folder', async () => {
    const h = setUp();
    await create(h, 'a/New', 'x');
    expect([...h.folders]).toEqual(['a']);
  });
});

describe('value formatting', () => {
  it.each([
    ['type', 'a, b', ['a', 'b']],
    ['type', 'a\\, b', 'a, b'],
    ['type', 'a, , b,', ['a', 'b']],
    ['up', 'x', '[[x]]'],
    ['up', '[[x]]', '[[x]]'],
    ['up', '[[folder/x]]', '[[folder/x]]'],
    // A slash is part of the value unless it names a note that exists.
    ['up', 'folder/x, y', ['[[folder/x]]', '[[y]]']],
    ['up', 'AC/DC', '[[AC/DC]]'],
    ['type', 'AC/DC', 'AC/DC'],
    ['type', 'https://example.com/a/b', 'https://example.com/a/b'],
    ['type', '9/12/2026', '9/12/2026']
  ])('writes %s: %j', async (key, value, expected) => {
    const h = setUp({ key });
    await create(h, 'New', value);
    expect(h.files.get('src/New.md')?.[key]).toEqual(expected);
  });
});

describe('values that match a note', () => {
  it.each([
    ['up', '[[Person]]'],
    // Only wikilink fields take the note's name and path.
    ['type', 'people/Person']
  ])('writes %s as %j', async (key, expected) => {
    const h = setUp({ files: { 'x/people/Person.md': {} }, key });
    await create(h, 'New', 'people/Person');
    expect(h.files.get('src/New.md')?.[key]).toBe(expected);
  });
});

describe('blank frontmatter key', () => {
  it.each(['', '  '])('creates nothing for %j and says why', async (key) => {
    const h = setUp({ key });
    await create(h, 'New', 'x');
    expect(h.files.size).toBe(0);
    expect(notices.join()).toContain('frontmatter key');
  });
});

describe('pop-out windows', () => {
  it('opens the popover in the window that holds the link', async () => {
    const h = setUp();
    const frame = document.createElement('iframe');
    document.body.append(frame);
    const win = frame.contentWindow as typeof globalThis & Window;
    const { installDomExtensions } = await import('./__mocks__/obsidian.ts');
    installDomExtensions(win);
    win.document.body.append(h.leafEl);
    expect(await hover(h, readingLink(h, 'New'))).not.toBeNull();
    expect(win.document.querySelector('.note-type-creator-popover')).not.toBeNull();
    expect(document.querySelector('.note-type-creator-popover')).toBeNull();
  });
});
