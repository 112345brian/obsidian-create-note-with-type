import { parseLinktext } from 'obsidian';

// File types Obsidian opens that are not notes. Any other suffix after a dot is
// Part of the name, as in `Version 1.5`.
const NON_NOTE_EXTENSIONS = new Set([
  '3gp',
  'avif',
  'base',
  'bmp',
  'canvas',
  'flac',
  'gif',
  'jpeg',
  'jpg',
  'm4a',
  'mkv',
  'mov',
  'mp3',
  'mp4',
  'ogg',
  'ogv',
  'pdf',
  'png',
  'svg',
  'wav',
  'webm',
  'webp'
]);

const WIKILINK = /\[\[(?<inner>[^[\]]+)\]\]/g;

/**
 * The wikilink that covers a position in a line of Markdown.
 *
 * @param line - The line.
 * @param offset - The position in it.
 * @returns The link target without its alias, or `null`.
 */
export function linkAt(line: string, offset: number): null | string {
  for (const match of line.matchAll(WIKILINK)) {
    if (offset >= match.index && offset <= match.index + match[0].length) {
      const [target = ''] = (match.groups?.['inner'] ?? '').split('|', 1);
      // In a table the alias separator is written `\|`.
      return target.replace(/\\$/, '') || null;
    }
  }
  return null;
}

/**
 * The note a link points at, without heading, block reference or `.md`.
 *
 * @param linktext - The link text.
 * @returns The path, or `null` if the link is not to a note.
 */
export function noteTarget(linktext: string): null | string {
  const path = parseLinktext(linktext).path.trim();
  const extension = /\.(?<extension>[^./]+)$/.exec(path)?.groups?.['extension']?.toLowerCase() ?? '';
  if (!path || NON_NOTE_EXTENSIONS.has(extension)) {
    return null;
  }
  return extension === 'md' ? path.slice(0, -'.md'.length) : path;
}
