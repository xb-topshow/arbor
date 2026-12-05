import { readMemory } from './memory.js';
import { loadConfig } from './project.js';
import { listTasks, loadTask, readActiveId } from './tasks.js';
import { pathExists } from './fsutil.js';
import path from 'node:path';

export async function renderStatus(root: string): Promise<string> {
  const config = await loadConfig(root);
  const tasks = await listTasks(root);
  const memory = await readMemory(root);
  const activeId = await readActiveId(root);
  const counts = {
    open: tasks.filter((task) => task.status === 'open').length,
    active: tasks.filter((task) => task.status === 'active').length,
    done: tasks.filter((task) => task.status === 'done').length,
  };

  let activeLine = 'Active: none';
  if (activeId) {
    const file = path.join(root, '.arbor', 'tasks', activeId, 'task.json');
    if (await pathExists(file)) {
      const task = await loadTask(root, activeId);
      activeLine = `Active: ${task.id}  ${task.status}  ${task.title}`;
    } else {
      activeLine = `Active: ${activeId}  missing task file`;
    }
  }

  return [
    `Arbor ${config.cliVersion}`,
    `Root: ${root}`,
    `Project: ${config.name}`,
    `Developer: ${config.developer}`,
    `Platforms: ${config.platforms.join(', ')}`,
    `Tasks: ${tasks.length} (${counts.active} active, ${counts.open} open, ${counts.done} done)`,
    activeLine,
    `Memory entries: ${memory.length}`,
    '',
  ].join('\n');
}
