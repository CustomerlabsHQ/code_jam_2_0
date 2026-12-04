# Your harness goes here

This folder is empty on purpose. Nothing in it is switched on.
It shows where each part of a harness lives. What goes into each part is yours to decide.

## The parts

| Part | Where it lives | Reach for it when | Ask yourself |
|---|---|---|---|
| Instructions file | `AGENTS.md` at the top of the repository. Add a `CLAUDE.md` with the one line `@AGENTS.md` so Claude Code reads it | It must be true in every session | What can the agent not find out by running a command? |
| Permissions | `settings.json`, under `permissions.deny` | It must never happen | Which files should the agent being judged never edit? |
| Hook | `settings.json`, under `hooks`. Put the scripts in `hooks/` | It must happen every time | What has to pass before the agent may say done? |
| Skill | `skills/<name>/SKILL.md` | A procedure that is needed sometimes | Which correction have you made twice? |
| Sub-agent | `agents/<name>.md` | A second opinion with fresh context | What should a reviewer be given, and what should it not be told? |

## Not in this folder

The pieces a check can hold to account live in the repository itself:

- `scripts/verify.mjs` is run by `npm run verify`. It ships as an empty stub. See "Checks" in the main README.
- A ticket spec sits next to its ticket in `tickets/`.

## Using another tool

The parts are the same. The places differ. Copy the idea, not the folder.

| Part | Claude Code | Codex | Antigravity |
|---|---|---|---|
| Instructions file | `CLAUDE.md` | `AGENTS.md` | `AGENTS.md`, `GEMINI.md` |
| Skills | `.claude/skills/` | `.agents/skills/` | `.agents/skills/` |
| Hooks | `.claude/settings.json` | `.codex/hooks.json` | `.agents/hooks.json` |
| Sub-agents | `.claude/agents/` | `.codex/agents/` | `.agents/agents/` |

These tools change often. Check your tool's own documentation before you rely on a row.
