# Arbor

[English](README.md)

Arbor 是一个放在仓库里的 AI 编程助手脚手架。它把项目规范、任务和一份只追加的记忆日志放在 `.arbor/` 中，并生成一份上下文，供助手在每次会话开始时读取。

编程助手换一次会话就会忘掉这个仓库。Arbor 把这些状态写进仓库，这样 Claude Code、Cursor、Codex、GitHub Copilot，以及任何会读取 `AGENTS.md` 或 `.agents/skills/` 的工具，都会从同一套规则和同一个任务开始。

npm 包名是 `@xb-topshow/arbor`，命令仍然是 `arbor`。未加作用域的名字 `arbor` 已被另一个项目占用。

Arbor 的灵感来自 [Trellis](https://github.com/mindfold-ai/Trellis)。本项目的设计、模板和实现都是独立编写的。

## 安装

需要 Node.js 20 或更高版本。

```bash
npm install -g @xb-topshow/arbor
arbor --help
```

从本仓库的源码目录：

```bash
npm install
npm run build
node dist/bin.js --help
```

发布到 npm 需要 `@xb-topshow` 作用域的权限（`npm publish --access public`）。

## 快速开始

```bash
cd your-repo
arbor init --developer 你的名字

# 编辑助手要遵守的规范：
#   .arbor/spec/project.md
#   .arbor/spec/guidelines.md
#   .arbor/spec/architecture.md

arbor task create "添加健康检查" --priority high --body "GET /health 返回 200"
arbor task start ARB-001
arbor context
```

用你的编程助手打开仓库。`arbor init` 写入的说明文件会要求它在改代码之前先运行 `arbor context`。结果达成之后：

```bash
arbor task note ARB-001 "新路由已返回 200。"
arbor memory add "健康检查不需要登录。"
arbor task done ARB-001
```

## 仓库里有什么

| 路径 | 作用 |
| --- | --- |
| `.arbor/spec/` | 稳定的规则，由你来改。 |
| `.arbor/tasks/ARB-###/` | 一个任务一份结果：`task.json`、`prd.md`、`notes.md`。 |
| `.arbor/memory/journal.md` | 应该比单个任务活得更久的决定。 |
| `.arbor/active.json` | 当前焦点任务。 |
| `.arbor/CONTEXT.md` | 最新的上下文。任务或记忆变化时会重新生成。 |
| `.arbor/AGENT.md` | 生成的助手说明。 |
| `.agents/skills/arbor/SKILL.md` | 给会读取 `.agents/skills/` 的助手用的共享技能。 |

`arbor init` 还会往你选中的平台说明文件里写入一小段 Arbor 指引：

| 平台 | 文件 |
| --- | --- |
| `claude` | `CLAUDE.md` |
| `cursor` | `.cursor/rules/arbor.mdc`（每次会话都会带上） |
| `codex` | `AGENTS.md` |
| `copilot` | `.github/copilot-instructions.md` |

这些共享文件会保留你原来的文字。Arbor 只更新 `<!-- arbor:begin -->` 和 `<!-- arbor:end -->` 之间的那一段。`.cursor/rules/arbor.mdc`、`.arbor/AGENT.md` 和技能文件会被重新生成。其他 Cursor 规则请写在别的文件里。

请把 `.arbor/` 和这些说明文件提交进仓库。它们就是项目共享的记忆。

## 命令

### `arbor init`

创建 `.arbor/`，并接上助手的说明文件。

```bash
arbor init [--developer <名字>] [--name <项目名>] [--platform <平台>]... [--force]
```

- `--developer` 默认取 `git config user.name`，取不到再用当前系统用户。
- `--platform` 可以是 `claude`、`cursor`、`codex`、`copilot`。可以重复这个参数，也可以用逗号隔开。第一次初始化时如果省略，会接上全部四个平台。之后再运行时，省略 `--platform` 会保留已经保存的平台；再次传入则会换成新的这一组。
- `--force` 会重写规范模板、`.arbor/README.md` 和 `.arbor/tasks/README.md`。任务目录和日志会保留。

在已经初始化过的项目的子目录里再运行 `arbor init` 会失败，避免误建一层嵌套的 `.arbor/`。

### `arbor task`

```bash
arbor task create <标题...> [--priority low|normal|high] [--assignee <名字>] [--body <结果>]
arbor task list [--status open|active|done]
arbor task show <id>
arbor task start <id>
arbor task note <id> <文字...>
arbor task done <id>
```

编号形如 `ARB-001`。`arb-1` 和 `ARB-001` 是同一个任务。`start` 把它设为焦点，并把上一个焦点改回 `open`。已经完成的任务保持完成；后续工作请新建任务。重复执行 `done` 是安全的。

### `arbor memory`

```bash
arbor memory add <文字...>
arbor memory list [--limit <n>]
```

日志是 markdown：每条一个时间戳标题加正文。`list` 从旧到新打印。

### `arbor context`

打印助手应该阅读的那一份上下文：工作规则、全部规范、未完成任务索引、焦点任务的 PRD 和笔记，以及最近的记忆。

```bash
arbor context [--task <id>] [--limit <n>] [--write]
```

`--task` 让这一次打印聚焦到指定任务。`--limit` 默认带上 10 条记忆（`0` 表示不带记忆）。`--write` 把 `.arbor/CONTEXT.md` 更新成这一次的内容。任务和记忆相关的命令自己也会刷新这份快照。

### `arbor status`

查看项目名、开发者、平台、任务数量、焦点任务，以及记忆条数。

每条命令都可以加 `--cwd <目录>`（或 `--cwd=<目录>`），这样不用先 `cd`。除 `init` 以外的命令会从该目录向上查找 `.arbor/arbor.json`。

## 一次会话怎么用

1. 在 `.arbor/spec/` 里写上这个仓库自己的规则。
2. 建一个任务，在 PRD 里写清做完之后应该是什么样。
3. 开始这个任务，让上下文有一个焦点。
4. 让助手实现这个结果，并在过程中追加笔记。
5. 用 `arbor memory add` 记下下一次会话仍然需要的决定。
6. 把任务标为完成。

## 路线图

- 为 Claude Code 和 Cursor 提供会话钩子，自动注入 `arbor context`
- 检查仍是空白的规范段落
- 按开发者分开的日志，让团队共享规范、各自保留笔记
- 更多编程助手平台
- 把已完成任务里仍然有用的笔记提升回规范

## 灵感来源

[Mindfold](https://github.com/mindfold-ai) 的 [Trellis](https://github.com/mindfold-ai/Trellis) 说明了一件事：助手脚手架应该放在仓库里，包括规范、任务流程，以及比单次对话活得更久的记忆。Arbor 是沿着这个方向独立完成的项目，使用同样的 AGPL-3.0 许可，模板和源代码都是 Arbor 自己的。

## 许可证

[GNU AGPL-3.0](LICENSE)。Copyright (C) 2026 xb-topshow。

## 参与贡献

见 [CONTRIBUTING.md](CONTRIBUTING.md)。
