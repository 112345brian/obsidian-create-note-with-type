import type { App } from 'obsidian';

import {
  normalizePath,
  Notice,
  requireApiVersion,
  TFile,
  TFolder
} from 'obsidian';

export interface NoteRequest {
  commaList: boolean;
  key: string;
  linkPath: string;
  sourcePath: string;
  value: string;
  wikilinkFields: string;
}

/**
 * Creates the note a link points at and writes the field to it. A field that
 * already holds something in an existing note is left as it is.
 *
 * @param app - The app.
 * @param request - What to create.
 */
export async function createNote(app: App, request: NoteRequest): Promise<void> {
  const { key, linkPath, sourcePath } = request;
  const sourceFolder = linkPath.includes('/') ? '' : parentPath(sourcePath);
  const targetPath = normalizePath(`${sourceFolder}/${linkPath}.md`);

  const existing = app.vault.getAbstractFileByPath(targetPath);
  const file = existing instanceof TFile ? existing : await createEmptyNote(app, targetPath);
  const value = formatValue(app, request);

  const outcome = { isKept: false };
  await app.fileManager.processFrontMatter(file, (fm: unknown) => {
    const record = fm as Record<string, unknown>;
    // A new note's value may come from a template; what the user typed wins there.
    if (existing && !isEmpty(record[key])) {
      outcome.isKept = true;
      return;
    }
    record[key] = value;
  });

  if (outcome.isKept) {
    new Notice(`Note Type Creator: "${targetPath}" already has a value for "${key}", so it was not changed.`);
  }
}

async function createEmptyNote(app: App, targetPath: string): Promise<TFile> {
  const folderPath = parentPath(targetPath);
  let folder = folderPath ? app.vault.getAbstractFileByPath(folderPath) : app.vault.getRoot();
  if (!folder) {
    await app.vault.createFolder(folderPath);
    folder = app.vault.getAbstractFileByPath(folderPath);
  }

  // Applies the user's default template.
  if (requireApiVersion('1.16.0') && folder instanceof TFolder) {
    const name = targetPath.slice(targetPath.lastIndexOf('/') + 1, -'.md'.length);
    // With a dot in the name, the extension says which part is the name.
    return await app.fileManager.createNewNote({ name: name.includes('.') ? `${name}.md` : name, parent: folder });
  }

  return await app.vault.create(targetPath, '');
}

function formatValue(app: App, { commaList, key, sourcePath, value, wikilinkFields }: NoteRequest): string | string[] {
  const shouldWikilink = wikilinkFields.split(',').map((field) => field.trim()).includes(key);

  function formatOne(raw: string): string {
    const trimmed = raw.trim();
    if (!trimmed || trimmed.startsWith('[[')) {
      return trimmed;
    }
    // Use the resolved name when there is one; otherwise drop any folder, so a
    // Note the cache has not indexed yet is not written as `[[folder/Note]]`.
    const name = app.metadataCache.getFirstLinkpathDest(trimmed, sourcePath)?.basename
      ?? trimmed.slice(trimmed.lastIndexOf('/') + 1);
    return shouldWikilink ? `[[${name}]]` : name;
  }

  const items = splitOnCommas(value);
  if (commaList && items.length > 1) {
    return items.map(formatOne).filter(Boolean);
  }
  return formatOne(items.join(','));
}

function isEmpty(value: unknown): boolean {
  return value === undefined || value === null || value === '' || (Array.isArray(value) && value.length === 0);
}

function parentPath(path: string): string {
  return path.slice(0, Math.max(0, path.lastIndexOf('/')));
}

/** Splits on commas; `\\,` is a literal comma. */
function splitOnCommas(value: string): string[] {
  const items = [''];
  for (const token of value.match(/\\,|,|\\|[^\\,]+/g) ?? []) {
    if (token === ',') {
      items.push('');
    } else {
      items.push(`${items.pop() ?? ''}${token === '\\,' ? ',' : token}`);
    }
  }
  return items;
}
