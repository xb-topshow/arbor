import { access, readFile, writeFile } from 'node:fs/promises';

import { ArborError } from './io.js';

export async function pathExists(file: string): Promise<boolean> {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

export async function readText(file: string): Promise<string> {
  const text = await readFile(file, 'utf8');
  return text.replace(/\r\n/g, '\n');
}

export async function writeText(file: string, contents: string): Promise<void> {
  const normalized = contents.replace(/\r\n/g, '\n');
  const withNewline = normalized.endsWith('\n') ? normalized : `${normalized}\n`;
  await writeFile(file, withNewline, 'utf8');
}

export async function readJson(file: string): Promise<unknown> {
  const text = await readText(file);
  try {
    return JSON.parse(text) as unknown;
  } catch {
    throw new ArborError(`Could not parse JSON: ${file}`);
  }
}

export async function writeJson(file: string, value: unknown): Promise<void> {
  await writeText(file, `${JSON.stringify(value, null, 2)}\n`);
}
