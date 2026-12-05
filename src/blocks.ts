import { MANAGED_BEGIN, MANAGED_END } from './templates.js';

const BLOCK_PATTERN = /<!-- arbor:begin -->[\s\S]*?<!-- arbor:end -->\n?/;

export function upsertManagedBlock(existing: string, block: string): string {
  const wrapped = `${MANAGED_BEGIN}\n${block.trim()}\n${MANAGED_END}\n`;
  const normalized = existing.replace(/\r\n/g, '\n');
  if (BLOCK_PATTERN.test(normalized)) {
    return normalized.replace(BLOCK_PATTERN, wrapped);
  }
  const base = normalized.replace(/\s*$/, '');
  if (!base) return wrapped;
  return `${base}\n\n${wrapped}`;
}

export function stripManagedBlock(existing: string): string {
  return existing
    .replace(/\r\n/g, '\n')
    .replace(BLOCK_PATTERN, '')
    .replace(/[ \t]+\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
