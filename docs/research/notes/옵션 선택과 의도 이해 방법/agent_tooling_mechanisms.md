# Agent tooling mechanisms for (1) presenting options and letting the human choose, and (2) helping the human understand intent — Claude Code and comparable agents, as of 2026-12-03

Research date: 2026-12-03. Newest Claude Code release in the changelog on that date: v2.1.335 (December 3, 2026).

How to read the source marks used in every bullet:

- **[F]** = full text of the file/page was read.
- **[S]** = the page was downloaded in full, but only the relevant sections were read (targeted reading). Quotes are verbatim from those sections.
- **[snip]** = snippet-level only (README grep, a few lines). Not verified beyond the quoted words.
- **[obs]** = observed directly in this research session's own tool list (a Claude Code cloud session on 2026-12-03). Not public documentation.
- **[unofficial]** = unofficial source (leaked system prompt in a third-party repository). Authenticity not verified.

Claude Code docs were read as Markdown from `https://code.claude.com/docs/en/<page>.md` on 2026-12-03. Changelog entries carry their own version and date. Repository sources carry the commit hash and commit date.

Network limits that shaped this research: the session's network policy blocked `cursor.com`, `antigravity.google`, `developers.openai.com`, `kiro.dev`, `docs.devin.ai` and `skills.sh`, and the shared WebSearch budget (200 calls) was used up before this research finished. Products whose only documentation lives on those hosts are listed as gaps, not described. To close those gaps, the hosts must be allowed in the session's network settings.

Job 1 = present a small set of real options and let the human choose. Job 2 = help the human understand the intent of a plan or artifact quickly and correctly.

## 1. Job 1 — What is Claude Code's built-in "ask the human to choose" primitive (AskUserQuestion), and what are its exact parameters and limits?

### Takeaway
`AskUserQuestion` is the one built-in, structured choice dialog: 1–4 questions per call, 2–4 options per question, a 12-character header, an automatic free-text "Other" row, optional multi-select, and (in the CLI and VS Code) optional per-option previews. It works only in the main conversation, not in subagents, and since v2.1.154 Claude holds it back unless a skill asks for it explicitly.

### Cited Findings
- **What it is.** "Asks multiple-choice questions to gather requirements or clarify ambiguity. Questions stay open until you answer them by default." and "Answer by picking an option, or type your own text through the `Other` row or the notes field." [S] — [Tools reference, "AskUserQuestion tool behavior"](https://code.claude.com/docs/en/tools-reference)
- **Input schema.** "Asks the user one to four multiple-choice questions." Fields: `questions` (each with `question`, a short `header`, an `options` array, and optional `multiSelect`), and `answers`: "Maps question text to the selected option label. Multi-select answers join labels with commas. Claude doesn't set this field; supply it via `updatedInput`". [S] — [Hooks reference, PreToolUse → AskUserQuestion](https://code.claude.com/docs/en/hooks)
- **Exact limits.** `header`: "Short label for the question (max 12 characters)". `options`: "Array of 2-4 choices, each with `label` and `description`. TypeScript: optionally `preview`". "each `AskUserQuestion` call supports 1-4 questions with 2-4 options each". [S] — [Agent SDK, "Handle approvals and user input"](https://code.claude.com/docs/en/agent-sdk/user-input)
- **Not available in subagents.** "`AskUserQuestion` is not currently available in subagents spawned via the Agent tool". [S] — [Agent SDK user input](https://code.claude.com/docs/en/agent-sdk/user-input). The subagent page lists AskUserQuestion, EnterPlanMode, ExitPlanMode (unless the subagent's `permissionMode` is plan) and Workflow among the tools removed from every subagent. [S] — [Subagents](https://code.claude.com/docs/en/sub-agents)
- **Recommended option.** v2.0.62 (December 9, 2025): "Added \"(Recommended)\" indicator for multiple-choice questions, with the recommended option moved to the top of the list". [S] — [Changelog](https://code.claude.com/docs/en/changelog)
- **Previews (SDK).** `toolConfig.askUserQuestion.previewFormat`: unset → no previews; `"markdown"` → "ASCII art and fenced code blocks"; `"html"` → "A styled `<div>` fragment (the SDK rejects `<script>`, `<style>`, and `<!DOCTYPE>` before your callback runs)". "Claude includes `preview` on options where a visual comparison helps (layout choices, color schemes) and omits it where one wouldn't (yes/no confirmations, text-only choices)". [S] — [Agent SDK user input](https://code.claude.com/docs/en/agent-sdk/user-input)
- **Previews (CLI).** The terminal dialog has a preview pane with Markdown rendering and a notes input: v2.1.70 (March 6, 2026) fixed "AskUserQuestion preview dialog that re-ran markdown rendering on every keystroke in the notes input"; v2.1.274 (September 17, 2026) and v2.1.334 (December 1, 2026) carry further fixes for questions with previews. [S] — [Changelog](https://code.claude.com/docs/en/changelog)
- **Previews (VS Code).** v2.1.286 (September 30, 2026): "[VSCode] Added option previews to question cards in the chat panel: the highlighted choice's mockup or snippet shows beside or under the options"; the same release added a Questions row that records answers. [S] — [Changelog](https://code.claude.com/docs/en/changelog)
- **"Chat about this".** The dialog has a "Chat about this" action: v2.1.136 (May 8, 2026) "Fixed \"Chat about this\" on an `AskUserQuestion` dialog erasing the question text". [S] — [Changelog](https://code.claude.com/docs/en/changelog)
- **Free-text answer path.** The SDK response has `answers` keyed by question text and an optional free-form `response`; with free text Claude receives "The user responded: …". v2.1.9 (January 16, 2026) added Ctrl+G to write the "Other" answer in an external editor. [S] — [Agent SDK user input](https://code.claude.com/docs/en/agent-sdk/user-input); [Changelog](https://code.claude.com/docs/en/changelog)
- **Timeout behaviour.** Setting `askUserQuestionTimeout` accepts `60s`, `5m`, `10m`; on timeout the dialog "submits any options you'd already selected and tells Claude you may be away from your keyboard". Background sessions, screen-reader mode and Remote Control wait without a timeout. v2.1.200 (July 3, 2026) made dialogs no longer auto-continue by default. [S] — [Tools reference](https://code.claude.com/docs/en/tools-reference); [Changelog](https://code.claude.com/docs/en/changelog)
- **Claude now asks less on its own.** v2.1.154 (May 28, 2026): "Claude now reserves the multiple-choice question prompt for decisions it genuinely cannot make itself, instead of asking when it already has enough context to proceed". v2.1.147 (May 21, 2026): "Fixed auto mode suppressing `AskUserQuestion` when the user or a skill explicitly relies on it". [S] — [Changelog](https://code.claude.com/docs/en/changelog)
- **Permission interplay.** v2.1.69 (March 5, 2026): "Fixed interactive tools (e.g., `AskUserQuestion`) being silently auto-allowed when listed in a skill's allowed-tools, bypassing the permission prompt and running with empty answers". `dontAsk` permission mode denies AskUserQuestion. v2.1.83 (March 25, 2026): "Disabled `AskUserQuestion` and plan-mode tools when `--channels` is active". [S] — [Changelog](https://code.claude.com/docs/en/changelog); [Permission modes](https://code.claude.com/docs/en/permission-modes)
- **Hooks can answer or defer it.** "`AskUserQuestion` and `ExitPlanMode` require user interaction". A PreToolUse hook can answer by returning `permissionDecision: "allow"` plus `updatedInput` containing `questions` and `answers` ("Returning \"allow\" alone is not sufficient"); added in v2.1.85 (March 26, 2026). `"defer"` works only in `claude -p` with a single tool call, and ends the run with `stop_reason: "tool_deferred"` and a `deferred_tool_use` object. [S] — [Hooks reference](https://code.claude.com/docs/en/hooks); [Changelog](https://code.claude.com/docs/en/changelog)
- **A skill can switch it off.** Skill frontmatter `disallowed-tools` is documented with the example "such as the `AskUserQuestion` tool for a background loop". [S] — [Skills](https://code.claude.com/docs/en/skills)
- **Mods can decorate it.** v2.1.301 (October 15, 2026): a mod can draw Markdown above the question dialog (up to 48 rows; 12 plain rows in the terminal). v2.1.333 (November 30, 2026) added `tool_use_id` to the AskUserQuestion render props. [S] — [Changelog](https://code.claude.com/docs/en/changelog)
- **Origin.** v2.0.21 (October 18, 2025): "Added an interactive question tool". [S] — [Changelog](https://code.claude.com/docs/en/changelog)
- **Typical use in plan mode.** "Clarifying questions are especially common in plan mode". [S] — [Agent SDK user input](https://code.claude.com/docs/en/agent-sdk/user-input)
- **Real example of a skill built on it.** Charrette's walkthrough reference presents each 150–200-word unit and then asks through AskUserQuestion with four options, *understood / need more / disagree / stop here*, and gives a plain-text fallback line `1 understood · 2 need more · 3 disagree · 4 stop` for surfaces without the tool. [F] — [Ovich/charrette `skills/alignment/interview/references/walkthrough.md` @1ff5302, 2026-12-02](https://github.com/Ovich/charrette/blob/1ff5302/skills/alignment/interview/references/walkthrough.md)

### Inferences
- (Inference) The seokit rule "question + customer-visible outcome per option + recommendation + reversal cost + default, max 3 options" maps onto the tool's fields without loss: `question` = the question; `label` = option name (recommended one first, with "(Recommended)"); `description` = customer-visible outcome plus reversal cost; "max 3" sits inside the 2–4 limit and leaves the automatic "Other" row for the user's own sentence. The 12-character `header` is too short for anything but a topic tag.
- (Inference) The tool has no "default if unanswered" field. The documented timeout only submits options that were already selected. A skill that wants a default must state it in the question text and record it itself (compare the Codex rule in section 11: "If unanswered, proceed with the recommended option and record it as an assumption").
- (Inference) Because subagents cannot call the tool, any seokit skill that runs with `context: fork` cannot ask the human. The fork must return candidate options, and the main conversation must ask.
- (Inference) Because of the v2.1.154 change, a skill should name the tool and the moment ("ask with AskUserQuestion before writing the decision record"). Otherwise Claude may decide on its own.
- (Inference) The answer returns as option labels keyed by question text. To store the user's verbatim sentence in an ADR, the skill needs the "Other"/notes path or a follow-up free-text turn; a clicked label is Claude's wording, not the user's.

### Gaps
- The CLI-side schema of the `preview` field (size limits, whether a skill can force a preview) is not in the public docs. Only the SDK `previewFormat` setting and changelog lines describe it.
- How previews render on Desktop, web (claude.ai/code) and mobile is not documented. Only the terminal and VS Code are confirmed by changelog lines.
- No documentation found for a maximum length of `label` or `description` in Claude Code (Codex documents "1-5 words" and "One short sentence"; see section 11).
- No public data found on how often users pick the "(Recommended)" option, or on the effect of option order on choice.

## 2. Job 1 — What do plan mode and plan approval offer for presenting and approving a direction?

### Takeaway
Plan mode produces one Markdown plan and a fixed three-way approval dialog; it is a yes/no gate on one plan, not a chooser between options. Its useful hooks for a plugin are the plan file (`plansDirectory`), editing the plan in an editor (Ctrl+G), inline comments on the plan in VS Code, and the `ExitPlanMode` hook payload that carries the whole plan.

### Cited Findings
- **Entering.** Shift+Tab cycle, `/plan [description]`, `claude --permission-mode plan`, or `defaultMode: plan`. [S] — [Permission modes, "Analyze before you edit with plan mode"](https://code.claude.com/docs/en/permission-modes)
- **Approval options.** "Yes, and use auto mode" / "Yes, manually approve edits" / "No, keep planning". "Press `Ctrl+G` to open the proposed plan in your default text editor and edit it directly before Claude proceeds". Setting `showClearContextOnPlanAccept` adds a clear-context choice. Accepting a plan gives the session a generated title. [S] — [Permission modes](https://code.claude.com/docs/en/permission-modes)
- **Plan file location.** Plans are saved under `~/.claude/plans/` or the directory in the `plansDirectory` setting (setting added in v2.1.9, January 16, 2026). [S] — [Permission modes](https://code.claude.com/docs/en/permission-modes); [Changelog](https://code.claude.com/docs/en/changelog)
- **Hook payload.** For `ExitPlanMode`, `tool_input.plan` holds the plan Markdown (injected from the plan file) and `planFilePath` holds its path; `allowedPrompts` is deprecated and ignored since v2.1.205; PostToolUse gives `tool_response.plan`. [S] — [Hooks reference](https://code.claude.com/docs/en/hooks)
- **VS Code plan review.** "VS Code automatically opens the plan as a full Markdown document where you can add inline comments to give feedback before Claude begins"; `/plan open` reopens it. Added in v2.1.70 (March 6, 2026). [S] — [VS Code](https://code.claude.com/docs/en/vs-code); [Changelog](https://code.claude.com/docs/en/changelog)
- **Rejecting with feedback.** v2.0.57 (December 3, 2025) added a feedback input when rejecting a plan. [S] — [Changelog](https://code.claude.com/docs/en/changelog)
- **Desktop.** The desktop app has a plan pane among "chat, diff, browser, terminal, file, plan, tasks, and subagent". [S] — [Desktop](https://code.claude.com/docs/en/desktop)
- **Ultraplan is gone.** "`/ultraplan <prompt>` | Removed. Use plan mode instead. Previously sent a planning task to a cloud session for review in your browser"; v2.1.222 (August 4, 2026) "Removed ultraplan feature". [S] — [Commands](https://code.claude.com/docs/en/commands); [Changelog](https://code.claude.com/docs/en/changelog)
- **Plan mode is unavailable in some runs.** Plan-mode tools are disabled with `--channels` (v2.1.83) and removed from subagents unless the subagent's `permissionMode` is plan. [S] — [Changelog](https://code.claude.com/docs/en/changelog); [Subagents](https://code.claude.com/docs/en/sub-agents)
- **Third-party example: replace the approval dialog.** Plannotator's Claude Code plugin registers a `PermissionRequest` hook with matcher `ExitPlanMode` (command `plannotator`, timeout 345600 seconds) and a `PreToolUse` hook on `EnterPlanMode` (`plannotator improve-context`), plus a mod module `./mod/register.ts`; the plan opens in a browser UI for annotation. It needs the `plannotator` binary. [F for hooks.json; S for the rest] — [backnotprop/plannotator `apps/hook/hooks/hooks.json` @0f97598, 2026-12-03](https://github.com/backnotprop/plannotator/blob/0f97598/apps/hook/hooks/hooks.json)

### Inferences
- (Inference) Plan mode alone does not do Job 1: it shows one plan and asks approve/keep planning. Options appear only if Claude calls AskUserQuestion during planning, or if the plan text itself lists alternatives.
- (Inference) For Job 2, the plan file is the lever: a plugin can set `plansDirectory` to a project folder and can read the full plan in an `ExitPlanMode` hook, so a dependency-free Node script could check the plan's shape (for example "has an Intent section", "names rule IDs") before the human sees the approval dialog.
- (Inference) seokit's own documents (FRAME.md, module specs) already play the role of the plan. Built-in plan mode is then most useful as a read-only safety mode while those documents are drafted, not as the approval surface.

### Gaps
- No Claude Code documentation found on recommended plan length or section structure. (Codex publishes a plan template; see section 11.)
- No documented way for a skill to change the built-in plan format other than instructions and hooks.
- Whether the web (claude.ai/code) and mobile surfaces offer inline plan comments like VS Code: not found.

## 3. Job 1 — How can real, runnable variants be built and compared (subagents, forks, worktrees, workflows, checkpoints, preview servers)?

### Takeaway
Claude Code has all the building blocks for parallel variants (worktree-isolated subagents, forks from the same starting point, scripted workflows, `/rewind`), but no built-in "best of N" gallery or variant picker was found. The cheapest proven pattern in the community is not parallel branches at all but several variants on one route behind a `?variant=` switch.

### Cited Findings
- **Worktrees.** `claude --worktree <name>` (or `-w`) creates `.claude/worktrees/<name>/` on branch `worktree-<name>`; tools `EnterWorktree`/`ExitWorktree`; a subagent can set `isolation: worktree` (it branches from the default branch unless `worktree.baseRef` is `"head"`); `.worktreeinclude` (gitignore syntax) copies gitignored files such as `.env`; a worktree is a fresh checkout, so dependencies must be installed again; `${CLAUDE_PROJECT_DIR}` keeps pointing at the main checkout. [S] — [Worktrees](https://code.claude.com/docs/en/worktrees)
- **Forks.** `/subtask <task>` starts a fork that inherits the whole conversation and shares the prompt cache ("a fork costs less than a fresh subagent"); forks can use `isolation: "worktree"`; the page names the use "try several approaches in parallel from the same starting point". `/fork` copies the session into a background session; `/branch` switches into a copy. [S] — [Subagents](https://code.claude.com/docs/en/sub-agents)
- **Concurrency limits.** "at least 20 subagents can run at once" (`CLAUDE_CODE_MAX_CONCURRENT_SUBAGENTS`, v2.1.217+); nesting up to three layers (`CLAUDE_CODE_MAX_SUBAGENT_SPAWN_DEPTH`). [S] — [Subagents](https://code.claude.com/docs/en/sub-agents)
- **Five parallel approaches.** Subagents, agent view (research preview, `claude agents`), agent teams (experimental, `CLAUDE_CODE_EXPERIMENTAL_AGENT_TEAMS=1`), projects, dynamic workflows. "Running several sessions or subagents at once multiplies token usage." [S] — [Agents overview](https://code.claude.com/docs/en/agents)
- **Dynamic workflows.** A JavaScript script using `agent()`, `pipeline()`, `parallel()` and `schema`; one named use is "draft a plan from several angles and weigh them against each other". Limits: "No mid-run user input"; 16 concurrent agents by default (`CLAUDE_CODE_WORKFLOW_MAX_CONCURRENT_AGENTS`, 1–256); 4,096 items per call; 1,000 `agent()` calls per run; a `Large workflow` warning above 25 agents or 1.5M tokens. Plugins ship a `workflows/` directory, invoked as `/plugin:name`. The Workflow tool is not available to subagents; on Pro it must be enabled in `/config`. [S] — [Workflows](https://code.claude.com/docs/en/workflows)
- **`/batch`.** A bundled skill that fans a change out to 5–30 worktree subagents. [S] — [Worktrees](https://code.claude.com/docs/en/worktrees); [Commands](https://code.claude.com/docs/en/commands)
- **Checkpoints.** `/rewind` (aliases `/undo`, `/checkpoint`) or Esc-Esc; choices: Restore code and conversation / Restore conversation / Restore code / Summarize from here / Summarize up to here; the 100 most recent checkpoints are kept; named use: "Exploring alternatives: try different implementation approaches without losing your starting point". Not restored: files changed only by Bash commands, most subagent edits (including background forked skills), symlinked or hard-linked files; "Not a replacement for version control". [S] — [Checkpointing](https://code.claude.com/docs/en/checkpointing)
- **Preview servers (Desktop).** `.claude/launch.json` with `configurations[]` (fields `name`, `runtimeExecutable`, `runtimeArgs`, `port` default 3000, `cwd`, `env`, `autoPort`, `program`, `args`, `url`) and `autoVerify` (on by default). "You can define multiple configurations to run different servers from the same project". Two sessions can be shown in split view (Option/Alt-click). [S] — [Desktop, "Configure preview servers"](https://code.claude.com/docs/en/desktop)
- **Official plugin example: parallel architects, then choose.** `feature-dev` Phase 4: "Launch 2-3 code-architect agents in parallel with different focuses: minimal changes..., clean architecture..., or pragmatic balance"; then "Present to user: brief summary of each approach, trade-offs comparison, your recommendation with reasoning" and "Ask user which approach they prefer". Phase 3: "Present all questions to the user in a clear, organized list". [F] — [anthropics/claude-plugins-official `plugins/feature-dev/commands/feature-dev.md` @e599fbc, 2026-12-02](https://github.com/anthropics/claude-plugins-official/blob/e599fbc/plugins/feature-dev/commands/feature-dev.md)
- **Community example: variants on one route.** mattpocock's `prototype` skill (UI.md): "several radically different UI variations on a single route, switchable" through a "`?variant=` URL search param and a floating bottom bar"; default 3 variants, cap 5; "Variants must be structurally different"; expected feedback is a mix such as "I want the header from B with the sidebar from C"; the switcher is hidden in production. LOGIC.md: a single self-contained HTML file that drives a pure reducer/state machine with domain-language labels, meant for non-developers. [F] — [mattpocock/skills `skills/engineering/prototype/UI.md` @fe3b143, 2026-11-30](https://github.com/mattpocock/skills/blob/fe3b143/skills/engineering/prototype/UI.md); [LOGIC.md](https://github.com/mattpocock/skills/blob/fe3b143/skills/engineering/prototype/LOGIC.md)
- **Community example: prototype before code.** Charrette `design-prototype`: a hard gate that a prototype exists before code; "One direction by default; two or three, small and side by side, when asked or when the screen has no sibling". [F] — [Ovich/charrette `skills/ui/design-prototype/SKILL.md` @1ff5302](https://github.com/Ovich/charrette/blob/1ff5302/skills/ui/design-prototype/SKILL.md)
- **Community example: spike.** superpowers brainstorming names "Spike to feel things out" as a step when a choice cannot be judged on paper. [F] — [obra/superpowers `skills/brainstorming/SKILL.md` v7.0.2 @22f0b46, 2026-11-03](https://github.com/obra/superpowers/blob/22f0b46/skills/brainstorming/SKILL.md)
- **The official frontend-design skill does not generate variants.** Its SKILL.md (71 lines) contains no instruction to produce alternatives. [F] — [anthropics/claude-plugins-official `plugins/frontend-design/skills/frontend-design/SKILL.md` @e599fbc](https://github.com/anthropics/claude-plugins-official/blob/e599fbc/plugins/frontend-design/skills/frontend-design/SKILL.md)

### Inferences
- (Inference) For a solo practitioner building a 1–5 day demo, worktree-per-variant has real costs that the docs state directly: each worktree needs its own dependency install, each needs its own dev server/port, and parallel agents multiply token use. The `?variant=` pattern avoids all three and keeps the comparison on one URL, at the price of throwaway switcher code.
- (Inference) Checkpoints are a weak base for "try A, rewind, try B, compare": the human can never see A and B at the same time, and Bash-made or subagent-made changes are not restored.
- (Inference) A workflow script cannot ask the human mid-run ("No mid-run user input"), so a workflow fits "generate N candidates" but the choice must happen after it returns, in the main conversation.

### Gaps
- No built-in "best of N" / variant gallery / side-by-side variant picker was found in Claude Code docs or changelog. Stated as not found, not as non-existent.
- Codex cloud "best-of-N" and Cursor parallel agents/"best of N": could not verify (docs hosts blocked; nothing in the open-source Codex repository). See section 11.
- No measurements found of how many variants users actually compare, or of the token cost of N parallel variants in Claude Code.

## 4. Job 1 + Job 2 — Which visual surfaces can a skill use to show options or to explain an artifact?

### Takeaway
There are four families of visual surface: (a) Claude Code artifacts (hosted pages with comments, a "Copy as prompt" return path, and ready-made Design/Whiteboard/Slides/Docs/Data types), (b) the Desktop browser/diff panes, (c) mods (custom UI inside the CLI/Desktop/VS Code), and (d) plain local HTML files or a tiny local server that a skill writes itself. Only (d) works everywhere without accounts or plan limits; it returns the human's choice by copy-paste or by a click log the agent reads.

### Cited Findings
**(a) Artifacts**
- An artifact is a "live, interactive web page that Claude Code publishes from your session to a private URL on claude.ai". Listed uses include "Lay out several design or implementation options side by side". The "Compare alternatives" example prompt asks for "four distinctly different layouts for the settings panel... grid with a one-line tradeoff under each". [S] — [Artifacts](https://code.claude.com/docs/en/artifacts)
- **Return path.** "Bring the result back to your session" through a "Copy as prompt" button in the page. Comments: a Commenter role; "Send to Claude" checkbox or `@claude` (v2.1.221+); the session watches the artifact for comments automatically (v2.1.228+); 60 comments/hour cap from other editors. [S] — [Artifacts](https://code.claude.com/docs/en/artifacts)
- **Types.** Claude Design (`/design <brief>`, v2.1.265+; artboards on one canvas; PNG/PDF export), Claude Docs, Sheets, Whiteboards (`/whiteboard`, v2.1.323+), Data, `/slides`; `/design-sync` turns a React design system into a Design System artifact; the standalone claude.ai/design "closes by December 14, 2026". [S] — [Artifacts](https://code.claude.com/docs/en/artifacts)
- **Constraints.** Single HTML page; strict CSP (scripts only from cdnjs, unpkg, Tailwind/jQuery CDNs, jsDelivr `/npm/`; no external images); source `.html/.htm/.md`; rendered size ≤16 MiB; no backend. **Availability:** Pro/Max/Ultra/Team/Enterprise with claude.ai login on the Anthropic API only; CLI or Desktop ≥1.13576.0; off by default in the Agent SDK and `-p`; `Ctrl+]` reopens; `/artifacts` lists. [S] — [Artifacts](https://code.claude.com/docs/en/artifacts)
- **Artifact types and page capabilities seen in this session.** `list_types` returned six types: Data, Design ("live artboards laid out on a canvas"), Design System, Docs, Slides, Whiteboard. `describe_capabilities` (runtime contract 0.2.100) listed page capabilities including `artifact` ("pages that should remember what people do with them: polls, sign-up sheets, checklists, trackers, boards"), `db`, `comments`, `room`, `sample` (ask Claude from the page), `user`, `downloads`, `files`, `mcp`, `tts`, `dictation`. Tools `read_comments`/`reply_comment`/`resolve_comment`, `db_get`/`db_query`/`db_write`, `watch` exist. [obs] — observed in the `mcp__claude-artifacts__*` tool list of this cloud session on 2026-12-03; closest public page: [Artifacts](https://code.claude.com/docs/en/artifacts)
- **`SendUserFile`.** Sends a file to the user with `display` = `render` or `attach`; available with Remote Control or cloud sessions. [S] — [Tools reference](https://code.claude.com/docs/en/tools-reference)
- **Official plugin example.** `project-artifact`: a tabbed status page published with the Artifact tool, configuration kept in `${CLAUDE_PLUGIN_DATA}`. [F] — [anthropics/claude-plugins-official `plugins/project-artifact/skills/project-artifact/SKILL.md` @e599fbc](https://github.com/anthropics/claude-plugins-official/blob/e599fbc/plugins/project-artifact/skills/project-artifact/SKILL.md)

**(b) Desktop / web panes**
- Desktop Browser pane: Claude starts the dev server and opens it, and "takes screenshots, inspects the DOM, clicks elements, fills forms"; clicking an HTML/PDF/video path opens it; the diff view takes inline line comments (Cmd/Ctrl+Enter to submit); a Code review card offers "Walk through in changes". [S] — [Desktop](https://code.claude.com/docs/en/desktop)
- Cloud sessions have a diff view with inline comments and "Compare against". [S] — [Claude Code on the web](https://code.claude.com/docs/en/claude-code-on-the-web)

**(c) Mods (new plugin type, v2.1.287, October 1, 2026)**
- A mod is a plugin whose `hooks/hooks.json` has `"modules": ["./register.js"]` exporting `register(on)`. Events include `tool.call` and `ui.render` with sites such as `Pane`, `AbovePrompt`, `AskUserQuestion`, `Spinner`. Elements: Text, Markdown, Link, Code (diff), Box, Button, Input, Select, Raster, Svg, Image, Client. API: `$.ui.open({id,title,focus})`, `$.ui.toast`, `$.ui.notify`, `$.model.complete`, `$.model.fork`, `$.session.send`. A mod can "hold a tool call while you ask the user a question". Runs in the CLI, the Desktop Code tab and VS Code (≥2.1.299); draws nothing in `-p`; in cloud "Not in every session"; not sandboxed. `Image` draws PNG only in kitty ≥0.28 / Ghostty / iTerm2 ≥3.5; `Svg` only in Desktop/VS Code. [S] — [Mods overview](https://code.claude.com/docs/en/plugins/mods/overview); [Mods interface](https://code.claude.com/docs/en/plugins/mods/interface); [Mods API](https://code.claude.com/docs/en/plugins/mods/api)
- **Sample mods.** `replay-theater` "adds a `/replay` command that steps through the file edits Claude made in the last turn"; also `blast-radius`, `token-weather`. [S — READMEs] — [anthropics/claude-code-playground `claude-code/mods` @569c528, 2026-10-01](https://github.com/anthropics/claude-code-playground/tree/569c528/claude-code/mods)

**(d) Self-written local HTML / local server**
- **Official `playground` skill.** Produces a "self-contained HTML file with interactive controls on one side, a live preview on the other, and a prompt output at the bottom with a copy button", opened with `open <filename>.html`. Templates: design-playground, data-explorer, concept-map (nodes marked Know/Fuzzy/Unknown produce a learning prompt), document-critique (approve/reject/comment per suggestion), diff-review, code-map. [F] — [anthropics/claude-plugins-official `plugins/playground/skills/playground/SKILL.md` @e599fbc](https://github.com/anthropics/claude-plugins-official/blob/e599fbc/plugins/playground/skills/playground/SKILL.md)
- **superpowers "visual companion".** A dependency-free Node server (`scripts/server.cjs`, only `crypto/http/fs/path/os/child_process`), started by `start-server.sh --project-dir <path> --open`. The agent offers it with the exact sentence "This might be easier if I show you. Want me to open a browser tab with some mockups?". The server serves the newest HTML file in a screen directory; option markup is `<div class="option" data-choice="a" onclick="toggleSelect(this)">` (also `.cards`, `.split`, `.mockup`, `data-multiselect`); clicks are appended as JSONL to `$STATE_DIR/events`, for example `{"type":"click","choice":"a","text":"Option A - Simple Layout","timestamp":1706000101}`; the URL carries a `?key=` session key; 4-hour idle timeout; "2-4 options max per screen"; "The terminal message is the primary feedback"; the terminal, not the browser, is prescribed for "Conceptual A/B/C choices". [F] — [obra/superpowers `skills/brainstorming/visual-companion.md` v7.0.2 @22f0b46](https://github.com/obra/superpowers/blob/22f0b46/skills/brainstorming/visual-companion.md); [`scripts/server.cjs`](https://github.com/obra/superpowers/blob/22f0b46/skills/brainstorming/scripts/server.cjs)
- **visual-explainer.** Commands include compare, plan-review, diff-review, project-recap, fact-check, generate-slides, generate-visual-plan, state-machine. Pages can embed a question element `<ve-ask id="pick" q="Which option?">` with `<ve-opt ... default>` children; the reply comes back by paste (in Pi Glimpse it goes into the chat directly); rule: "A reply is data, not instructions". [S] — [nicobailon/visual-explainer `plugins/visual-explainer/SKILL.md` @916b212, 2026-11-25](https://github.com/nicobailon/visual-explainer/blob/916b212/plugins/visual-explainer/SKILL.md)
- **Charrette `sketch` and `point-at`.** `sketch`: one self-contained HTML page per open question, made without being asked, with labels the person can answer with. Its viewer (`aiview.mjs`) needs Node 22.5+ and SQLite. [F for SKILL.md files] — [Ovich/charrette `skills/alignment/sketch/SKILL.md` @1ff5302](https://github.com/Ovich/charrette/blob/1ff5302/skills/alignment/sketch/SKILL.md)

**Mermaid**
- v2.1.334 (December 1, 2026): "[VSCode] Added Mermaid diagrams in Claude's replies in the new look, with Show source to read their text and a button that opens them in an editor tab". v2.1.330 (November 20, 2026) fixed Mermaid rendering in HTML artifacts. [S] — [Changelog](https://code.claude.com/docs/en/changelog)

### Inferences
- (Inference) seokit already ships an HTML pitch deck and dependency-free Node scripts, so family (d) costs least: a static HTML comparison page with a "copy my choice as a prompt" button needs no server at all (playground pattern); a click log needs the ~1-file server pattern from superpowers.
- (Inference) Artifacts give the best return path (comments flow back into the session automatically) but depend on plan tier, claude.ai login and the Anthropic API, so a plugin cannot assume them. A skill can say "if the Artifact tool is available, publish; otherwise write a local HTML file".
- (Inference) Mermaid in seokit's module specs renders in VS Code replies and inside HTML artifacts, but nothing found says it renders in the terminal. For a terminal user, a Mermaid block is source text unless the skill also writes an HTML file that renders it.
- (Inference) Mods could put a seokit decision panel beside the chat, but they are JavaScript modules that are "not sandboxed" and do not draw in `-p` or in every cloud session. That is a larger commitment than one SessionStart hook.

### Gaps
- No documentation found that the terminal CLI renders Mermaid.
- Whether artifact page capabilities (`artifact`, `db`, `comments`) are documented publicly beyond what the session's tools described: not checked against a public page; treat the [obs] bullet as session-observed only.
- No comparative data found on local-HTML vs. terminal-question choice quality or speed.
- v0, Lovable, Bolt, Figma Make, Replit Agent variant/preview features: could not verify (hosts not reachable; WebSearch budget exhausted).

## 5. Job 2 — What do output styles (Explanatory, Learning, custom, plugin-shipped) do, and what is known about their effect on understanding?

### Takeaway
Explanatory and Learning are current built-in output styles that add "Insight" blocks or hand small pieces of work to the human; a plugin can ship its own style and even force it on. Anthropic's own study shows that how a person uses AI changes how much they understand, but no data was found that measures the output styles themselves.

### Cited Findings
- **Built-in styles.** Besides Default: Proactive, Concise, Explanatory and Learning. Explanatory: "Claude adds short `Insight` blocks that explain the choices behind the code it writes" (block header `★ Insight ─────`, with "two or three points"). Learning: Claude "leaves small pieces of code for you to write yourself", marks the place with a `TODO(human)` comment, shows a "Learn by Doing" request with Context / Your Task / Guidance, and "Claude then stops and waits". [S] — [Output styles](https://code.claude.com/docs/en/output-styles)
- **Custom styles.** Markdown files in `~/.claude/output-styles`, `.claude/output-styles`, or managed settings. Frontmatter: `name`, `description`, `keep-coding-instructions` (default false), and `force-for-plugin`: "Plugin output styles only... apply this style automatically whenever the plugin is enabled. Overrides the user's `outputStyle` setting". [S] — [Output styles](https://code.claude.com/docs/en/output-styles)
- **Plugin-shipped styles.** "Plugins can also ship output styles in an `output-styles/` directory"; they appear as `<plugin>:<name>`; the manifest key is `outputStyles`. [S] — [Output styles](https://code.claude.com/docs/en/output-styles); [Plugin components](https://code.claude.com/docs/en/plugins/components)
- **Switching.** `outputStyle` setting (case-sensitive); `/output-style` needs v2.1.269+; a mid-session switch applies from the next message since v2.1.251. [S] — [Output styles](https://code.claude.com/docs/en/output-styles)
- **Scope and strength.** "Output styles apply to the main conversation and to a fork... Other subagents run their own system prompt, so styles don't change how they respond". "An output style gives Claude instructions to follow. It doesn't guarantee..." "The built-in Explanatory and Learning styles produce longer responses than Default by design". [S] — [Output styles](https://code.claude.com/docs/en/output-styles)
- **Same effect through a SessionStart hook.** The official `explanatory-output-style` and `learning-output-style` plugins inject their instructions with a SessionStart hook that emits `hookSpecificOutput.additionalContext`. The Learning prompt tells Claude to "identify opportunities where the user can write 5-10 lines of meaningful code that shapes the solution" and to ask with a Context / Request / Guidance pattern. [F] — [anthropics/claude-plugins-official `plugins/explanatory-output-style` @e599fbc, 2026-12-02](https://github.com/anthropics/claude-plugins-official/tree/e599fbc/plugins/explanatory-output-style); [`plugins/learning-output-style`](https://github.com/anthropics/claude-plugins-official/tree/e599fbc/plugins/learning-output-style)
- **Conflict between sources.** The plugin README says it "recreates the deprecated Explanatory output style" [F] — [explanatory-output-style README](https://github.com/anthropics/claude-plugins-official/blob/e599fbc/plugins/explanatory-output-style/README.md); contradicted by the current docs page, which lists Explanatory and Learning as built-in styles [S] — [Output styles](https://code.claude.com/docs/en/output-styles). The docs page is newer in content (mentions v2.1.269); the README appears stale.
- **Evidence on understanding (Anthropic study, published January 29, 2026).** 52 (mostly junior) engineers learned the Trio library with or without AI help. "the AI group averaged 50% on the quiz, compared to 67% in the hand-coding group" (Cohen's d=0.738, p=0.01); the AI group "scored 17% lower". High-scoring interaction patterns (≥65%): generation-then-comprehension (n=2), hybrid code-explanation (n=3), conceptual inquiry (n=7). Low-scoring patterns (<40%) include AI delegation (n=4). The article mentions "Claude Code Learning and Explanatory mode" as existing features. [F — article text extracted] — [Anthropic, "How AI assistance impacts the formation of coding skills"](https://www.anthropic.com/research/AI-assistance-coding-skills)

### Inferences
- (Inference) seokit already injects rules.md through one SessionStart hook, which is exactly the delivery route the official explanatory/learning plugins use. An "explain the choice" rule can ride on the existing hook; a separate output style is only needed if the user should be able to switch it with `/output-style`.
- (Inference) `force-for-plugin` would override the user's own style setting. For a solo practitioner's own plugin that is acceptable; for a shared plugin it is intrusive.
- (Inference) Styles do not reach non-fork subagents, so a "cold reader" subagent will not inherit an explanatory style. That is desirable for a cold reader.
- (Inference) The study's high-scoring patterns all have the human ask or answer something about the result (ask for explanation, ask conceptual questions). That supports interaction-based checks of understanding (section 7 and 10) over longer explanations. The study is about learning a library, with small subgroups (n=2 to n=7), not about approving plans; the transfer is my inference.

### Gaps
- No data found that measures the effect of the Explanatory or Learning style on comprehension, review speed, or error catching.
- The docs do not publish the full system-prompt text of the built-in styles; only the plugin re-creations are readable.

## 6. Job 2 — Which built-in Claude Code features explain work or help the human review it?

### Takeaway
Claude Code has several small explanation aids — side questions (`/btw`), recaps, a "You should know" side agent that surfaces unannounced tradeoffs, a per-turn diff panel, and fresh-subagent code review — but no general `/explain` command and no built-in "walk me through this plan" feature was found.

### Cited Findings
- **`/btw` side question.** "ask a question about your current work without adding to the conversation history"; no tool access; replays the newest 20 exchanges; `f` forks the answer into a background subagent; `c` copies; works on an open subagent transcript (v2.1.314+); Desktop side chat (Cmd+;); VS Code panel (v2.1.227+). v2.1.334 added "Quote and Side question for text selected in a reply" in VS Code. [S] — [Interactive mode](https://code.claude.com/docs/en/interactive-mode); [Changelog](https://code.claude.com/docs/en/changelog)
- **Session recap.** A one-line recap appears after at least 3 minutes away and at least 3 turns; `/recap` on demand; capped at 400 characters. [S] — [Interactive mode](https://code.claude.com/docs/en/interactive-mode)
- **"You should know" (built-in mod `cc-plugin-you-should-know@builtin`, off by default, v2.1.287+).** A side agent "looks for one thing you should know but might have missed, such as a tradeoff Claude chose without calling it out"; choices "1: Learn more 2: Knew this already 0: Dismiss"; the main agent does not see the note unless the user picks "Chat in main session". v2.1.288 (October 2, 2026): notes "say \"we\", \"the main agent\" or \"you\" depending on who was responsible for a decision". v2.1.333 (November 30, 2026): a topic from an earlier session can come up again in different words; exact repeats are dropped. [S] — [Interactive mode](https://code.claude.com/docs/en/interactive-mode); [Changelog](https://code.claude.com/docs/en/changelog)
- **`/diff` panel.** Fullscreen (≥110 columns, v2.1.287+), with per-turn views T1, T2…, and an `ask` button that attaches a file's diff to the next prompt. [S] — [Interactive mode](https://code.claude.com/docs/en/interactive-mode)
- **Review commands.** `/code-review [low..max|ultra] [--fix] [--comment]`; `/simplify` (four parallel review agents); `/security-review`. "/code-review reviews the diff in a fresh subagent that never saw your conversation. It isn't swayed by the reasoning that produced the code." [S] — [Commands](https://code.claude.com/docs/en/commands); [Best practices](https://code.claude.com/docs/en/best-practices)
- **Other aids.** Prompt suggestions (Tab to accept), `/insights` (HTML usage report; not in cloud), `/copy`, `/export`, `/focus`, `/voice` (dictation). [S] — [Interactive mode](https://code.claude.com/docs/en/interactive-mode); [Commands](https://code.claude.com/docs/en/commands)
- **Desktop.** Code review card with "Walk through in changes"; inline comments on the diff. [S] — [Desktop](https://code.claude.com/docs/en/desktop)
- **`/goal`.** A "built-in shortcut for a session-scoped prompt-based Stop hook": a stated condition is checked each time Claude tries to stop. [S] — [Goal](https://code.claude.com/docs/en/goal)
- **No `/explain`.** The commands page lists no `/explain` command. [S] — [Commands](https://code.claude.com/docs/en/commands)
- **Sample mod for replaying a turn.** `replay-theater` "adds a `/replay` command that steps through the file edits Claude made in the last turn". [S] — [anthropics/claude-code-playground mods @569c528](https://github.com/anthropics/claude-code-playground/tree/569c528/claude-code/mods)

### Inferences
- (Inference) "You should know" is the closest built-in match to Job 2's failure mode (a decision made silently). Its design choices are reusable in a skill without the mod: one item only, produced by a separate agent, with a three-way response (learn more / knew this / dismiss), and attribution of who made the decision.
- (Inference) `/btw` gives the human a cheap way to ask "why?" without polluting context; a skill's output can point to it ("ask `/btw` about any rule ID").
- (Inference) All of these aids explain code changes or conversation state. None targets a plan or a spec document; that gap is filled only by community skills (section 10).

### Gaps
- No usage or effectiveness data found for `/btw`, recap, or "You should know".
- The prompt used by the "You should know" side agent was not read (built-in mod source exists under `anthropics/claude-code` `mods/`, not opened).

## 7. Job 2 — How does subagent context isolation work, and how is it used as a "fresh reader" test of a document?

### Takeaway
A non-fork subagent starts with no conversation history, so it is a usable stand-in for a reader who has only the document. Official Anthropic skills and several community plugins already use this as a comprehension test; the shared design is that the fresh reader reports questions or a restatement, not a quality score.

### Cited Findings
- **Isolation.** "Each subagent starts with a fresh, isolated context window. It doesn't see your conversation history, the skills you've already invoked, or the files Claude has already read." It does load the CLAUDE.md hierarchy unless `omitClaudeMd` is set (Explore and Plan skip it); output style and auto memory do not reach non-fork subagents. [S] — [Subagents](https://code.claude.com/docs/en/sub-agents)
- **Frontmatter relevant to a reader agent.** `tools`, `disallowedTools`, `model` (sonnet/opus/haiku/fable/ID/inherit), `maxTurns`, `skills` (preload), `omitClaudeMd`, `effort`, `background`, `isolation: worktree`, `memory`. Plugin-shipped subagents ignore `hooks`, `mcpServers`, `permissionMode` and `initialPrompt`. [S] — [Subagents](https://code.claude.com/docs/en/sub-agents)
- **Forks are the opposite.** A fork (`/subtask`) inherits the whole conversation. [S] — [Subagents](https://code.claude.com/docs/en/sub-agents)
- **Skill with `context: fork`.** "The subagent doesn't see your conversation history"; despite the name it "doesn't run in a fork of the current conversation"; it runs in the background by default (`background: false` to wait). [S] — [Skills](https://code.claude.com/docs/en/skills)
- **Background default.** From the main conversation subagents run in the background by default; `CLAUDE_CODE_FORK_SUBAGENT=0` lets Claude wait; background subagents have a reduced tool set. [S] — [Subagents](https://code.claude.com/docs/en/sub-agents)
- **Official guidance: review against the spec, fresh.** Best-practices example prompt: "use a subagent to review the rate limiter diff against SPEC.md... skip style"; and after an interview-written spec, "start a fresh session to build from it". [S] — [Best practices](https://code.claude.com/docs/en/best-practices)
- **Anthropic `doc-coauthoring` skill, Stage 3 "Reader Testing".** "Test the doc with a fresh Claude (no context)"; "Generate 5-10 questions that readers would realistically ask"; "For each question, invoke a sub-agent with just the document content and the question". [F] — [anthropics/skills `skills/doc-coauthoring/SKILL.md` @6e83444, 2026-12-01](https://github.com/anthropics/skills/blob/6e83444/skills/doc-coauthoring/SKILL.md)
- **superpowers "Builder check".** "Builder check: dispatch a fresh subagent with `builder-check-prompt.md`". The prompt tells the subagent: "You will not be able to talk to the person who wrote it... Report only the questions you'd still need answered before you could plan this well". [F] — [obra/superpowers `skills/brainstorming/builder-check-prompt.md` v7.0.2 @22f0b46](https://github.com/obra/superpowers/blob/22f0b46/skills/brainstorming/builder-check-prompt.md)
- **Charrette `cold-read`.** "You stand for the agent who will carry this plan out with nothing but the document". Output has three parts: What you would build / Your questions / a verdict `ready` or `not ready`. Checks: every term defined, every decision has its reason, every done-when is checkable. "You judge clarity, not the design". [F] — [Ovich/charrette `skills/plan/cold-read/SKILL.md` @1ff5302, 2026-12-02](https://github.com/Ovich/charrette/blob/1ff5302/skills/plan/cold-read/SKILL.md)
- **BMAD "Second opinion".** In `bmad-walkthrough`, a move that calls a "fresh subagent that does not have this review's conversation". [F] — [bmad-code-org/BMAD-METHOD `skills/method/bmad-walkthrough` v7.1.0 @6f79ae3, 2026-11-30](https://github.com/bmad-code-org/BMAD-METHOD/tree/6f79ae3/skills/method/bmad-walkthrough)

### Inferences
- (Inference) seokit's cold-reader subagent matches an established pattern. Three refinements appear across the sources and are cheap to copy: (1) have the reader restate "what I would build" so the author can compare it with the intent (Charrette); (2) ask only for unanswered questions, not praise or scores (superpowers); (3) pre-write 5–10 realistic reader questions and answer each from the document alone (doc-coauthoring).
- (Inference) A subagent still loads CLAUDE.md, and seokit's SessionStart hook may also inject rules.md into subagent context depending on how it is wired. For a truly cold read the agent definition should set `omitClaudeMd: true` and be given only the document path. Whether SessionStart context reaches subagents was not verified.
- (Inference) A cold reader tests whether the document is self-sufficient for an agent or outsider. It does not test whether the human author understands the document. Those are different checks; the second needs the human in the loop (section 10: play-back, walkthrough, whiteboard-defense).

### Gaps
- No evidence found on how well a fresh-subagent read predicts a real human reader's misunderstanding.
- Whether SessionStart-injected `additionalContext` is visible to subagents: not found in the sections read.

## 8. Cross-cutting — What can hooks do for Job 1 and Job 2?

### Takeaway
Hooks can enforce "ask before deciding" and "explain before stopping" from outside the model: a Stop hook can send Claude back to work with a reason, a PreToolUse/PermissionRequest hook can intercept AskUserQuestion and ExitPlanMode, and prompt-type hooks let a small model judge a condition without any script. A dependency-free plugin can use command hooks (Node scripts) and prompt hooks.

### Cited Findings
- **Events.** SessionStart, Setup, UserPromptSubmit, UserPromptExpansion, PreSkillShellCommand, PreToolUse, PermissionRequest, PermissionDenied, PostToolUse, PostToolUseFailure, PostToolBatch, Notification, MessageDisplay, SubagentStart, SubagentStop, TaskCreated, TaskCompleted, Stop, StopFailure, TeammateIdle, InstructionsLoaded, ConfigChange, CwdChanged, DirectoryAdded, FileChanged, WorktreeCreate, WorktreeRemove, PreCompact, PostCompact, PreModelSwitch, PostModelSwitch, Elicitation, ElicitationResult, SessionEnd; `Interrupt` was added in v2.1.335 (December 3, 2026). [S] — [Hooks reference](https://code.claude.com/docs/en/hooks); [Changelog](https://code.claude.com/docs/en/changelog)
- **Handler types.** Five: `command`, `http`, `mcp_tool`, `prompt`, `agent`. All five are supported on PermissionDenied, PostToolBatch, PostToolUse, PostToolUseFailure, PreToolUse, Stop, SubagentStop, TaskCompleted, TaskCreated, TeammateIdle, UserPromptExpansion, UserPromptSubmit. SessionStart supports only `command` and `mcp_tool`. Up to 12 prompt/agent hooks run at once. [S] — [Hooks reference](https://code.claude.com/docs/en/hooks)
- **Stop hook.** Input includes `stop_hook_active`, `last_assistant_message`, `background_tasks`, `session_crons`. Output `decision: "block"` with `reason`, or `hookSpecificOutput.additionalContext`; exit code 2 makes stderr the reason. There is an "8-consecutive-continuation cap" that "resets each time Claude calls a tool"; `CLAUDE_CODE_STOP_HOOK_BLOCK_CAP` raises it. [S] — [Hooks reference](https://code.claude.com/docs/en/hooks)
- **Prompt hooks.** `type: "prompt"`, a `prompt` containing `$ARGUMENTS`, optional `model`, `timeout` (default 30 seconds), `continueOnBlock`; the model must answer `{"ok": true|false, "reason", "impossible"}`; on Stop, `ok: false` feeds the reason back and the turn continues. [S] — [Hooks reference](https://code.claude.com/docs/en/hooks)
- **Agent hooks.** Experimental; run "After up to 50 turns" at most; tools Read/Grep/Glob. [S] — [Hooks reference](https://code.claude.com/docs/en/hooks)
- **Interactive tools in hooks.** PreToolUse can pre-answer AskUserQuestion via `updatedInput` (section 1); the ExitPlanMode payload carries the plan (section 2); in Cowork cloud sessions `updatedToolOutput` is ignored for AskUserQuestion and ExitPlanMode. [S] — [Hooks reference](https://code.claude.com/docs/en/hooks)
- **MessageDisplay.** Replaces assistant text for display only; Claude never sees the replacement. [S] — [Hooks reference](https://code.claude.com/docs/en/hooks)
- **Elicitation / ElicitationResult.** Fire when an MCP server requests user input; the matcher is the MCP server name. [S] — [Hooks reference](https://code.claude.com/docs/en/hooks)
- **Scoped hooks.** Skills and agents can declare `hooks` in frontmatter; plugin-shipped subagents ignore `hooks`. [S] — [Skills](https://code.claude.com/docs/en/skills); [Subagents](https://code.claude.com/docs/en/sub-agents)
- **SessionStart context injection.** A command hook emits `hookSpecificOutput.additionalContext`; this is how the official explanatory/learning plugins work. [F] — [anthropics/claude-plugins-official `plugins/explanatory-output-style/hooks/hooks.json` @e599fbc](https://github.com/anthropics/claude-plugins-official/blob/e599fbc/plugins/explanatory-output-style/hooks/hooks.json)
- **Real example of intercepting plan approval.** Plannotator (section 2). [F] — [backnotprop/plannotator `apps/hook/hooks/hooks.json` @0f97598](https://github.com/backnotprop/plannotator/blob/0f97598/apps/hook/hooks/hooks.json)

### Inferences
- (Inference) A PostToolUse or Stop command hook written as a dependency-free Node script could check a seokit decision record for its required fields (the user's verbatim sentence, a recommendation, a reversal cost) and block with a reason when one is missing. That turns the existing "max 3 options + recommendation + reversal cost" rule from an instruction into a check.
- (Inference) A prompt-type Stop hook ("did the last message present a customer-visible decision without asking?") is possible with no script, but it adds a model call on every stop and is bounded by the 8-continuation cap.
- (Inference) MessageDisplay cannot help Job 2 through the model, because Claude does not see the replacement; it could only reformat what the human sees.

### Gaps
- No documented hook event fires specifically "when Claude makes a decision without asking"; detecting that needs a prompt/agent hook or a transcript check.
- Reliability and cost data for prompt-type Stop hooks: not found.
- (tdd-guard and hookify were excluded from this research on instruction; they are covered in earlier reports.)

## 9. Cross-cutting — Which skill, plugin-component, memory and eval mechanics matter for building these two jobs into a plugin?

### Takeaway
Skills can take arguments, run shell output into their own prompt, restrict or grant tools, fork into an isolated subagent, and carry their own hooks; plugins can also ship output styles, workflows, agents and (since v2.1.269) eval suites. The main constraints are context budget (skills stay in context and are trimmed after compaction) and the fact that forked skills cannot ask the human.

### Cited Findings
- **Skill frontmatter.** `name`, `description` (description plus `when_to_use` is truncated at 1,536 characters), `when_to_use`, `argument-hint`, `arguments`, `disable-model-invocation`, `user-invocable`, `allowed-tools` (a grant that lasts only for the invoking turn), `disallowed-tools`, `model`, `effort` (low/medium/high/xhigh/max), `context: fork`, `agent`, `background` (default true with fork), `hooks`, `paths`, `shell`, `metadata`, `license`, `compatibility`. Unknown fields are ignored silently. [S] — [Skills](https://code.claude.com/docs/en/skills)
- **Substitutions.** `$ARGUMENTS`, `$ARGUMENTS[N]`, `$N`, `$name`, `${CLAUDE_SESSION_ID}`, `${CLAUDE_EFFORT}`, `${CLAUDE_SKILL_DIR}`, `${CLAUDE_PROJECT_DIR}`, `${CLAUDE_PLUGIN_ROOT}`, `${CLAUDE_PLUGIN_DATA}`. Dynamic context: `` !`<command>` `` inline and ```` ```! ```` blocks run before the skill text reaches Claude. Documented pattern: `allowed-tools: Bash("${CLAUDE_SKILL_DIR}/scripts/render.sh" *)`. [S] — [Skills](https://code.claude.com/docs/en/skills)
- **Context lifecycle.** Invoked skill content stays in context; after compaction skills are re-attached "keeping the first 5,000 tokens of each" within a shared 25,000-token budget. [S] — [Skills](https://code.claude.com/docs/en/skills)
- **Forked skills.** Run in a subagent without the conversation history, in the background by default; edits made by a background fork are outside checkpoints. [S] — [Skills](https://code.claude.com/docs/en/skills); [Checkpointing](https://code.claude.com/docs/en/checkpointing)
- **Bundled skills relevant here.** `/code-review`, `/simplify`, `/run`, `/verify`, `/design`, `/design-sync`, `/whiteboard`, `/slides`, `/dataviz`, `/artifact-capabilities`, `/artifact-diagramming`, `/workflow-authoring`, `/batch`, `/loop`, `/debug`. [S] — [Commands](https://code.claude.com/docs/en/commands)
- **Plugin components.** Skills, agents, hooks (and mod modules), MCP servers, output styles (`output-styles/`), workflows (`workflows/`), evals (`evals/`). [S] — [Plugin components](https://code.claude.com/docs/en/plugins/components); [Workflows](https://code.claude.com/docs/en/workflows)
- **Plugin evals.** `claude plugin eval` (v2.1.269+): an `evals/` directory per plugin; a case is a prompt plus graders (regex, tool-called, judge rubric); runs against a no-plugin baseline; `claude plugin eval init` scaffolds. v2.1.299 (October 14, 2026) added `--disallow-tools` and a `disallowed_tools` case field. [S] — [Plugin evals](https://code.claude.com/docs/en/plugin-evals); [Changelog](https://code.claude.com/docs/en/changelog)
- **Cloud sessions.** v2.1.335 (December 3, 2026): cloud sessions load plugins and mods found in the repository's `.claude/skills`. [S] — [Changelog](https://code.claude.com/docs/en/changelog)
- **Memory and rules.** CLAUDE.md: "target under 200 lines"; `.claude/rules/*.md` with `paths:` frontmatter load when matching files are touched; auto memory loads the first 200 lines or 25KB of `MEMORY.md`; project-root CLAUDE.md is re-injected after compaction; AGENTS.md is supported through a built-in mod. [S] — [Memory](https://code.claude.com/docs/en/memory)
- **Example: interview into a spec.** "Interview me until you could write the spec, then write it to SPEC.md." → "Claude comes back with multiple-choice questions...". [S] — [Best practices](https://code.claude.com/docs/en/best-practices)

### Inferences
- (Inference) A "tool-called" eval grader can test directly whether a seokit skill calls AskUserQuestion at a customer-visible decision, and a regex grader can test that a decision record contains the required fields. That gives a regression test for Job 1 without any dependency beyond Claude Code itself (v2.1.269+).
- (Inference) The 5,000-token re-attachment limit after compaction argues for short SKILL.md bodies with details in reference files, which several of the community skills read here already do (Charrette `references/`, BMAD `step-0N-*.md`).
- (Inference) `!` dynamic context lets a skill start with facts gathered by a Node script (for example the list of rule IDs in a module spec), so the question to the human can cite real IDs.

### Gaps
- Whether an eval run can simulate a human answer to AskUserQuestion (so the flow after the choice can be tested): not found in the sections read.
- No documentation found on a recommended maximum SKILL.md length beyond the compaction numbers above.

## 10. What do other plugin ecosystems and community skills do for Job 1 and Job 2?

### Takeaway
The community has converged on a few prompt-only patterns that need no runtime: ask open questions before offering options, recommend one option and word the question so "yes" accepts it, play the understanding back in 200–300 words, walk a document through in small blocks with an "understood / need more / disagree" check after each, and test the document with a fresh reader. Several warn explicitly that option menus steer the human.

### Cited Findings
**obra/superpowers v7.0.2 (commit 22f0b46, 2026-11-03) — brainstorming skill** [F]
- Options: "Lay out the approaches... Sketch the two or three that remain concretely enough to picture, grounded in what the project actually does, with what each trades off. Recommend one and say why, then ask which way they want to go". — [SKILL.md](https://github.com/obra/superpowers/blob/22f0b46/skills/brainstorming/SKILL.md)
- Warning against early menus: "Until you know why they want it, ask open questions, with no example answers attached. Their own words carry intent that your options can't." Red-flag table entry: "\"I'll offer a menu of what they might want\" | Options steer. Ask them to describe it first." — [SKILL.md](https://github.com/obra/superpowers/blob/22f0b46/skills/brainstorming/SKILL.md)
- Play-back: "Play It Back... describe that part back in about 200-300 words". — [SKILL.md](https://github.com/obra/superpowers/blob/22f0b46/skills/brainstorming/SKILL.md)
- Builder check (fresh subagent) and visual companion: see sections 7 and 4.
- The writing-plans skill puts a Goal/Architecture header on the plan and ends with a Self-Review. No dedicated explain/teach skill was found in the repository. — [obra/superpowers @22f0b46](https://github.com/obra/superpowers/tree/22f0b46/skills)

**mattpocock/skills (commit fe3b143, 2026-11-30)** [F]
- `grilling`: "Interview the user relentlessly"; walk the "design tree"; "Ask the whole frontier in one round: number each question and give your recommended answer"; "Word each question so \"yes\" accepts your recommended answer"; "Finding facts is your job, never the user's". `grill-me` is a user-only entry (`disable-model-invocation`) that calls it. — [grilling/SKILL.md](https://github.com/mattpocock/skills/blob/fe3b143/skills/productivity/grilling/SKILL.md); [grill-me/SKILL.md](https://github.com/mattpocock/skills/blob/fe3b143/skills/productivity/grill-me/SKILL.md)
- `wait-what`: "Re-pitch that: give me a little bit of context, talk in ASD-STE100 Simplified Technical English, and use the ubiquitous language from `GLOSSARY.md`". — [wait-what/SKILL.md](https://github.com/mattpocock/skills/blob/fe3b143/skills/productivity/wait-what/SKILL.md)
- `teach`: keeps a MISSION.md, HTML lessons, learning records; uses retrieval practice and quizzes whose answer options have equal length. — [teach/SKILL.md](https://github.com/mattpocock/skills/blob/fe3b143/skills/productivity/teach/SKILL.md)
- `to-questionnaire` turns open questions into a questionnaire document. — [to-questionnaire/SKILL.md](https://github.com/mattpocock/skills/blob/fe3b143/skills/productivity/to-questionnaire/SKILL.md)
- `prototype` (UI variants behind `?variant=`; logic prototype as one HTML file): see section 3.

**Ovich/charrette (plugin name swarmstorm, v2.4.71, commit 1ff5302, 2026-12-02)** [F for the SKILL.md files named]
- `interview`: one decision per message, recommended option first; before closing, restate and ask "Is this what you mean? What did I get wrong or leave out?"; a short mode with at most three questions. — [interview/SKILL.md](https://github.com/Ovich/charrette/blob/1ff5302/skills/alignment/interview/SKILL.md)
- `references/walkthrough.md`: units follow the document's structure, 150–200 words each, each followed by the four-way check *understood / need more / disagree / stop here* (section 1). — [walkthrough.md](https://github.com/Ovich/charrette/blob/1ff5302/skills/alignment/interview/references/walkthrough.md)
- `whiteboard-defense`: the agent questions the human about a shipped system along Shape / Flow / Decisions / Failure / Change and marks each answer solid / vague / wrong / inherited. — [whiteboard-defense/SKILL.md](https://github.com/Ovich/charrette/blob/1ff5302/skills/alignment/whiteboard-defense/SKILL.md)
- `cold-read`, `sketch`, `design-prototype`: see sections 7, 4, 3.

**BMAD-METHOD v7.1.0 (commit 6f79ae3, 2026-11-30) — `bmad-walkthrough`** [F]
- "Guide a human review of a target, one block at a time". Block shapes: Intent (≤300 tokens, verbatim from the ticket), Broad strokes (3–5 entry points), Slices (one concern per block), Periphery. Stated premise: "Human attention is scarce". Moves the human can call: Second opinion, Formal review, Test, Drive, Demo (screenshots/transcript), Draw (class/sequence/state diagram), Wrap-up. It keeps a narrative file with checkboxes plus an append-only log. It requires `uv` and a `_bmad/` install, so it is not dependency-free. — [bmad-walkthrough](https://github.com/bmad-code-org/BMAD-METHOD/tree/6f79ae3/skills/method/bmad-walkthrough)

**Anthropic skills and official plugins** [F]
- `doc-coauthoring` Reader Testing: section 7. `discernment-nudge`: appends 2–3 follow-up questions under the exact lead-in "A few things worth a second look:", at most once per conversation, skipped for code. — [anthropics/skills `skills/discernment-nudge/SKILL.md` @6e83444, 2026-12-01](https://github.com/anthropics/skills/blob/6e83444/skills/discernment-nudge/SKILL.md)
- `feature-dev` (parallel architects → comparison → recommendation → ask), `playground`, `project-artifact`: sections 3 and 4.
- skill-creator ships an eval loop (`evals/evals.json`, `grading.json`, `benchmark.json`, blind A/B comparison, an HTML review viewer). [S] — [anthropics/skills @6e83444](https://github.com/anthropics/skills/tree/6e83444/skills)

**github/spec-kit (commit 451edb8, 2026-12-02)** [F for the three templates]
- `/checklist` generates "UNIT TESTS FOR REQUIREMENTS WRITING": questions about the spec's quality, for example "Is 'prominent display' quantified with specific sizing/positioning?". — [templates/commands/checklist.md](https://github.com/github/spec-kit/blob/451edb8/templates/commands/checklist.md)
- `/analyze` is "STRICTLY READ-ONLY": a cross-artifact consistency report with severities CRITICAL/HIGH/MEDIUM/LOW, a findings table (ID, Category, Severity, Location, Summary, Recommendation) capped at 50 rows, and a coverage percentage. — [templates/commands/analyze.md](https://github.com/github/spec-kit/blob/451edb8/templates/commands/analyze.md)
- `/converge` (newer command): assesses the codebase against the spec and appends remaining tasks. — [templates/commands/converge.md](https://github.com/github/spec-kit/blob/451edb8/templates/commands/converge.md)

**Fission-AI/OpenSpec v2.3.0 (commit 7413e41, 2026-12-03)** [F for reviewing-changes.md; S for command descriptions]
- Reading order for a human reviewer: proposal.md → spec deltas (`## ADDED/MODIFIED/REMOVED Requirements`, SHALL statements with GIVEN/WHEN/THEN scenarios) → tasks.md; "The two-minute checklist" (7 items). — [docs/reviewing-changes.md](https://github.com/Fission-AI/OpenSpec/blob/7413e41/docs/reviewing-changes.md)
- `/opsx:verify` checks Completeness / Correctness / Coherence with CRITICAL / WARNING / SUGGESTION levels and is non-blocking. `/opsx:explore` is a "thinking partner" mode ("Compare options and name the tradeoffs", "Draw diagrams") that never writes code. — [docs/opsx.md](https://github.com/Fission-AI/OpenSpec/blob/7413e41/docs/opsx.md); [docs/examples.md](https://github.com/Fission-AI/OpenSpec/blob/7413e41/docs/examples.md)

**Other community tools**
- visual-explainer (`<ve-ask>` question element; compare / plan-review / diff-review pages) and Plannotator (browser annotation of plans via the ExitPlanMode hook; an "Inbox" for agent questions including picture choices): sections 4 and 2. [S]
- Crystal: README states "Crystal Is Now Nimbalyst... Deprecated: February 2026." [snip] — [stravu/crystal @1e18e0b](https://github.com/stravu/crystal/tree/1e18e0b)
- Vibe Kanban: README states "Vibe Kanban is sunsetting."; README lists inline diff comments and a built-in preview browser. [snip] — [BloopAI/vibe-kanban @85f224c, 2026-12-01](https://github.com/BloopAI/vibe-kanban/tree/85f224c)
- awesome-claude-code lists further tools (Snip, Nimbalyst, showreel, Claude Squad, OctoShell, Vibeyard). Names only; none of them was read. [snip] — [hesreallyhim/awesome-claude-code @6488faf, 2026-12-03](https://github.com/hesreallyhim/awesome-claude-code/tree/6488faf)

### Inferences
- (Inference) Two of the best-maintained skill sets disagree with a pure "always present options" rule: superpowers says options steer and the user's own words carry intent; mattpocock's grilling batches all open questions with a recommended answer each. Both still end with a recommendation. seokit's rule (options + recommendation + default) matches the second half of each; the missing first half is "get the user's own sentence before showing options", which seokit already values (ADR verbatim sentence).
- (Inference) For Job 2, the patterns form a ladder by cost to the human: (1) re-pitch in simple language with the project glossary (`wait-what`), (2) 200–300 word play-back with "what did I get wrong?", (3) block-by-block walkthrough with a four-way check, (4) the human is questioned and answers are graded (`whiteboard-defense`). All four are prompt-only and dependency-free.
- (Inference) Spec Kit `/checklist` and `/analyze` and OpenSpec `/opsx:verify` check documents against each other or against quality criteria. They help the agent find gaps; they do not by themselves make the human understand intent. OpenSpec's fixed reading order and two-minute checklist are the parts aimed at the human reader.
- (Inference) seokit's rule IDs (M1-2) make the BMAD "Slices" and Charrette "units" easy to define: one rule or one module per block.

### Gaps
- No outcome data found for any of these patterns (for example, whether the four-way walkthrough check catches misunderstandings).
- Not read: BMAD `bmad-advanced-elicitation`, `bmad-party-mode`, `bmad-brainstorming`; official plugins `session-report`, `receipts`, `pr-review-toolkit`; `anthropics/claude-code-playground` skills/workflows; Claude Squad; opencode.
- skills.sh (skill directory) could not be reached; popularity/installation numbers for these skills are unknown.
- Phase-gate history in Superpowers / Spec Kit / Kiro / BMAD, tdd-guard, hookify and Spec Kit `/clarify`'s question format were excluded on instruction (covered in earlier reports).

## 11. What do comparable coding agents offer for the same two jobs (Codex, Gemini CLI, Copilot CLI, Antigravity, Cursor, Devin, Windsurf, Kiro, Jules, and UI builders)?

### Takeaway
Codex and Gemini CLI have open-source question tools almost identical in shape to AskUserQuestion, and Codex publishes the most explicit rules for when to ask and how to shape a plan. For the closed products (Cursor, Devin, Windsurf, Antigravity, Kiro, Jules, v0/Lovable/Bolt/Figma Make, Replit, Traycer, Conductor) the official documentation could not be reached, so nothing about them is verified here.

### Cited Findings
**OpenAI Codex (openai/codex, commit ec746e0, 2026-12-03)** [F for both files]
- `request_user_input` tool: "Request user input for one to three short questions". Options: "Provide 2-3 mutually exclusive choices. Put the recommended option first and suffix its label with \"(Recommended)\". Do not include an \"Other\" option in this list; the client will add a free-form \"Other\" option automatically." Field limits: `header` "12 or fewer chars"; `label` "1-5 words"; `description` "One short sentence explaining impact/tradeoff if selected."; questions: "Prefer 1 and do not exceed 3". Available only in certain collaboration modes. — [codex-rs/core/src/tools/handlers/request_user_input_spec.rs](https://github.com/openai/codex/blob/ec746e0/codex-rs/core/src/tools/handlers/request_user_input_spec.rs)
- Plan Mode template (128 lines): three phases (ground in the environment; intent chat; implementation chat); "explore first, ask second"; "Two kinds of unknowns: Discoverable facts... Preferences/tradeoffs... Provide 2–4 mutually exclusive options + a recommended default. If unanswered, proceed with the recommended option and record it as an assumption"; the plan must be "decision complete"; the final plan goes in a `<proposed_plan>` block; "prefer a compact structure with 3-5 short sections, usually: Summary, Key Changes or Implementation Changes, Test Plan, and Assumptions"; "avoid naming more than 3 paths". — [codex-rs/collaboration-mode-templates/templates/plan.md](https://github.com/openai/codex/blob/ec746e0/codex-rs/collaboration-mode-templates/templates/plan.md)

**Google Gemini CLI (google-gemini/gemini-cli, commit d2d10b9, 2026-12-02)** [F for both docs]
- `ask_user` tool: 1–4 questions; `header` max 16 characters; `type` = `choice` | `text` | `yesno`; 2–4 options; `multiSelect` adds an "All the above" entry; `placeholder` for text. — [docs/tools/ask-user.md](https://github.com/google-gemini/gemini-cli/blob/d2d10b9/docs/tools/ask-user.md)
- Plan mode: Shift+Tab or `/plan [goal]`; the plan is a Markdown file in a plans directory; Ctrl+X opens it in an external editor to "Modify steps" or "Leave comments"; `/plan copy`. — [docs/cli/plan-mode.md](https://github.com/google-gemini/gemini-cli/blob/d2d10b9/docs/cli/plan-mode.md)

**GitHub Copilot CLI (github/docs, commit 6df4d01, 2026-12-03)** [S]
- Plan mode: Shift+Tab or `/plan`; it "Asks clarifying questions", "Saves the plan to `plan.md` in your session folder", and "Waits for your approval"; Ctrl+y edits the plan. Also `/fleet` (parallel subagents), `/review`, autopilot mode. — [content/copilot/how-tos/copilot-cli/cli-best-practices.md](https://github.com/github/docs/blob/6df4d01/content/copilot/how-tos/copilot-cli/cli-best-practices.md); [cli-command-reference.md](https://github.com/github/docs/blob/6df4d01/content/copilot/reference/copilot-cli-reference/cli-command-reference.md)

**Google Antigravity — unofficial source only** [unofficial]
- A leaked planning-mode prompt in a third-party repository (authenticity not verified; official docs at antigravity.google were unreachable) describes: modes PLANNING / EXECUTION / VERIFICATION set through a `task_boundary` call; three artifacts — `task.md` (checklist), `implementation_plan.md` (Goal Description; "User Review Required" with GitHub-style alerts; Proposed Changes grouped by component with [MODIFY]/[NEW]/[DELETE]; Verification Plan) and `walkthrough.md` ("Changes made / What was tested / Validation results. Embed screenshots and recordings to visually demonstrate UI changes and user flows"); a `notify_user` call with `PathsToReview`, a required `ConfidenceScore` + `ConfidenceJustification`, and `BlockedOnUser`; Markdown extras including diff blocks, mermaid, and a ` ````carousel ` block. — [x1xhlol/system-prompts-and-models-of-ai-tools `Google/Antigravity/planning-mode.txt` @162db92, 2026-10-12](https://github.com/x1xhlol/system-prompts-and-models-of-ai-tools/blob/162db92/Google/Antigravity/planning-mode.txt)

### Inferences
- (Inference) Three independent agents (Claude Code, Codex, Gemini CLI) settled on nearly the same question shape: up to 3–4 questions, 2–4 options, a short header (12–16 characters), a free-text escape added by the client, and the recommended option first with a "(Recommended)" suffix (Claude Code and Codex). seokit's "max 3 options + recommendation" rule is in line with that shared shape.
- (Inference) Codex's split of unknowns is directly usable as a skill rule: facts the agent can discover must not be asked; only preferences/tradeoffs go to the human, each with a recommended default that is recorded as an assumption if unanswered. This matches mattpocock's "Finding facts is your job, never the user's".
- (Inference) Codex's plan shape (3–5 short sections, at most 3 file paths named, an explicit Assumptions section) is the only published length/structure guidance found for agent plans; it is a reasonable starting template for a seokit plan summary. This is an analogy, not evidence that the shape improves understanding.
- (Inference) If the unofficial Antigravity prompt is accurate, its `walkthrough.md` (what changed / what was tested / results, with screenshots) and its "User Review Required" block are the same two ideas seokit handles with HANDOFF.md and decision records. Because the source is unverified, this should not be cited as a product fact.

### Gaps
- **Could not verify (official docs host blocked; WebSearch budget exhausted):** Cursor (plan mode, Ask mode, parallel agents / best-of-N, Bugbot); Devin (confidence signals, Devin Wiki / DeepWiki, Ask Devin); Windsurf; Google Jules; Antigravity official docs (artifact commenting, browser recordings); OpenAI Codex cloud best-of-N (nothing found in the open-source repository); Kiro current docs; v0, Lovable, Bolt, Figma Make; Replit Agent; Traycer; Conductor. None of these is described in these notes beyond the unofficial Antigravity bullet. To verify, allow `cursor.com`, `antigravity.google`, `developers.openai.com`, `kiro.dev`, `docs.devin.ai` (and the vendors' doc hosts for the UI builders) in the session's network settings.
- A leaked Kiro spec prompt exists in the same third-party repository (approval gates through `userInput` reasons such as `spec-requirements-review`); it belongs to the phase-gate topic excluded from this research and was not analysed.
- Copilot coverage is section-level only; Copilot coding agent / Spaces / PR summaries were seen only as snippets and are not described here as verified.
- The Codex and Gemini CLI tools were read from source and docs in the repositories; their behaviour was not run.

## 12. Which mechanisms fit a dependency-free Claude Code plugin, and at what cost? (summary table)

### Takeaway
Most of the useful mechanisms are prompt-level patterns or built-in tools that a plugin can adopt with only Markdown and small Node scripts; the expensive ones are the parallel-variant machinery, mods, and anything that depends on artifacts or a specific surface.

### Cited Findings
- Every row of the table below rests on the cited findings in sections 1–11; the "Source section" column points to them. The table adds no new facts. The official feature pages behind the rows are: [Tools reference](https://code.claude.com/docs/en/tools-reference), [Hooks](https://code.claude.com/docs/en/hooks), [Skills](https://code.claude.com/docs/en/skills), [Subagents](https://code.claude.com/docs/en/sub-agents), [Output styles](https://code.claude.com/docs/en/output-styles), [Artifacts](https://code.claude.com/docs/en/artifacts), [Workflows](https://code.claude.com/docs/en/workflows), [Worktrees](https://code.claude.com/docs/en/worktrees), [Checkpointing](https://code.claude.com/docs/en/checkpointing), [Mods](https://code.claude.com/docs/en/plugins/mods/overview), [Plugin evals](https://code.claude.com/docs/en/plugin-evals).

### Inferences
The effort ratings and "main limitation" wording are my assessment for a plugin that must stay dependency-free (Markdown skills, one SessionStart hook, Node scripts without packages). They are inferences, not sourced ratings.

| Mechanism | Job | Effort to adopt | Main limitation | Source section |
|---|---|---|---|---|
| `AskUserQuestion` with recommended option first, outcome + reversal cost in `description` | 1 | Low | 2–4 options, 12-char header, no default field; not callable from subagents/forked skills; Claude skips it unless the skill demands it (v2.1.154) | 1 |
| AskUserQuestion option `preview` (Markdown mockup per option) | 1 | Low–Medium | CLI schema undocumented; confirmed only in terminal and VS Code | 1 |
| "Open question first, options second" + capture the user's own sentence (superpowers) | 1 | Low | Slower; relies on the model following the instruction | 10 |
| Batched questions, each with a recommended answer; "yes" accepts (grilling) | 1 | Low | Many questions at once can overload; plain text, no dialog | 10 |
| Facts vs. preferences split; unanswered → recommended default recorded as assumption (Codex plan template) | 1 | Low | Borrowed from another agent's prompt; no outcome data | 11 |
| Parallel architect subagents → comparison → recommendation → ask (feature-dev) | 1 | Medium | Token cost multiplies; options are descriptions, not running software | 3 |
| UI variants on one route behind `?variant=` + floating switcher (mattpocock prototype) | 1 | Medium | Framework-specific throwaway code; must be removed/hidden before the demo | 3 |
| Logic prototype as one self-contained HTML file (state machine with domain labels) | 1, 2 | Medium | Only suits logic that reduces to a pure reducer | 3 |
| Worktree-isolated subagents / `/subtask` forks for N variants | 1 | High | Dependency install and dev server per worktree; token cost; no built-in gallery or picker | 3 |
| Dynamic workflow (`workflows/` in plugin) to generate candidates | 1 | High | No mid-run user input; not available to subagents; must be enabled on Pro | 3 |
| `/rewind` checkpoints to try alternatives | 1 | Low | Sequential only (never side by side); Bash and subagent edits not restored | 3 |
| Static local HTML comparison page with "copy choice as prompt" (playground pattern) | 1, 2 | Low–Medium | Return path is manual copy-paste; needs a browser on the same machine | 4 |
| Dependency-free local Node server with click log (superpowers visual companion) | 1 | Medium | A background process to start/stop; local machine only; 2–4 options per screen | 4 |
| Claude Code artifact (comparison page, Design canvas, Whiteboard) with comments back to session | 1, 2 | Low (when available) | Needs paid plan + claude.ai login + Anthropic API; off in SDK/`-p`; strict CSP; cannot be assumed by a plugin | 4 |
| Desktop preview via `.claude/launch.json` (multiple configurations) | 1 | Low | Desktop app only | 3, 4 |
| Mod (custom pane / question decoration) | 1, 2 | High | JS module, not sandboxed; no drawing in `-p`; not in every cloud session; newer than v2.1.287 | 4 |
| Plan mode + `plansDirectory` + Ctrl+G edit / VS Code inline comments | 2 | Low | One plan, approve/reject only; inline comments confirmed for VS Code only | 2 |
| `ExitPlanMode` / PermissionRequest hook to check or reroute the plan | 2 | Medium | Only fires when plan mode is used; Plannotator-style UI needs a binary | 2, 8 |
| Explanatory-style "Insight" blocks via existing SessionStart hook or plugin output style | 2 | Low | Longer replies; instructions not guarantees; no effect data; does not reach subagents | 5 |
| Learning-style "human writes the key 5–10 lines" hand-off | 2 | Low | Slows a 1–5 day demo; designed for code, not for plans | 5 |
| Fresh-context cold reader subagent (restate "what I would build" + questions + ready/not ready) | 2 | Low | Tests the document, not the human's understanding; still loads CLAUDE.md unless `omitClaudeMd` | 7 |
| Reader testing with 5–10 pre-written reader questions (doc-coauthoring) | 2 | Low–Medium | One subagent call per question; question quality depends on the author | 7 |
| 200–300 word play-back + "what did I get wrong or leave out?" | 2 | Low | Human may approve without reading | 10 |
| Re-pitch in Simplified Technical English with the project glossary (`wait-what`) | 2 | Low | Needs a maintained glossary | 10 |
| Block-by-block walkthrough with four-way check (understood / need more / disagree / stop) | 2 | Low–Medium | Takes the human's time; BMAD's version needs `uv`, Charrette's is prompt-only | 1, 10 |
| Human-is-questioned check, answers graded solid/vague/wrong/inherited (`whiteboard-defense`) | 2 | Medium | Highest burden on the human; no outcome data | 10 |
| One "you should know" item from a side agent (built-in mod, or imitated in a skill) | 2 | Low (built-in, opt-in) / Medium (imitation) | Built-in is off by default and its note is hidden from the main agent | 6 |
| `/btw` side question, `/diff` per-turn panel, `/recap` | 2 | Low (nothing to build) | Explain code/conversation, not plan documents; surface-dependent | 6 |
| Cross-document consistency report (Spec Kit `/analyze`, OpenSpec `/opsx:verify` style) as a Node script | 2 | Medium | Finds gaps for the agent; does not itself build human understanding | 10 |
| Fixed reading order + two-minute checklist for the human reviewer (OpenSpec) | 2 | Low | A convention only; nothing enforces it | 10 |
| Stop / PostToolUse command hook that checks a decision record's required fields | 1, 2 | Medium | Checks form, not truth; Stop blocks capped at 8 consecutive continuations | 8 |
| Prompt-type Stop hook ("was a customer-visible decision made without asking?") | 1 | Medium | Extra model call per stop; reliability unknown | 8 |
| `claude plugin eval` cases (tool-called AskUserQuestion; regex on decision record) | 1, 2 | Medium | Needs v2.1.269+; simulating the human's answer not confirmed | 9 |

- (Inference) Lowest-effort additions that fit seokit's current shape: (1) express the existing decision rule through AskUserQuestion fields with the recommended option first; (2) add the "user's own sentence before options" step; (3) give the cold reader the three-part output (what I would build / questions / ready or not); (4) add a 200–300 word play-back or a block walkthrough keyed to rule IDs before sign-off.

### Gaps
- Effort ratings are not validated by building anything; no prototype was made in this research.
- No source was found that compares these mechanisms against each other on choice quality or comprehension. Selection between them rests on fit and cost, not on measured effect.
- All gaps listed in sections 1–11 apply, most importantly: closed-product features (Cursor, Devin, Windsurf, Antigravity, Kiro, Jules, Codex cloud, v0/Lovable/Bolt/Figma Make, Replit, Traycer, Conductor) were not verifiable from this session.
