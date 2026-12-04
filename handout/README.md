# Code Jam 2.0: handout and cheat sheet

Two pages from Code Jam 2.0 (Saturday 5 December 2026), yours to keep.

- **Cheat sheet:** the ladder, the rules from both sessions, and the ticket format. Designed page: `cheat-sheet.html`.
- **Handout:** 48 links to read next, each with one thing worth knowing. Designed page: `handout.html`.

Everything on both pages is also written out below, so it reads here on GitHub. To see the designed pages, clone the repository and open the two `.html` files in a browser.

## Cheat sheet

The harness is everything except the model. Fix each mistake on the highest rung that can hold it.

### The ladder: four places a fix can live

| Rung | What it does | Examples |
|---|---|---|
| 1 · Code | Makes the mistake impossible | types, constraints, permissions |
| 2 · Check | Catches the mistake and fails | verify command, commit gate |
| 3 · Prose | Asks nicely | AGENTS.md, ticket spec |
| 4 · Human review | A person reviews the change | review the risk |

**The one question:** what is the highest rung that can hold this?

Available is not used is not followed. That is why prose comes third.

### When the agent is stuck

1. Two fixes failed? Stop. No third patch.
2. Reproduce the failure with one command.
3. Change one thing. Run it again.
4. Ask for an options brief: what it tried, the options, its recommendation.
5. You pick. Never loosen a check to get green.

### Session 1: trust the output

1. **Contract.** A schema checks shape, not truth. Necessary, not sufficient.
2. **Checks the agent did not write.** Evidence is captured, not written by the one being judged.
3. **Verify gate.** Prompt limits are advice; harness limits are law. A skipped check looks like a passed check. Never loosen a check to get green.
4. **Fresh reviewer.** Review the risk, not every line.
5. **Loop rule.** An agent that is stuck should ask, not patch.

### Session 2: stop babysitting

1. **AGENTS.md.** If the agent can find it by running something, it does not belong here.
2. **Decisions on disk.** One dated rule, with its receipt.
3. **Plan and state in files.** Progress lives outside the conversation.
4. **Skills.** Skills live in the repository, not in one person's setup. Treat borrowed skills as code.
5. **Limits.** Budgets, and a guard that blocks what must wait for a human.
6. **Hands-off run.** Unwatched work needs a higher bar: pass every run, and name the error you will not accept.

### Write the ticket as an agreement: Do / Expect / Never / Proof

The example is: let a reader reset their library PIN.

| Part | What goes in it | Example |
|---|---|---|
| **Do** | The change, in one or two plain sentences. | Let a reader reset their library card PIN from the sign-in page. |
| **Expect** | What is true afterwards, written as things a check can observe. | A reset link goes to the email on the card. The link works once and expires after 15 minutes. The old PIN stops working when the new one is set. |
| **Never** | What must not happen, even when everything else looks done. | Never reveal whether an email belongs to a reader. Never change a PIN without a valid link. Never touch loans or fines. |
| **Proof** | The command to run and the output that counts. Fresh data. Not written by the one being judged. | `npm run verify` prints: link used once, accepted. Used again, refused. Used after 16 minutes, refused. Unknown email, same reply as a known one. |

A typo does not need every layer. A risky change does. Match the evidence to the risk.

## Handout: what to read next

48 links, each opened and checked on 3 December 2026. All are free to read without signing in.

**The one idea:** when an agent gets something wrong, fix it on the highest rung that can hold it. 1 · Code: make the mistake impossible. 2 · Check: catch it every time. 3 · Prose: ask the agent, and hope it listens. 4 · Human review: notice it afterwards.

### Session 1 · Trust the output

#### Checks the agent did not write

- [Demystifying evals for AI agents (Anthropic)](https://www.anthropic.com/engineering/demystifying-evals-for-ai-agents)  
  Practical vocabulary and a starting plan for evaluating agents.  
  *Worth knowing:* Start with 20-50 simple tasks taken from real failures; a 75% per-trial rate over 3 trials gives about 42% for all three succeeding.

- [Best practices for Claude Code (section "Give Claude a check to run")](https://code.claude.com/docs/en/best-practices#give-claude-a-check-to-run)  
  Tells you to hand the agent a pass/fail check, and ask for evidence rather than "all tests pass".  
  *Worth knowing:* A Stop hook that runs the typechecker and exits 2 keeps the agent working until it passes; the harness overrides after eight blocked stops in a row.

- [Promptfoo: getting started](https://www.promptfoo.dev/docs/getting-started/)  
  A free, open-source eval runner you can try in minutes from the command line.  
  *Worth knowing:* Run `npx promptfoo@latest init --example getting-started`, then `npx promptfoo@latest eval`, then `npx promptfoo@latest view`.

#### Gates and hooks

- [Hooks reference (Claude Code)](https://code.claude.com/docs/en/hooks)  
  The official list of hook events, config locations and blocking behaviour.  
  *Worth knowing:* Exit code 2 from a hook on a blocking event stops the action and feeds stderr back as the reason; any other non-zero code lets it proceed.

- [Automate actions with hooks (Claude Code guide)](https://code.claude.com/docs/en/hooks-guide)  
  Walk-through with copyable examples such as protecting files and notifications.  
  *Worth knowing:* Hooks give deterministic control, so a rule that must always hold belongs in a hook rather than a prompt.

- [Hooks (Codex)](https://learn.chatgpt.com/docs/hooks)  
  The same idea for Codex: events, `hooks.json` locations, and how to deny a tool call.  
  *Worth knowing:* The docs say to treat tool hooks as a useful guardrail, not a complete enforcement boundary.

- [Husky: get started](https://typicode.github.io/husky/get-started.html)  
  The standard way to run checks on git commit or push, which also catches agent commits.  
  *Worth knowing:* Run `npx husky init`, then put your checks in the pre-commit file it creates.

- [About code owners (GitHub)](https://docs.github.com/en/repositories/managing-your-repositorys-settings-and-features/customizing-your-repository/about-code-owners)  
  Makes a human approval mandatory for sensitive paths, whoever or whatever wrote the change.  
  *Worth knowing:* Turn on "Require review from Code Owners" in branch protection; the last matching pattern in the file wins.

- [Oxlint usage guide](https://oxc.rs/docs/guide/usage/linter)  
  A fast linter you can run on every agent edit without slowing the loop.  
  *Worth knowing:* The page says Oxlint is 50 to 100 times faster than ESLint, citing the project's own benchmarks.

#### Review by a second agent

- [Code Review (Claude Code docs)](https://code.claude.com/docs/en/code-review)  
  Describes a find, verify, rank, post pipeline and what an automated review can and cannot do.  
  *Worth knowing:* A verification step checks candidate findings against the code before they are posted, and the review itself does not approve or block a pull request.

- [Customize Code Review (REVIEW.md)](https://code.claude.com/docs/en/code-review-customize)  
  Shows how to tune what the reviewer flags and how many nits it posts.  
  *Worth knowing:* Example rules: cap nits at five per review and skip anything CI already enforces.

- [Claude Code GitHub Actions](https://code.claude.com/docs/en/github-actions)  
  The route for teams without the hosted service: run a review in your own CI.  
  *Worth knowing:* The review workflow posts inline comments only when `--comment` is in the prompt; otherwise findings stay in the run log.

- [About GitHub Copilot code review](https://docs.github.com/en/copilot/concepts/agents/code-review)  
  A second vendor's view, including honest limitations.  
  *Worth knowing:* The page says Copilot can miss problems and advises human review alongside it; instructions live in `.github/copilot-instructions.md` or AGENTS.md.

- [cloudflare/security-audit-skill](https://github.com/cloudflare/security-audit-skill)  
  A worked example of a review skill with a fixed, schema-checked report.  
  *Worth knowing:* Findings are recorded as confirmed, needs_validation or rejected, so unproven claims are not reported as bugs.

### Session 2 · Stop babysitting

#### Instruction files: AGENTS.md and friends

- [AGENTS.md (open format)](https://agents.md/)  
  The home page of the shared instruction-file format, with a short how-to.  
  *Worth knowing:* List your test and lint commands explicitly; in a monorepo the closest AGENTS.md to the edited code wins.

- [Evaluating AGENTS.md (paper, arXiv 2602.11988)](https://arxiv.org/abs/2602.11988)  
  Independent evidence on whether context files actually help coding agents.  
  *Worth knowing:* Abstract: context files do not generally improve task success and raise inference cost by over 20% on average; they help most for non-standard practices.

- [Custom instructions with AGENTS.md (Codex)](https://learn.chatgpt.com/docs/agent-configuration/agents-md)  
  Official description of how Codex finds and layers instruction files.  
  *Worth knowing:* Default combined size limit is 32 KiB (32,768 bytes); files nearer your working directory override earlier ones.

- [How Claude remembers your project (CLAUDE.md and AGENTS.md)](https://code.claude.com/docs/en/memory)  
  Official Claude Code guide to writing instruction files, including reading an existing AGENTS.md.  
  *Worth knowing:* Target under 200 lines per CLAUDE.md; longer files cost context and reduce adherence.

- [Best practices for Claude Code (section "Keep CLAUDE.md short")](https://code.claude.com/docs/en/best-practices#keep-claudemd-short)  
  Says what belongs in the file (commands, misleading spots, decisions not in the repo) and what to leave out.  
  *Worth knowing:* Put the exact test, typecheck and lint commands, and how to run a single test file, in the file.

#### Decisions, state and handoffs

- [Effective harnesses for long-running agents (Anthropic)](https://www.anthropic.com/engineering/effective-harnesses-for-long-running-agents)  
  The best primary source on handing work between sessions with a progress file, feature list and git commits.  
  *Worth knowing:* The feature list is JSON and coding agents may only change the `passes` field; the authors chose JSON because models are less likely to overwrite it than Markdown.

- [Effective context engineering for AI agents (Anthropic)](https://www.anthropic.com/engineering/effective-context-engineering-for-ai-agents)  
  Covers compaction, notes outside the context window and subagent summaries.  
  *Worth knowing:* Agents can keep notes in a NOTES.md-style file and read them back after a context reset.

- [Documenting Architecture Decisions (Michael Nygard)](https://www.cognitect.com/blog/2011/11/15/documenting-architecture-decisions)  
  The original short post that defines the decision record.  
  *Worth knowing:* Keep records in the repo as `doc/arch/adr-NNN.md`; never reuse a number, and mark a reversed decision as superseded instead of deleting it.

- [Architectural Decision Records (adr.github.io)](https://adr.github.io/)  
  A neutral community hub with definitions and templates.  
  *Worth knowing:* A decision log is the set of ADRs kept for a project.

- [MADR: Markdown Architectural Decision Records](https://adr.github.io/madr/)  
  A ready template to copy into a repo.  
  *Worth knowing:* Template sections include Considered Options and Decision Outcome; licensed MIT or CC0.

#### Skills

- [Agent Skills overview](https://agentskills.io/home)  
  The open format page explains what a skill folder is and how agents load it.  
  *Worth knowing:* A skill is a folder with a SKILL.md; agents load only name and description at startup, and read the full instructions when a task matches.

- [Claude Code docs: Skills](https://code.claude.com/docs/en/skills)  
  Official reference for writing and debugging a skill you can use on Monday.  
  *Worth knowing:* Keep SKILL.md under 500 lines and move detail into supporting files.

- [How Some Malicious AI Skills Hide Instructions from Reviewers (VirusTotal)](https://blog.virustotal.com/2026/10/how-some-malicious-ai-skills-hide.html)  
  Shows concretely how third-party skills hide instructions where a reviewer will not look.  
  *Worth knowing:* 62% of the 6,637 malicious skills contained no malicious code, only plain-language instructions; whitespace padding placed the payload after 78 to 825 blank lines.

- [vercel-labs/skills (skills installer)](https://github.com/vercel-labs/skills)  
  The README shows how skills are installed across many agents and how installs are pinned.  
  *Worth knowing:* `skills-lock.json` records a hash per skill and git sources are pinned to a commit, so a restore does not silently pull newer text.

#### Sub-agents

- [Don't Build Multi-Agents (Cognition)](https://cognition.com/blog/dont-build-multi-agents)  
  The clearest argument against splitting work across agents that cannot see each other's decisions.  
  *Worth knowing:* Two principles: share context and full agent traces, and remember that actions carry implicit decisions that can conflict.

- [How we built our multi-agent research system (Anthropic)](https://www.anthropic.com/engineering/multi-agent-research-system)  
  The counterweight: when parallel agents pay off and what they cost.  
  *Worth knowing:* Multi-agent systems use about 15x the tokens of chats; the page says they fit poorly where agents must share context, as many coding tasks do.

- [Building agents: when to fold subagents into your main agent loop (Anthropic)](https://claude.com/resources/articles/building-agents-when-to-fold-subagents-into-your-main-agent-loop)  
  Recent guidance on using fewer subagents and moving to skills plus tools.  
  *Worth knowing:* Tool choice tends to degrade once you exceed "30-50 tool definitions"; "Even a set of 10 golden examples is enough to start" on evals.

- [Claude Code docs: Subagents](https://code.claude.com/docs/en/sub-agents)  
  How to define a subagent as a Markdown file with its own context and tool list.  
  *Worth knowing:* Each subagent runs in its own context window and returns only a summary to the main conversation; project agents live in `.claude/agents/`.

- [Codex docs: Subagents](https://learn.chatgpt.com/docs/agent-configuration/subagents)  
  The Codex equivalent, to show the idea is not tied to one tool.  
  *Worth knowing:* Custom agents are TOML files in `.codex/agents/` (project) or `~/.codex/agents/` (personal).

- [A2A (Agent2Agent) protocol repository](https://github.com/a2aproject/A2A)  
  The open protocol for agents built by different teams to talk to each other.  
  *Worth knowing:* Agents advertise capabilities through Agent Cards, over JSON-RPC 2.0 on HTTP(S).

#### Long and unattended runs

- [Measuring AI Ability to Complete Long Tasks (METR, arXiv)](https://arxiv.org/abs/2503.14499)  
  The paper that defines how "how long can an agent work" is measured.  
  *Worth knowing:* The 50% time horizon is the time humans typically take on tasks the model completes with 50% success; the abstract says it has doubled approximately every seven months since 2019.

- [Claude Code docs: scheduled tasks (formerly routines)](https://code.claude.com/docs/en/routines)  
  How to run an agent unattended on a schedule, an API call or a GitHub event.  
  *Worth knowing:* Scheduled runs are limited to 100 per hour per account.

- [Claude Code docs: Claude Code in the cloud](https://code.claude.com/docs/en/claude-code-on-the-web)  
  Explains cloud sessions that keep going when your laptop is closed.  
  *Worth knowing:* The session keeps running after you close your laptop, and you can steer it from another device.

- [Solving a Million-Step LLM Task with Zero Errors (arXiv)](https://arxiv.org/abs/2511.09030)  
  A research result on keeping very long chains reliable by splitting work into tiny steps with voting.  
  *Worth knowing:* The abstract claims MAKER solved a task of over one million LLM steps with zero errors.

### Background

#### How language models behave

- [Why language models hallucinate (OpenAI)](https://openai.com/index/why-language-models-hallucinate/)  
  Explains that models guess confidently because typical grading rewards a guess over saying "I don't know".  
  *Worth knowing:* In the SimpleQA comparison, the model that abstained 52% of the time had a 26% error rate, versus 75% for the one that abstained 1% (accuracy 22% vs 24%).

- [Defeating Nondeterminism in LLM Inference (Thinking Machines)](https://thinkingmachines.ai/blog/defeating-nondeterminism-in-llm-inference/)  
  Shows why the same prompt can give different answers even at temperature 0, and what fixes it.  
  *Worth knowing:* 1,000 completions of one prompt at temperature 0 gave 80 unique outputs; with batch-invariant kernels all 1,000 were identical.

- [Premise Order Matters in Reasoning with LLMs (paper)](https://arxiv.org/abs/2402.08939)  
  A paper showing that reordering the same facts in a prompt changes the answer.  
  *Worth knowing:* The abstract says permuting premise order can cause a performance drop of over 30% in deductive reasoning.

- [What Is ChatGPT Doing ... and Why Does It Work? (Wolfram)](https://writings.stephenwolfram.com/2023/02/what-is-chatgpt-doing-and-why-does-it-work/)  
  Long, readable author essay on next-token prediction and the temperature setting.  
  *Worth knowing:* Output is built one token at a time from ranked probabilities; temperature controls how often lower-ranked tokens are picked.

#### Tools and protocols

- [What is the Model Context Protocol?](https://modelcontextprotocol.io/docs/getting-started/intro)  
  The official one-page definition and entry point to build a server.  
  *Worth knowing:* The page compares MCP to a USB-C port for AI applications.

- [Code execution with MCP (Anthropic)](https://www.anthropic.com/engineering/code-execution-with-mcp)  
  Shows why many tool definitions burn context and what to do instead.  
  *Worth knowing:* The example drops from 150,000 to 2,000 tokens, which the page calls a 98.7% reduction.

- [Writing effective tools for agents (Anthropic)](https://www.anthropic.com/engineering/writing-tools-for-agents)  
  Practical rules for designing the tools an agent actually picks well.  
  *Worth knowing:* Build a few tools for high-impact workflows rather than wrapping every API endpoint.

- [MCP Security Best Practices](https://modelcontextprotocol.io/docs/2026-07-28/tutorials/security/security_best_practices)  
  The official list of attacks on MCP servers and clients with fixes.  
  *Worth knowing:* Servers must not accept tokens that were not explicitly issued for them (token passthrough is forbidden).

- [Playwright MCP](https://playwright.dev/docs/getting-started-mcp)  
  A tool most developers can install in a minute to give an agent a browser.  
  *Worth knowing:* It works from the accessibility tree, not pixels; config is one `npx @playwright/mcp@latest` entry.

- [Designing MCP Gateway (Uber)](https://www.uber.com/gb/en/blog/designing-mcp-gateway/)  
  A real company's answer to managing MCP servers at scale.  
  *Worth knowing:* The gateway is described as hosting "over 800 MCP servers and over 5000 tools".

### A note on these links

- Product documentation changes often. If a link has moved, search for its title.
- Figures are quoted as each page stated them on the day it was checked. Read the source before you repeat a number.
- Some documentation describes features that need a paid plan. The pages themselves are free to read.
