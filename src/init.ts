import path from 'node:path';

import { writeContextSnapshot } from './context.js';
import { pathExists, writeText } from './fsutil.js';
import { ArborError, writeLine, type IO } from './io.js';
import { applyPlatforms } from './platforms.js';
import {
  detectDeveloper,
  directoryExists,
  displayPath,
  ensureDirectory,
  findProject,
  loadConfig,
  normalizePlatforms,
  saveConfig,
} from './project.js';
import {
  agentInstructions,
  arborReadme,
  architectureSpec,
  guidelinesSpec,
  journalTemplate,
  projectSpec,
  skillDocument,
  tasksReadme,
} from './templates.js';
import { ArborConfig, Platform } from './types.js';
import { packageVersion } from './version.js';

export interface InitOptions {
  cwd: string;
  io: IO;
  developer?: string;
  name?: string;
  platforms?: string[];
  force: boolean;
}

interface Placement {
  file: string;
  action: 'created' | 'kept' | 'overwrote';
}

async function placeUserFile(
  file: string,
  contents: string,
  force: boolean,
): Promise<Placement> {
  if (await pathExists(file)) {
    if (!force) return { file, action: 'kept' };
    await writeText(file, contents);
    return { file, action: 'overwrote' };
  }
  await ensureDirectory(path.dirname(file));
  await writeText(file, contents);
  return { file, action: 'created' };
}

async function placeOnce(file: string, contents: string): Promise<Placement> {
  if (await pathExists(file)) return { file, action: 'kept' };
  await ensureDirectory(path.dirname(file));
  await writeText(file, contents);
  return { file, action: 'created' };
}

export async function initProject(options: InitOptions): Promise<void> {
  const cwd = path.resolve(options.cwd);
  if (!(await directoryExists(cwd))) {
    throw new ArborError(`Directory does not exist: ${cwd}`);
  }

  const found = await findProject(cwd);
  if (found && found !== cwd) {
    throw new ArborError(
      `This directory is inside an Arbor project at ${found}. Run arbor from that directory.`,
    );
  }

  const arbor = path.join(cwd, '.arbor');
  await ensureDirectory(path.join(arbor, 'spec'));
  await ensureDirectory(path.join(arbor, 'tasks'));
  await ensureDirectory(path.join(arbor, 'memory'));

  const already = await pathExists(path.join(arbor, 'arbor.json'));
  const previous = already ? await loadConfig(cwd) : null;
  const platforms: Platform[] = options.platforms
    ? normalizePlatforms(options.platforms)
    : (previous?.platforms ?? normalizePlatforms(['claude', 'cursor', 'codex', 'copilot']));

  const now = new Date().toISOString();
  const developer =
    options.developer?.trim() ||
    previous?.developer ||
    (await detectDeveloper(cwd));
  if (!developer.trim()) {
    throw new ArborError('A developer name is required. Pass --developer.');
  }

  const config: ArborConfig = {
    version: 1,
    cliVersion: packageVersion(),
    name: options.name?.trim() || previous?.name || path.basename(cwd),
    developer: developer.trim(),
    platforms,
    createdAt: previous?.createdAt ?? now,
    updatedAt: now,
  };
  await saveConfig(cwd, config);

  const placements: Placement[] = [];
  placements.push(await placeUserFile(path.join(arbor, 'spec', 'project.md'), projectSpec(), options.force));
  placements.push(
    await placeUserFile(path.join(arbor, 'spec', 'guidelines.md'), guidelinesSpec(), options.force),
  );
  placements.push(
    await placeUserFile(path.join(arbor, 'spec', 'architecture.md'), architectureSpec(), options.force),
  );
  placements.push(await placeUserFile(path.join(arbor, 'README.md'), arborReadme(), options.force));
  placements.push(await placeUserFile(path.join(arbor, 'tasks', 'README.md'), tasksReadme(), options.force));
  placements.push(await placeOnce(path.join(arbor, 'memory', 'journal.md'), journalTemplate()));

  const agentFile = path.join(arbor, 'AGENT.md');
  const skillFile = path.join(cwd, '.agents', 'skills', 'arbor', 'SKILL.md');
  await writeText(agentFile, agentInstructions(config));
  await ensureDirectory(path.dirname(skillFile));
  await writeText(skillFile, skillDocument());

  const platformResult = await applyPlatforms(cwd, config);
  await writeContextSnapshot(cwd);

  const verb = already ? 'Refreshed Arbor' : 'Initialized Arbor';
  writeLine(options.io, `${verb} in ${cwd}`);
  writeLine(options.io, `  developer: ${config.developer}`);
  writeLine(options.io, `  project: ${config.name}`);
  writeLine(options.io, `  platforms: ${config.platforms.join(', ')}`);
  for (const placement of placements) {
    writeLine(options.io, `  ${placement.action}: ${displayPath(cwd, placement.file)}`);
  }
  for (const file of [agentFile, skillFile]) {
    writeLine(options.io, `  wrote: ${displayPath(cwd, file)}`);
  }
  for (const file of platformResult.wrote) {
    writeLine(options.io, `  wrote: ${displayPath(cwd, file)}`);
  }
  for (const file of platformResult.removed) {
    writeLine(options.io, `  removed: ${displayPath(cwd, file)}`);
  }
  writeLine(options.io, '  wrote: .arbor/CONTEXT.md');
  writeLine(options.io, '');
  writeLine(options.io, 'Next:');
  writeLine(options.io, '  1. Edit .arbor/spec/project.md and .arbor/spec/guidelines.md');
  writeLine(options.io, '  2. arbor task create "Your first task"');
  writeLine(options.io, '  3. arbor task start ARB-001');
  writeLine(options.io, '  4. arbor context');
}
