# Process map — a live progress panel for Claude Code

See what the agent is doing, what it decided and what it needs from you, in a panel beside the chat instead of
buried in the transcript.

A long Claude Code task produces a lot of different things: a plan, stages, subagents, review rounds, decisions,
results and questions for you. The chat shows all of it as one stream that reads like a log. To learn where the
agent is, you scroll; a question it asked an hour ago is buried; details you need once crowd out the gist.
Process map gives that work a structure:

- **The plan as stages**: done, now, ahead, with clock times, substages, parallel work and review loops with
  their round count.
- **What needs you, at the top**: open questions, permission prompts and stages waiting for your answer. A request
  that belongs to a stage also shows on that stage, so nothing sinks in the chat.
- **Details folded**: a card shows the gist; open it for the reasons, notes and results when you need them.
- **Decisions with their reasons**: yours and the agent's, with the alternatives turned down.
- **Ask about any row**: «?» on a stage, a decision or a note asks the agent what it means; the short answer
  appears right under the row.
- **What changed while you were away**: the latest events after a break; skipped or out-of-order steps in orange.
- **Subagents on their stage**, with their running time and results.
- **It survives compaction and resume**, and a later session restores the map from `progress.json` beside the
  task's state file.

![The process map beside the chat: the agent's question waits in the chat and at the top of the map](docs/screenshot.png)

The agent fills the map itself through a `progress` tool. It works in the Claude Code desktop app (Code tab) and
in the terminal, in 11 languages.

![A 23-second recording: the map fills as the agent plans, builds three parts side by side, runs a review loop and asks one question](docs/demo.gif)

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install process-map --marketplace titorovic/process-map
```

From a shell:

```
claude plugin install process-map --marketplace titorovic/process-map
```

In the desktop app, where `/plugin` does not run: click **+** next to the prompt box, then **Plugins**,
**Add marketplace** with `titorovic/process-map`, then **Add plugin**.

Answer `y` to add the marketplace, then pick the scope (user scope makes it work in every session). The panel
opens by itself at the start of the next session, in the desktop app's Code tab and in a terminal at least 144
columns wide; `/map` opens it any time, in a narrower terminal too.

**Requirements:** Claude Code 2.1.355 or later (the version it is tested with). Mods do not run in a session started
with `--safe-mode` or `--bare`, or where your organization's policy turns them off.

## What you see

![A finished task: what happened while you were away, the goal, the result and every decision](docs/finished.png)

- **Needed from you**, at the top: an open form, a permission request, the agent's requests and stages that wait
  for you, across all tasks of the chat. A new request pulses until you have seen it.
- **While you were away**: after 10 minutes without a message from you, up to six latest events of the task, each
  opening its stage; changed stages carry a blue dot.
- **The task's head**: what the agent is doing now (working, background agents working, waiting for you, stopped,
  done), the next step, a bar of stages, deviations (only when there are some), the number of decisions and
  "N of M done". A click shows the goal, the result and every decision of the task, yours and the agent's.
- **Stages** in three groups — done, now, ahead — with substages inside; a stage marked `parallel` holds
  substages that run side by side. Done stages fold into one row once there are four or more.
- **Clock times**: a stage at work shows when it started, a done one its start and end, with the day when it is
  not today.
- **Subagents** under the stage they work for, with their running time and results; a failed one in orange.
- **Review loops**: a circle per round with the number of major remarks, a diamond for a spot check, a dashed
  circle for the round in progress, and how many rounds are left.
- **Orange marks** for what went off the plan: a stage skipped without a mark, an off-plan stage, a return to a
  done stage, a stage closed by the map because the next one started, rounds over the limit, and "no marks for N
  min" while the agent is busy but silent.
- **A stage's card** (click): its gist, what is needed from you, answers to your questions, decisions with the
  alternatives turned down, status and problems, agents.
- **«?»** on any row: ask what it means; the agent answers in one or two plain lines under the row, and more
  fully in the chat.
- **At the bottom**: the task's event feed, the other tasks of this chat and a legend.
- **As a widget** (desktop app, minimized pane): three lines — the task, what the agent does, what waits for you.

## How the agent fills it

The agent reports through the `progress` tool, whose description tells it how; nothing else is needed. To make
it a habit, add a line to your `CLAUDE.md`, for example: *"For work with stages, keep the process map current
with the `progress` tool."*

- `plan` — the whole plan: stages with substages (`parent`), review loops (`cycle`, `maxRounds`), `optional`,
  `parallel`; work done before the map with its `status`; `from` to rename a stage; `drop` to take one out with a
  reason.
- `stage`, `round`, `note` — a stage's status, a finished review round, a note on a card (a decision, an answer,
  a status, a request to you).
- `explain` — the answer to a «?» question.

A skill can declare its stages in a fenced `map-stages` block (`id: Name {cycle, max=3, optional, parallel}`,
indented for a substage); the map adds those the agent's plan leaves out.

The map lives in the session's state, so it survives compaction and resume. When the agent names the task's
state file (`STATUS.md`, a task's own `README.md`…), a copy is written to `progress.json` in that file's folder,
and a later session restores the map from there. One folder holds one task's map: give each task a folder of its
own.

## Try it

Three prompts that show the map at work, in any project:

- *"Add an export button to the settings page. Plan it in stages, build the parts in parallel with subagents and
  keep the process map current."* — stages, substages side by side, subagents under the stage they work for.
- *"Review the changes on this branch in up to three rounds and fix what each round finds."* — a review loop with
  its rounds and the remarks of each.
- *"Compare three ways to cache these API calls and ask me to pick one before you build it."* — the agent's
  findings as a decision with the alternatives turned down, and your choice waiting at the top of the map.

For a task already under way, `/map sync` asks the agent to draw its map.

## What it changes in a session

Process map makes no network calls. Everything else it does:

- **A tool in every session.** The `progress` tool's description (about 3,000 characters, plus its input schema)
  is part of every session in every project, and asks the agent to report each step: roughly a thousand tokens a
  session, and some tool calls while the agent works. Subagents do not see the tool.
- **Short notes for the agent.** After an Agent, Write, Edit or AskUserQuestion call, and when the conversation is
  compacted, the mod may add one line for the agent, which you do not see in the chat: where a subagent shows on
  the map, that a stage still waits for you, or what to keep about the map in the summary. A skill's
  `map-stages` block, if the skill has one, is replaced with the list of its stages.
- **Forms are watched, never changed.** An open AskUserQuestion form shows under "Needed from you". The mod never
  approves, refuses or changes a tool call.
- **Messages to the agent only when you ask.** `/map sync` and the «?» on a row send the agent a message, marked as
  coming from the plugin.
- **Files only beside the task's state file**, when the agent names one: `progress.json` in that folder, written
  through `progress.json.tmp`. It never changes, moves or writes over a file it did not write; a map of its own
  that cannot be read is kept as `progress.broken-<time>.json`. It writes these files itself, not through the
  Write tool, so your permission rules for Write do not ask about them.
- **What `progress.json` holds:** the stages, notes and decisions, and the first line of each of the agent's
  answers. If that folder is in a repository you share, add `progress.json` to its `.gitignore`.
- **The panel opens by itself** at the start of each session.
- **It reads** Claude Code's `language` setting (for `auto`) and the session's list of subagents.

## Commands

- `/map` — open the map in its default view.
- `/map sync` — ask the agent to draw the map, or to review the whole of it: the stages themselves, their
  statuses, decisions and requests. The empty map offers the same as a button.

## Language

The panel speaks English, Chinese, Czech, French, German, Japanese, Korean, Portuguese, Russian, Spanish and
Ukrainian. The `language` option picks one; `auto` (the default) follows Claude Code's own `language` setting, then
the system's language, and falls back to English. Change it with `/plugin configure process-map@process-map` in a
terminal session, or in `settings.json`:

```json
"pluginConfigs": { "process-map@process-map": { "options": { "language": "de" } } }
```

What the agent writes on the map — stage names, notes, answers — comes in the language you write to it.

A new language is one file in `hooks/locales/` translated from `en.ts` (its header has the rules) and one line
in `hooks/i18n.ts`. Corrections to the existing translations are welcome too.

## Uninstall

```
claude plugin uninstall process-map@process-map
claude plugin marketplace remove process-map
```

The `progress.json` files the map wrote stay where they are; delete them if you no longer need them.

## Feedback

Bugs, ideas and translation fixes: [GitHub issues](https://github.com/titorovic/process-map/issues).

## Questions it answers

- **How do I see what Claude Code is doing without reading the whole transcript?** Open the panel: the current
  stage, the next step and the stages done so far are on one screen.
- **How do I know when Claude is waiting for my input or approval?** "Needed from you" at the top lists open
  questions, permission prompts and stages waiting for you; a new one pulses until you have seen it.
- **How do I follow long tasks, subagents or several tasks at once?** Subagents show under the stage they work
  for; the other tasks of the chat are listed at the bottom.
- **How do I pick up a task after a break, a compaction or a new session?** "While you were away" shows what
  changed; the map is restored from `progress.json` beside the task's state file.
- **How do I make a skill's workflow visible: its stages, review loops, checklist?** A skill can declare its
  stages in a `map-stages` block; the map adds those the agent's plan leaves out.

## Known issues

- In the desktop app a click in the panel, or scrolling it, can make it jump: the app redraws a plugin's panel on
  every scroll step and resets its scroll position
  ([anthropics/claude-code#116129](https://github.com/anthropics/claude-code/issues/116129)). The panel puts
  itself back right away; a short flicker can remain.

## Development

```
claude plugin validate .
claude plugin test .
```

To run a working copy, start Claude Code with `claude --plugin-dir <folder>`: it loads the mod from that folder and
reloads it after each edit. It also writes `.claude-plugin/types/` there, which `tsconfig.json` extends; until
then an editor shows type errors.

## Author

Vjaceslav Titorovic — [LinkedIn](https://www.linkedin.com/in/titorovic/)

## License

[MIT](LICENSE)
