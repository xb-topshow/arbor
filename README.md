# Arbor

[简体中文](README_zh-CN.md)

Arbor is a repo-local harness for AI coding agents. It keeps project specs, a task list, and an append-only memory journal in `.arbor/`, then renders one context bundle the agent can load at the start of a session.

Coding agents forget the repository between sessions. Arbor puts that memory in the repo, so Claude Code, Cursor, Codex, GitHub Copilot, and any tool that reads `AGENTS.md` or `.agents/skills/` start from the same rules and the same task.

The package name is `@xb-topshow/arbor`. The command is `arbor`. The unscoped npm name `arbor` already belongs to another project.

Arbor is inspired by [Trellis](https://github.com/mindfold-ai/Trellis). The design, templates, and implementation are original to this project.

## Install

Node.js 20 or newer.

```bash
npm install -g @xb-topshow/arbor
arbor --help
```

From a checkout of this repository:

```bash
npm install
npm run build
node dist/bin.js --help
```

Publishing the package needs access to the `@xb-topshow` scope on npm (`npm publish --access public`).

## Quick start

```bash
cd your-repo
arbor init --developer your-name

# Edit the specs the agent will follow.
#   .arbor/spec/project.md
#   .arbor/spec/guidelines.md
#   .arbor/spec/architecture.md

arbor task create "Add a health check" --priority high --body "GET /health returns 200"
arbor task start ARB-001
arbor context
```

Open the repo in your coding agent. The instruction files from `arbor init` tell it to run `arbor context` before changing code. When the outcome is met:

```bash
arbor task note ARB-001 "Returned 200 from the new route."
arbor memory add "Health checks stay unauthenticated."
arbor task done ARB-001
```

## What lives in the repo

| Path | Role |
| --- | --- |
| `.arbor/spec/` | Stable rules. You edit these. |
| `.arbor/tasks/ARB-###/` | One outcome: `task.json`, `prd.md`, and `notes.md`. |
| `.arbor/memory/journal.md` | Decisions that should outlive a single task. |
| `.arbor/active.json` | The focus task. |
| `.arbor/CONTEXT.md` | Latest context bundle. Regenerated when tasks or memory change. |
| `.arbor/AGENT.md` | Generated agent instructions. |
| `.agents/skills/arbor/SKILL.md` | Shared skill for agents that read `.agents/skills/`. |

`arbor init` also writes a short Arbor section into the instruction file of each platform you select:

| Platform | File |
| --- | --- |
| `claude` | `CLAUDE.md` |
| `cursor` | `.cursor/rules/arbor.mdc` (always applied) |
| `codex` | `AGENTS.md` |
| `copilot` | `.github/copilot-instructions.md` |

Shared files keep your existing text. Arbor updates only the block between `<!-- arbor:begin -->` and `<!-- arbor:end -->`. `.cursor/rules/arbor.mdc`, `.arbor/AGENT.md`, and the skill file are regenerated. Put other Cursor rules in separate files.

Commit `.arbor/` and the instruction files. They are the shared memory of the project.

## Commands

### `arbor init`

Create `.arbor/` and wire agent instruction files.

```bash
arbor init [--developer <name>] [--name <project>] [--platform <name>]... [--force]
```

- `--developer` defaults to `git config user.name`, then the current user.
- `--platform` is `claude`, `cursor`, `codex`, or `copilot`. Repeat the flag, or pass a comma-separated list. The first init wires all four when the flag is omitted. A later init keeps the saved set unless you pass `--platform` again, which replaces that set.
- `--force` rewrites the spec templates, `.arbor/README.md`, and `.arbor/tasks/README.md`. Task directories and the journal stay in place.

Running `arbor init` in a subdirectory of an existing Arbor project fails, so a nested `.arbor/` is not created by accident.

### `arbor task`

```bash
arbor task create <title...> [--priority low|normal|high] [--assignee <name>] [--body <text>]
arbor task list [--status open|active|done]
arbor task show <id>
arbor task start <id>
arbor task note <id> <text...>
arbor task done <id>
```

Ids look like `ARB-001`. `arb-1` and `ARB-001` refer to the same task. `start` makes that task the focus and returns the previous focus to `open`. A done task stays done; open a new task for follow-up work. `done` is safe to repeat.

### `arbor memory`

```bash
arbor memory add <text...>
arbor memory list [--limit <n>]
```

The journal is markdown: a timestamp heading and a body per entry. `list` prints the oldest entry first.

### `arbor context`

Print the bundle an agent should read: working rules, every spec, the open-task index, the focus task's PRD and notes, and recent memory.

```bash
arbor context [--task <id>] [--limit <n>] [--write]
```

`--task` focuses that task for this print. `--limit` defaults to 10 memory entries (`0` omits memory). `--write` updates `.arbor/CONTEXT.md` to match this print. Task and memory commands refresh that snapshot on their own.

### `arbor status`

Show the project name, developer, platforms, task counts, focus task, and how many memory entries exist.

Every command accepts `--cwd <dir>` (or `--cwd=<dir>`) so you can point Arbor at a repository without changing the shell directory. Commands other than `init` walk upward from that directory until they find `.arbor/arbor.json`.

## How a session uses it

1. Fill in `.arbor/spec/` with rules that are specific to this repo.
2. Create a task whose PRD states the outcome.
3. Start the task so the context bundle has a focus.
4. Let the agent implement that outcome and append notes as it goes.
5. Store decisions the next session still needs with `arbor memory add`.
6. Mark the task done.

## Roadmap

- Session hooks that inject `arbor context` for Claude Code and Cursor
- A check that flags empty spec sections
- Per-developer journals, so a team can share specs and keep personal notes apart
- More agent platforms
- A way to promote durable notes from a finished task back into the specs

## Inspiration

[Trellis](https://github.com/mindfold-ai/Trellis), built by [Mindfold](https://github.com/mindfold-ai), showed that an agent harness belongs in the repository: specs, a task workflow, and memory that outlive a single chat. Arbor is an independent project in that spirit, under the same AGPL-3.0 terms, with its own templates and source.

## License

[GNU AGPL-3.0](LICENSE). Copyright (C) 2026 xb-topshow.

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md).
