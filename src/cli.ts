import path from 'node:path';
import { Command, CommanderError } from 'commander';

import { buildContext, contextPath, writeContextSnapshot } from './context.js';
import { writeText } from './fsutil.js';
import { initProject } from './init.js';
import { ArborError, stdio, writeError, writeLine, type IO } from './io.js';
import { addMemory, readMemory } from './memory.js';
import { directoryExists, displayPath, parseTaskId, requireProject } from './project.js';
import { renderStatus } from './status.js';
import {
  addTaskNote,
  completeTask,
  createTask,
  listTasks,
  loadTask,
  parsePriority,
  parseStatusFilter,
  readTaskDocument,
  startTask,
  taskDir,
} from './tasks.js';
import { packageVersion } from './version.js';

export interface MainOptions {
  io?: IO;
}

function extractCwd(argv: string[]): { cwd?: string; rest: string[] } {
  const rest: string[] = [];
  let cwd: string | undefined;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === undefined) continue;
    if (arg === '--') {
      rest.push(...argv.slice(index));
      break;
    }
    if (arg === '--cwd') {
      const next = argv[index + 1];
      if (next === undefined || next.startsWith('-')) {
        throw new ArborError('`--cwd` requires a directory path.');
      }
      cwd = next;
      index += 1;
      continue;
    }
    if (arg.startsWith('--cwd=')) {
      const value = arg.slice('--cwd='.length);
      if (!value) throw new ArborError('`--cwd` requires a directory path.');
      cwd = value;
      continue;
    }
    rest.push(arg);
  }
  return { cwd, rest };
}

function collectList(value: string, previous: string[] | undefined): string[] {
  return [...(previous ?? []), value];
}

async function assertCwd(cwd: string): Promise<void> {
  if (!(await directoryExists(cwd))) {
    throw new ArborError(`Directory does not exist: ${cwd}`);
  }
}

function formatTaskLine(task: { id: string; status: string; priority: string; assignee: string; title: string }): string {
  const who = task.assignee || '-';
  return `${task.id}  ${task.status}  ${task.priority}  ${who}  ${task.title}`;
}

export async function main(argv: string[], options: MainOptions = {}): Promise<number> {
  const io = options.io ?? stdio;
  try {
    const extracted = extractCwd(argv);
    const cwd = path.resolve(extracted.cwd ?? process.cwd());

    const program = new Command();
    program
      .name('arbor')
      .description('Repo-local harness for AI coding agents: specs, tasks, and memory.')
      .version(packageVersion())
      .showHelpAfterError(false)
      .exitOverride();
    program.configureOutput({
      writeOut: (chunk) => io.stdout(chunk),
      writeErr: (chunk) => io.stderr(chunk),
    });
    program.addHelpText(
      'after',
      `
Examples:
  arbor init --developer ada
  arbor task create "Add a health check" --priority high
  arbor task start ARB-001
  arbor memory add "Health checks stay unauthenticated."
  arbor context
`,
    );

    program
      .command('init')
      .description('Create .arbor/ and agent instruction files')
      .option('-d, --developer <name>', 'developer name recorded in the project')
      .option('-n, --name <name>', 'project name recorded in the project')
      .option(
        '-p, --platform <name>',
        'agent platform to wire (repeatable: claude, cursor, codex, copilot)',
        collectList,
      )
      .option(
        '-f, --force',
        'overwrite spec templates, .arbor/README.md, and .arbor/tasks/README.md',
        false,
      )
      .action(async (cmd: { developer?: string; name?: string; platform?: string[]; force?: boolean }) => {
        await initProject({
          cwd,
          io,
          developer: cmd.developer,
          name: cmd.name,
          platforms: cmd.platform,
          force: Boolean(cmd.force),
        });
      });

    const task = program.command('task').description('Create, list, and update tasks');
    task.action(() => {
      task.outputHelp();
    });

    task
      .command('create')
      .description('Create a task directory with a PRD stub')
      .argument('<title...>', 'short title')
      .option('--priority <level>', 'low, normal, or high', 'normal')
      .option('--assignee <name>', 'person responsible for the task', '')
      .option('--body <text>', 'outcome written into the PRD')
      .action(async (titleParts: string[], cmd: { priority: string; assignee: string; body?: string }) => {
        await assertCwd(cwd);
        const root = await requireProject(cwd);
        const created = await createTask(root, {
          title: titleParts.join(' '),
          priority: parsePriority(cmd.priority),
          assignee: cmd.assignee,
          outcome: cmd.body ?? '',
        });
        await writeContextSnapshot(root);
        writeLine(io, `Created ${created.id} — ${created.title}`);
        writeLine(io, `  ${displayPath(root, taskDir(root, created.id))}`);
      });

    task
      .command('list')
      .description('List tasks')
      .option('--status <status>', 'show only open, active, or done')
      .action(async (cmd: { status?: string }) => {
        await assertCwd(cwd);
        const root = await requireProject(cwd);
        const filter = cmd.status ? parseStatusFilter(cmd.status) : undefined;
        const tasks = (await listTasks(root)).filter((item) => (filter ? item.status === filter : true));
        if (tasks.length === 0) {
          writeLine(io, filter ? `No ${filter} tasks.` : 'No tasks yet. Create one with `arbor task create "title"`.');
          return;
        }
        for (const item of tasks) writeLine(io, formatTaskLine(item));
      });

    task
      .command('show')
      .description('Show a task, its PRD, and its notes')
      .argument('<id>', 'task id, such as ARB-001')
      .action(async (id: string) => {
        await assertCwd(cwd);
        const root = await requireProject(cwd);
        const item = await loadTask(root, id);
        const prd = await readTaskDocument(root, item.id, 'prd.md');
        const notes = await readTaskDocument(root, item.id, 'notes.md');
        writeLine(io, formatTaskLine(item));
        writeLine(io, `created: ${item.createdAt}`);
        writeLine(io, `updated: ${item.updatedAt}`);
        if (item.startedAt) writeLine(io, `started: ${item.startedAt}`);
        if (item.completedAt) writeLine(io, `completed: ${item.completedAt}`);
        writeLine(io, `path: ${displayPath(root, taskDir(root, item.id))}`);
        writeLine(io, '');
        writeLine(io, prd.trim());
        writeLine(io, '');
        writeLine(io, notes.trim());
      });

    task
      .command('start')
      .description('Make a task the focus. The previous focus returns to open.')
      .argument('<id>', 'task id, such as ARB-001')
      .action(async (id: string) => {
        await assertCwd(cwd);
        const root = await requireProject(cwd);
        const item = await startTask(root, id);
        await writeContextSnapshot(root);
        writeLine(io, `Started ${item.id} — ${item.title}`);
      });

    task
      .command('done')
      .description('Mark a task done and clear it from the focus when it is current')
      .argument('<id>', 'task id, such as ARB-001')
      .action(async (id: string) => {
        await assertCwd(cwd);
        const root = await requireProject(cwd);
        const result = await completeTask(root, id);
        await writeContextSnapshot(root);
        writeLine(
          io,
          result.already ? `${result.task.id} is already done.` : `Completed ${result.task.id} — ${result.task.title}`,
        );
      });

    task
      .command('note')
      .description('Append a note to a task')
      .argument('<id>', 'task id, such as ARB-001')
      .argument('<text...>', 'note text')
      .action(async (id: string, textParts: string[]) => {
        await assertCwd(cwd);
        const root = await requireProject(cwd);
        const normalized = parseTaskId(id);
        const entry = await addTaskNote(root, normalized, textParts.join(' '));
        await writeContextSnapshot(root);
        writeLine(io, `Noted ${entry.at} on ${normalized}`);
      });

    const memory = program.command('memory').description('Append-only project memory');
    memory.action(() => {
      memory.outputHelp();
    });

    memory
      .command('add')
      .description('Append a journal entry')
      .argument('<text...>', 'what the next session should remember')
      .action(async (textParts: string[]) => {
        await assertCwd(cwd);
        const root = await requireProject(cwd);
        const entry = await addMemory(root, textParts.join(' '));
        await writeContextSnapshot(root);
        writeLine(io, `Remembered ${entry.at}`);
      });

    memory
      .command('list')
      .description('List journal entries, oldest first')
      .option('--limit <n>', 'number of most recent entries to show', '20')
      .action(async (cmd: { limit: string }) => {
        await assertCwd(cwd);
        const root = await requireProject(cwd);
        const limit = Number(cmd.limit);
        if (!Number.isInteger(limit) || limit < 0) {
          throw new ArborError('Memory limit must be a non-negative integer.');
        }
        const all = await readMemory(root);
        const entries = limit === 0 ? [] : all.slice(-limit);
        if (entries.length === 0) {
          writeLine(
            io,
            all.length === 0
              ? 'No memory yet. Add one with `arbor memory add "..."`.'
              : 'No entries in this window.',
          );
          return;
        }
        for (const entry of entries) {
          writeLine(io, entry.at);
          writeLine(io, `  ${entry.text.replace(/\n/g, '\n  ')}`);
          writeLine(io, '');
        }
      });

    program
      .command('context')
      .description('Print the context bundle an agent should read')
      .option('-t, --task <id>', 'focus this task instead of the active one')
      .option('-w, --write', 'also write .arbor/CONTEXT.md for this selection', false)
      .option('--limit <n>', 'how many recent memory entries to include', '10')
      .action(async (cmd: { task?: string; write?: boolean; limit: string }) => {
        await assertCwd(cwd);
        const root = await requireProject(cwd);
        const limit = Number(cmd.limit);
        if (!Number.isInteger(limit) || limit < 0) {
          throw new ArborError('Memory limit must be a non-negative integer.');
        }
        const text = await buildContext(root, { taskId: cmd.task, memoryLimit: limit });
        if (cmd.write) await writeText(contextPath(root), text);
        io.stdout(text.endsWith('\n') ? text : `${text}\n`);
      });

    program
      .command('status')
      .description('Show the project summary')
      .action(async () => {
        await assertCwd(cwd);
        const root = await requireProject(cwd);
        io.stdout(await renderStatus(root));
      });

    if (extracted.rest.length === 0) {
      program.outputHelp();
      return 0;
    }

    await program.parseAsync(extracted.rest, { from: 'user' });
    return 0;
  } catch (error) {
    if (error instanceof CommanderError) return error.exitCode;
    if (error instanceof ArborError) {
      writeError(io, error.message);
      return error.exitCode;
    }
    const message = error instanceof Error ? (error.stack ?? error.message) : String(error);
    writeError(io, message);
    return 1;
  }
}
