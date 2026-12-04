# The harness in this folder

This folder holds the general parts of a harness, taken from the morning's examples.
They work as they are. What is specific to your ticket is left for you.

## What is here

| File | Part | What it does |
|---|---|---|
| `settings.json` | Permissions and hook wiring | Refuses edits to `assess/`. Runs the two hooks below |
| `hooks/stop-verify.mjs` | Hook, when the agent tries to stop | Runs `npm run verify`. If it says `NOT DONE`, the agent is sent back to work, three times at most |
| `hooks/protect-harness.mjs` | Hook, before every file edit | Refuses an edit to a path listed under `protected` in `verify.config.json` |
| `agents/fresh-reviewer.md` | Sub-agent | Reviews a change against a ticket spec with fresh context. Give it the spec path, a base ref and the round |
| `skills/add-notification-type/SKILL.md` | Skill | One written-down procedure: how this project adds an email |

`verify.config.json` at the top of the repository holds the settings the two hooks read.

## What is left for you

Until you write these, the parts above have nothing to hold the agent to.

| Piece | Where it goes | Ask yourself |
|---|---|---|
| The check | `scripts/verify.mjs`, run by `npm run verify`. It ships as an empty stub | What would a client see if the promise were broken? |
| The ticket spec | Next to the ticket in `tickets/` | What must it do, what do you expect to see, what must never happen, and what is the proof? |
| The instructions file | `AGENTS.md` at the top of the repository. Add a `CLAUDE.md` with the one line `@AGENTS.md` so Claude Code reads it | What can the agent not find out by running a command? |
| Your own skill | `skills/<name>/SKILL.md` | Which correction have you made twice? |
| The protected list | `protected` in `verify.config.json` | Once your check is right, which files should the agent no longer be able to edit? |

## How the stop hook reads your check

- Exit code 0 means done. The agent may stop.
- A line that says exactly `NOT DONE`, with a non-zero exit code, sends the agent back to work.
- While `scripts/verify.mjs` is still the stub, the hook only tells you that nothing was checked.

## Using another tool

The parts are the same. The places differ. Copy the idea, not the folder.

| Part | Claude Code | Codex | Antigravity |
|---|---|---|---|
| Instructions file | `CLAUDE.md` | `AGENTS.md` | `AGENTS.md`, `GEMINI.md` |
| Skills | `.claude/skills/` | `.agents/skills/` | `.agents/skills/` |
| Hooks | `.claude/settings.json` | `.codex/hooks.json` | `.agents/hooks.json` |
| Sub-agents | `.claude/agents/` | `.codex/agents/` | `.agents/agents/` |

These tools change often. Check your tool's own documentation before you rely on a row.
