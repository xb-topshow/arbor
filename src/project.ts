import { execFile } from 'node:child_process';
import { mkdir, stat } from 'node:fs/promises';
import path from 'node:path';
import { promisify } from 'node:util';

import { pathExists, readJson, writeJson } from './fsutil.js';
import { ArborError } from './io.js';
import { ArborConfig, Platform, isPlatform } from './types.js';

const execFileAsync = promisify(execFile);

export function arborDir(root: string): string {
  return path.join(root, '.arbor');
}

export function configPath(root: string): string {
  return path.join(arborDir(root), 'arbor.json');
}

export async function directoryExists(dir: string): Promise<boolean> {
  try {
    const info = await stat(dir);
    return info.isDirectory();
  } catch {
    return false;
  }
}

export async function findProject(start: string): Promise<string | null> {
  let dir = path.resolve(start);
  const filesystemRoot = path.parse(dir).root;
  for (;;) {
    if (await pathExists(configPath(dir))) return dir;
    if (dir === filesystemRoot) return null;
    const parent = path.dirname(dir);
    if (parent === dir) return null;
    dir = parent;
  }
}

export async function requireProject(start: string): Promise<string> {
  const found = await findProject(start);
  if (!found) {
    throw new ArborError(
      'Not an Arbor project (no .arbor/arbor.json found). Run `arbor init` in the repository root.',
    );
  }
  return found;
}

export async function ensureDirectory(dir: string): Promise<void> {
  await mkdir(dir, { recursive: true });
}

function expectString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ArborError(`${label} must be a non-empty string.`);
  }
  return value;
}

export function parseConfig(raw: unknown, file: string): ArborConfig {
  if (!raw || typeof raw !== 'object') {
    throw new ArborError(`${file} is not a JSON object.`);
  }
  const record = raw as Record<string, unknown>;
  if (record.version !== 1) {
    throw new ArborError(`${file} has version ${String(record.version)}. This CLI reads version 1.`);
  }
  const platformsRaw = record.platforms;
  if (!Array.isArray(platformsRaw) || platformsRaw.length === 0) {
    throw new ArborError(`${file} is missing platforms.`);
  }
  const platforms: Platform[] = [];
  for (const entry of platformsRaw) {
    if (typeof entry !== 'string' || !isPlatform(entry)) {
      throw new ArborError(`${file} lists an unknown platform: ${String(entry)}.`);
    }
    if (!platforms.includes(entry)) platforms.push(entry);
  }
  return {
    version: 1,
    cliVersion: expectString(record.cliVersion, `${file} cliVersion`),
    name: expectString(record.name, `${file} name`),
    developer: expectString(record.developer, `${file} developer`),
    platforms,
    createdAt: expectString(record.createdAt, `${file} createdAt`),
    updatedAt: expectString(record.updatedAt, `${file} updatedAt`),
  };
}

export async function loadConfig(root: string): Promise<ArborConfig> {
  const file = configPath(root);
  return parseConfig(await readJson(file), path.relative(root, file) || file);
}

export async function saveConfig(root: string, config: ArborConfig): Promise<void> {
  await writeJson(configPath(root), config);
}

export async function detectDeveloper(cwd: string): Promise<string> {
  try {
    const { stdout } = await execFileAsync('git', ['config', 'user.name'], { cwd });
    const name = stdout.trim();
    if (name) return name;
  } catch {
    // git is optional. Fall through to the environment user.
  }
  const fromEnv = process.env.USER || process.env.USERNAME;
  if (fromEnv && fromEnv.trim()) return fromEnv.trim();
  return 'developer';
}

export function normalizePlatforms(values: readonly string[]): Platform[] {
  const platforms: Platform[] = [];
  for (const value of values) {
    for (const part of value.split(',')) {
      const name = part.trim().toLowerCase();
      if (!name) continue;
      if (!isPlatform(name)) {
        throw new ArborError(
          `Unknown platform "${part.trim()}". Supported platforms: claude, cursor, codex, copilot.`,
        );
      }
      if (!platforms.includes(name)) platforms.push(name);
    }
  }
  if (platforms.length === 0) {
    throw new ArborError('Pick at least one platform: claude, cursor, codex, copilot.');
  }
  return platforms;
}

export function formatTaskId(n: number): string {
  return `ARB-${String(n).padStart(3, '0')}`;
}

export function parseTaskId(input: string): string {
  const match = /^ARB-(\d+)$/i.exec(input.trim());
  const digits = match?.[1];
  if (!digits) {
    throw new ArborError(`Not a task id: "${input}". Expected a form like ARB-001.`);
  }
  const n = Number(digits);
  if (!Number.isInteger(n) || n < 1) {
    throw new ArborError(`Not a task id: "${input}". Expected a form like ARB-001.`);
  }
  return formatTaskId(n);
}

export function displayPath(root: string, file: string): string {
  const relative = path.relative(root, file);
  return (relative || '.').split(path.sep).join('/');
}
