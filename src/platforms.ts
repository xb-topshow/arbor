import { rm } from 'node:fs/promises';
import path from 'node:path';

import { stripManagedBlock, upsertManagedBlock } from './blocks.js';
import { pathExists, readText, writeText } from './fsutil.js';
import { ensureDirectory } from './project.js';
import { OWNED_FILE_MARK, cursorRule, managedBlock } from './templates.js';
import { ArborConfig, Platform } from './types.js';

export interface PlatformWriteResult {
  wrote: string[];
  removed: string[];
}

interface SharedFile {
  platform: Platform;
  relativePath: string;
}

const SHARED_FILES: SharedFile[] = [
  { platform: 'claude', relativePath: 'CLAUDE.md' },
  { platform: 'codex', relativePath: 'AGENTS.md' },
  { platform: 'copilot', relativePath: '.github/copilot-instructions.md' },
];

async function writeOwned(file: string, contents: string): Promise<void> {
  await ensureDirectory(path.dirname(file));
  await writeText(file, contents);
}

async function mergeShared(file: string, block: string): Promise<void> {
  await ensureDirectory(path.dirname(file));
  const existing = (await pathExists(file)) ? await readText(file) : '';
  await writeText(file, upsertManagedBlock(existing, block));
}

async function removeShared(file: string): Promise<boolean> {
  if (!(await pathExists(file))) return false;
  const existing = await readText(file);
  if (!existing.includes('<!-- arbor:begin -->')) return false;
  const stripped = stripManagedBlock(existing);
  if (!stripped) {
    await rm(file, { force: true });
  } else {
    await writeText(file, stripped);
  }
  return true;
}

async function removeOwned(file: string): Promise<boolean> {
  if (!(await pathExists(file))) return false;
  const existing = await readText(file);
  if (!existing.includes(OWNED_FILE_MARK)) return false;
  await rm(file, { force: true });
  return true;
}

export async function applyPlatforms(root: string, config: ArborConfig): Promise<PlatformWriteResult> {
  const wrote: string[] = [];
  const removed: string[] = [];
  const selected = new Set<Platform>(config.platforms);
  const block = managedBlock();

  for (const entry of SHARED_FILES) {
    const file = path.join(root, entry.relativePath);
    if (selected.has(entry.platform)) {
      await mergeShared(file, block);
      wrote.push(file);
    } else if (await removeShared(file)) {
      removed.push(file);
    }
  }

  const cursorFile = path.join(root, '.cursor', 'rules', 'arbor.mdc');
  if (selected.has('cursor')) {
    await writeOwned(cursorFile, cursorRule(config));
    wrote.push(cursorFile);
  } else if (await removeOwned(cursorFile)) {
    removed.push(cursorFile);
  }

  return { wrote, removed };
}
