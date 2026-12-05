import { readdir } from 'node:fs/promises';
import path from 'node:path';

import { pathExists, readText, writeText } from './fsutil.js';
import { ArborError } from './io.js';
import { readMemory } from './memory.js';
import { loadConfig } from './project.js';
import { ruleList } from './templates.js';
import { listTasks, loadTask, readActiveId, readTaskDocument } from './tasks.js';
import { MemoryEntry, Priority, TaskStatus } from './types.js';

export interface ContextTaskLine {
  id: string;
  title: string;
  status: TaskStatus;
  priority: Priority;
  assignee: string;
}

export interface ContextFocus {
  id: string;
  title: string;
  status: TaskStatus;
  priority: Priority;
  assignee: string;
  prd: string;
  notes: string;
}

export interface ContextDocument {
  projectName: string;
  developer: string;
  generatedAt: string;
  specs: { name: string; body: string }[];
  tasks: ContextTaskLine[];
  hiddenDone: number;
  focus: ContextFocus | null;
  memory: MemoryEntry[];
  memoryTotal: number;
}

const TASK_INDEX_LIMIT = 20;

export function renderContext(doc: ContextDocument): string {
  const lines: string[] = [
    '# Arbor context',
    '',
    `Project: ${doc.projectName}`,
    `Developer: ${doc.developer}`,
    `Generated: ${doc.generatedAt}`,
    '',
    '## How to work',
    '',
    ruleList(),
    '',
    '## Specs',
    '',
  ];

  if (doc.specs.length === 0) {
    lines.push('No spec files yet.', '');
  } else {
    for (const spec of doc.specs) {
      lines.push(`### ${spec.name}`, '', spec.body.trim(), '');
    }
  }

  lines.push('## Tasks', '');
  if (doc.focus) {
    const who = doc.focus.assignee || 'unassigned';
    lines.push(
      `Focus: ${doc.focus.id} — ${doc.focus.title}`,
      `status: ${doc.focus.status}`,
      `priority: ${doc.focus.priority}`,
      `assignee: ${who}`,
      '',
    );
  } else if (doc.tasks.length === 0 && doc.hiddenDone === 0) {
    lines.push('No tasks yet. Create one with `arbor task create "title"`.', '');
  } else {
    lines.push('No active task. Start one with `arbor task start <id>`.', '');
  }

  const visible = doc.tasks.slice(0, TASK_INDEX_LIMIT);
  if (visible.length > 0) {
    for (const task of visible) {
      const who = task.assignee || '-';
      lines.push(`- ${task.id}  ${task.status}  ${task.priority}  ${who}  ${task.title}`);
    }
    const extra = doc.tasks.length - visible.length;
    if (extra > 0) lines.push(`- … ${extra} more open or active tasks`);
    lines.push('');
  }
  if (doc.hiddenDone > 0) {
    lines.push(`${doc.hiddenDone} done task${doc.hiddenDone === 1 ? '' : 's'} omitted from this index.`, '');
  }

  if (doc.focus) {
    lines.push('### prd.md', '', doc.focus.prd.trim() || '(empty)', '', '### notes.md', '', doc.focus.notes.trim() || '(empty)', '');
  }

  lines.push('## Memory', '');
  if (doc.memory.length === 0 && doc.memoryTotal === 0) {
    lines.push('No memory yet. Add a durable decision with `arbor memory add "..."`.', '');
  } else if (doc.memory.length === 0) {
    lines.push('Memory omitted for this bundle.', '');
  } else {
    lines.push('Oldest first.', '');
    for (const entry of doc.memory) {
      lines.push(`### ${entry.at}`, '', entry.text.trim(), '');
    }
  }

  return `${lines.join('\n').replace(/\n{3,}/g, '\n\n').trim()}\n`;
}

export async function loadSpecFiles(root: string): Promise<{ name: string; body: string }[]> {
  const dir = path.join(root, '.arbor', 'spec');
  if (!(await pathExists(dir))) {
    throw new ArborError('Missing .arbor/spec. Run `arbor init` again.');
  }
  const names = (await readdir(dir)).filter((name) => name.endsWith('.md')).sort();
  const specs: { name: string; body: string }[] = [];
  for (const name of names) {
    specs.push({ name, body: await readText(path.join(dir, name)) });
  }
  return specs;
}

export interface BuildContextOptions {
  taskId?: string;
  memoryLimit?: number;
  now?: Date;
}

export async function buildContext(root: string, options: BuildContextOptions = {}): Promise<string> {
  const doc = await collectContext(root, options);
  return renderContext(doc);
}

export async function collectContext(root: string, options: BuildContextOptions = {}): Promise<ContextDocument> {
  const config = await loadConfig(root);
  const tasks = await listTasks(root);
  const limit = options.memoryLimit ?? 10;
  if (!Number.isInteger(limit) || limit < 0) {
    throw new ArborError('Memory limit must be a non-negative integer.');
  }
  const allMemory = await readMemory(root);
  const memory = limit === 0 ? [] : allMemory.slice(-limit);
  const activeId = options.taskId ? (await loadTask(root, options.taskId)).id : await readActiveId(root);

  let focus: ContextFocus | null = null;
  if (activeId) {
    const match = tasks.find((task) => task.id === activeId);
    const task = match ?? (await loadTask(root, activeId));
    focus = {
      id: task.id,
      title: task.title,
      status: task.status,
      priority: task.priority,
      assignee: task.assignee,
      prd: await readTaskDocument(root, task.id, 'prd.md'),
      notes: await readTaskDocument(root, task.id, 'notes.md'),
    };
  }

  const openTasks = tasks.filter((task) => task.status !== 'done');
  return {
    projectName: config.name,
    developer: config.developer,
    generatedAt: (options.now ?? new Date()).toISOString(),
    specs: await loadSpecFiles(root),
    tasks: openTasks.map((task) => ({
      id: task.id,
      title: task.title,
      status: task.status,
      priority: task.priority,
      assignee: task.assignee,
    })),
    hiddenDone: tasks.length - openTasks.length,
    focus,
    memory,
    memoryTotal: allMemory.length,
  };
}

export function contextPath(root: string): string {
  return path.join(root, '.arbor', 'CONTEXT.md');
}

export async function writeContextSnapshot(root: string, now = new Date()): Promise<string> {
  const text = await buildContext(root, { now });
  await writeText(contextPath(root), text);
  return text;
}
