# Contributing to Arbor

Arbor is licensed under the GNU AGPL-3.0. Contributions are accepted under that same license.

The design, templates, and source in this repository are original to Arbor. [Trellis](https://github.com/mindfold-ai/Trellis) is the inspiration for the idea of a repo-local agent harness. Study it for the problem it solves, and write Arbor changes here in this repository's own structure and wording.

## Setup

Node.js 20 or newer.

```bash
npm install
npm run build
npm test
```

`npm run check` runs lint, typecheck, build, and tests.

## Pull requests

- Keep a change focused. A command, a template, and its tests belong together.
- Run `npm run check` before opening the pull request.
- Update `README.md` and `README_zh-CN.md` when a command or a file layout changes.
- Leave `dist/` and `node_modules/` untracked. The build output is produced by CI and by `npm run build`.
- Spec templates under `src/templates.ts` are starter text for other repositories. Task directories and the journal in a user's project are theirs; `arbor init --force` must keep leaving those files alone.

## Project layout

| Path | Role |
| --- | --- |
| `src/cli.ts` | Argument parsing and command wiring |
| `src/bin.ts` | Executable entry |
| `src/init.ts` | Scaffold for `.arbor/` and platform files |
| `src/tasks.ts` | Task records and the focus pointer |
| `src/memory.ts` | Journal append and list |
| `src/context.ts` | Context bundle |
| `src/templates.ts` | Spec, skill, and instruction text |
| `test/` | Vitest tests, using temporary directories |

`--cwd` is how tests and scripts point the CLI at a directory. Library functions take an absolute project root and avoid reading the process working directory themselves.
