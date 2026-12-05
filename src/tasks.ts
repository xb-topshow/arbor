import { readdir, rm } from 'node:fs/promises';
import path from 'node:path';

import { pathExists, readJson, readText, writeJson, writeText } from './fsutil.js';
import { appendJournal, parseJournal } from './journal.js';
import { ArborError } from './io.js';
import { ensureDirectory, formatTaskId, parseTaskId } from './project.js';
import { notesTemplate, prdTemplate } from './templates.js';
import { MemoryEntry, Priority, TaskRecord, TaskStatus, isPriority, isTaskStatus } from './types.js';

function tasksRoot(root: string): string {
  return path.join(root, '.arbor', 'tasks');
}

export function taskDir(root: string, id: string): string {
  return path.join(tasksRoot(root), id);
}

function activePath(root: string): string {
  return path.join(root, '.arbor', 'active.json');
}

function expectString(value: unknown, label: string): string {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new ArborError(`${label} must be a non-empty string.`);
  }
  return value;
}

export function parseTaskRecord(raw: unknown, file: string): TaskRecord {
  if (!raw || typeof raw !== 'object') {
    throw new ArborError(`${file} is not a JSON object.`);
  }
  const record = raw as Record<string, unknown>;
  const status = record.status;
  const priority = record.priority;
  if (typeof status !== 'string' || !isTaskStatus(status)) {
    throw new ArborError(`${file} has an invalid status.`);
  }
  if (typeof priority !== 'string' || !isPriority(priority)) {
    throw new ArborError(`${file} has an invalid priority.`);
  }
  const startedAt = record.startedAt;
  const completedAt = record.completedAt;
  if (startedAt !== null && typeof startedAt !== 'string') {
    throw new ArborError(`${file} has an invalid startedAt.`);
  }
  if (completedAt !== null && typeof completedAt !== 'string') {
    throw new ArborError(`${file} has an invalid completedAt.`);
  }
  const assignee = record.assignee;
  if (typeof assignee !== 'string') {
    throw new ArborError(`${file} has an invalid assignee.`);
  }
  return {
    id: parseTaskId(expectString(record.id, `${file} id`)),
    title: expectString(record.title, `${file} title`),
    status,
    priority,
    assignee,
    createdAt: expectString(record.createdAt, `${file} createdAt`),
    updatedAt: expectString(record.updatedAt, `${file} updatedAt`),
    startedAt,
    completedAt,
  };
}

async function readTaskFile(root: string, id: string): Promise<TaskRecord> {
  const file = path.join(taskDir(root, id), 'task.json');
  if (!(await pathExists(file))) {
    throw new ArborError(`Task ${id} is missing task.json.`);
  }
  return parseTaskRecord(await readJson(file), `.arbor/tasks/${id}/task.json`);
}

export async function listTasks(root: string): Promise<TaskRecord[]> {
  const dir = tasksRoot(root);
  if (!(await pathExists(dir))) return [];
  const names = await readdir(dir);
  const ids = names
    .filter((name) => /^ARB-\d+$/.test(name))
    .sort((a, b) => Number(a.slice(4)) - Number(b.slice(4)));
  const tasks: TaskRecord[] = [];
  for (const id of ids) {
    tasks.push(await readTaskFile(root, id));
  }
  return tasks;
}

export async function loadTask(root: string, idInput: string): Promise<TaskRecord> {
  const id = parseTaskId(idInput);
  const file = path.join(taskDir(root, id), 'task.json');
  if (!(await pathExists(file))) {
    throw new ArborError(`No task ${id}. Create it with \`arbor task create\`.`);
  }
  const task = await readTaskFile(root, id);
  if (task.id !== id) {
    throw new ArborError(`${id}/task.json says its id is ${task.id}.`);
  }
  return task;
}

async function saveTask(root: string, task: TaskRecord): Promise<void> {
  await writeJson(path.join(taskDir(root, task.id), 'task.json'), task);
}

export async function readActiveId(root: string): Promise<string | null> {
  const file = activePath(root);
  if (!(await pathExists(file))) return null;
  const raw = await readJson(file);
  if (!raw || typeof raw !== 'object' || !('taskId' in raw)) {
    throw new ArborError('.arbor/active.json is invalid.');
  }
  const taskId = (raw as { taskId: unknown }).taskId;
  if (taskId === null) return null;
  if (typeof taskId !== 'string') {
    throw new ArborError('.arbor/active.json is invalid.');
  }
  return parseTaskId(taskId);
}

export async function writeActiveId(root: string, taskId: string | null): Promise<void> {
  const file = activePath(root);
  if (!taskId) {
    await rm(file, { force: true });
    return;
  }
  await writeJson(file, { taskId });
}

export interface CreateTaskInput {
  title: string;
  priority: Priority;
  assignee: string;
  outcome: string;
  now?: Date;
}

export async function createTask(root: string, input: CreateTaskInput): Promise<TaskRecord> {
  const title = input.title.trim();
  if (!title) throw new ArborError('A task needs a title.');
  const existing = await listTasks(root);
  let max = 0;
  for (const task of existing) {
    const n = Number(task.id.slice(4));
    if (n > max) max = n;
  }
  const id = formatTaskId(max + 1);
  const now = (input.now ?? new Date()).toISOString();
  const task: TaskRecord = {
    id,
    title,
    status: 'open',
    priority: input.priority,
    assignee: input.assignee.trim(),
    createdAt: now,
    updatedAt: now,
    startedAt: null,
    completedAt: null,
  };
  const dir = taskDir(root, id);
  await ensureDirectory(dir);
  await saveTask(root, task);
  const outcome = input.outcome.trim() || 'TODO: what is true when this task is done?';
  await writeText(path.join(dir, 'prd.md'), prdTemplate(id, title, outcome));
  await writeText(path.join(dir, 'notes.md'), notesTemplate());
  return task;
}

export async function readTaskDocument(root: string, id: string, name: 'prd.md' | 'notes.md'): Promise<string> {
  const file = path.join(taskDir(root, id), name);
  if (!(await pathExists(file))) return '';
  return readText(file);
}

export async function startTask(root: string, idInput: string, now = new Date()): Promise<TaskRecord> {
  const task = await loadTask(root, idInput);
  if (task.status === 'done') {
    throw new ArborError(`${task.id} is done. Create a follow-up task for more work.`);
  }
  const stamp = now.toISOString();
  const activeId = await readActiveId(root);
  if (activeId && activeId !== task.id) {
    const previousFile = path.join(taskDir(root, activeId), 'task.json');
    if (await pathExists(previousFile)) {
      const previous = await readTaskFile(root, activeId);
      if (previous.status === 'active') {
        previous.status = 'open';
        previous.updatedAt = stamp;
        await saveTask(root, previous);
      }
    }
  }
  task.status = 'active';
  task.startedAt = task.startedAt ?? stamp;
  task.updatedAt = stamp;
  await saveTask(root, task);
  await writeActiveId(root, task.id);
  return task;
}

export async function completeTask(root: string, idInput: string, now = new Date()): Promise<{ task: TaskRecord; already: boolean }> {
  const task = await loadTask(root, idInput);
  if (task.status === 'done') {
    return { task, already: true };
  }
  const stamp = now.toISOString();
  task.status = 'done';
  task.completedAt = stamp;
  task.updatedAt = stamp;
  await saveTask(root, task);
  const activeId = await readActiveId(root);
  if (activeId === task.id) await writeActiveId(root, null);
  return { task, already: false };
}

export async function addTaskNote(root: string, idInput: string, text: string, now = new Date()): Promise<MemoryEntry> {
  const task = await loadTask(root, idInput);
  const body = text.trim();
  if (!body) throw new ArborError('A note needs some text.');
  const file = path.join(taskDir(root, task.id), 'notes.md');
  const current = (await pathExists(file)) ? await readText(file) : notesTemplate();
  const entry: MemoryEntry = { at: now.toISOString(), text: body };
  await writeText(file, appendJournal(current, entry));
  task.updatedAt = entry.at;
  await saveTask(root, task);
  return entry;
}

export function taskNotes(markdown: string): MemoryEntry[] {
  return parseJournal(markdown);
}

export function parsePriority(input: string): Priority {
  const value = input.trim().toLowerCase();
  if (!isPriority(value)) {
    throw new ArborError('Priority must be one of: low, normal, high.');
  }
  return value;
}

export function parseStatusFilter(input: string): TaskStatus {
  const value = input.trim().toLowerCase();
  if (!isTaskStatus(value)) {
    throw new ArborError('Status must be one of: open, active, done.');
  }
  return value;
}
