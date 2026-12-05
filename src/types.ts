export const PLATFORMS = ['claude', 'cursor', 'codex', 'copilot'] as const;
export type Platform = (typeof PLATFORMS)[number];

export const PRIORITIES = ['low', 'normal', 'high'] as const;
export type Priority = (typeof PRIORITIES)[number];

export const TASK_STATUSES = ['open', 'active', 'done'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];

export interface ArborConfig {
  version: 1;
  cliVersion: string;
  name: string;
  developer: string;
  platforms: Platform[];
  createdAt: string;
  updatedAt: string;
}

export interface TaskRecord {
  id: string;
  title: string;
  status: TaskStatus;
  priority: Priority;
  assignee: string;
  createdAt: string;
  updatedAt: string;
  startedAt: string | null;
  completedAt: string | null;
}

export interface MemoryEntry {
  at: string;
  text: string;
}

export function isPlatform(value: string): value is Platform {
  return (PLATFORMS as readonly string[]).includes(value);
}

export function isPriority(value: string): value is Priority {
  return (PRIORITIES as readonly string[]).includes(value);
}

export function isTaskStatus(value: string): value is TaskStatus {
  return (TASK_STATUSES as readonly string[]).includes(value);
}
