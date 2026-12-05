import { MemoryEntry } from './types.js';

/**
 * Journal files are markdown. Each entry is a level-2 heading whose text is an
 * ISO timestamp, a blank line, and a body. A line in a body that starts with
 * "## " would start a new entry, so callers keep bodies free of that prefix.
 */
export function parseJournal(markdown: string): MemoryEntry[] {
  const text = markdown.replace(/\r\n/g, '\n');
  const parts = text.split(/\n(?=## )/);
  const entries: MemoryEntry[] = [];
  for (const part of parts) {
    if (!part.startsWith('## ')) continue;
    const newline = part.indexOf('\n');
    if (newline === -1) continue;
    const at = part.slice(3, newline).trim();
    const body = part.slice(newline + 1).trim();
    if (!at || !body) continue;
    entries.push({ at, text: body });
  }
  return entries;
}

export function appendJournal(markdown: string, entry: MemoryEntry): string {
  const text = markdown.replace(/\r\n/g, '\n').replace(/\s*$/, '');
  return `${text}\n\n## ${entry.at}\n\n${entry.text.trim()}\n`;
}
