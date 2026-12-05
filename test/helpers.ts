import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

import { main } from '../src/cli.js';
import type { IO } from '../src/io.js';

export async function withTemp(run: (dir: string) => Promise<void>): Promise<void> {
  const dir = await mkdtemp(path.join(tmpdir(), 'arbor-'));
  try {
    await run(dir);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

export function capture(): { io: IO; stdout: () => string; stderr: () => string } {
  const out: string[] = [];
  const err: string[] = [];
  return {
    io: {
      stdout: (chunk) => {
        out.push(chunk);
      },
      stderr: (chunk) => {
        err.push(chunk);
      },
    },
    stdout: () => out.join(''),
    stderr: () => err.join(''),
  };
}

export async function arbor(
  dir: string,
  args: string[],
): Promise<{ code: number; stdout: string; stderr: string }> {
  const cap = capture();
  const code = await main(['--cwd', dir, ...args], { io: cap.io });
  return { code, stdout: cap.stdout(), stderr: cap.stderr() };
}
