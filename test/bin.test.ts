import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const bin = path.resolve('dist/bin.js');
const runBin = existsSync(bin) ? describe : describe.skip;

runBin('built cli', () => {
  it('starts with a node shebang and initializes a fresh directory', () => {
    const first = readFileSync(bin, 'utf8').split('\n')[0];
    expect(first).toBe('#!/usr/bin/env node');

    const dir = mkdtempSync(path.join(tmpdir(), 'arbor-bin-'));
    try {
      const result = spawnSync(
        process.execPath,
        [bin, '--cwd', dir, 'init', '--developer', 'ci', '--platform', 'cursor'],
        { encoding: 'utf8' },
      );
      expect(result.status).toBe(0);
      expect(result.stdout).toContain('Initialized Arbor');
      expect(existsSync(path.join(dir, '.arbor', 'arbor.json'))).toBe(true);
      expect(existsSync(path.join(dir, '.cursor', 'rules', 'arbor.mdc'))).toBe(true);
      expect(existsSync(path.join(dir, '.arbor', 'CONTEXT.md'))).toBe(true);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
