import path from 'node:path';

import { pathExists, readText, writeText } from './fsutil.js';
import { appendJournal, parseJournal } from './journal.js';
import { ArborError } from './io.js';
import { journalTemplate } from './templates.js';
import { MemoryEntry } from './types.js';

export function journalPath(root: string): string {
  return path.join(root, '.arbor', 'memory', 'journal.md');
}

export async function readMemory(root: string): Promise<MemoryEntry[]> {
  const file = journalPath(root);
  if (!(await pathExists(file))) return [];
  return parseJournal(await readText(file));
}

export async function addMemory(root: string, text: string, now = new Date()): Promise<MemoryEntry> {
  const body = text.trim();
  if (!body) throw new ArborError('A memory entry needs some text.');
  const file = journalPath(root);
  const current = (await pathExists(file)) ? await readText(file) : journalTemplate();
  const entry: MemoryEntry = { at: now.toISOString(), text: body };
  await writeText(file, appendJournal(current, entry));
  return entry;
}
