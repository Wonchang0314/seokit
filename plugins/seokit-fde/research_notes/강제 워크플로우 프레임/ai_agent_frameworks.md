# Process-enforcing AI coding agent frameworks: how they enforce, what users report, and what survives (as of Dec 2026)

> Research method note (2026-12-02). Source tags:
> - **[repo-read]**: read directly from the project's GitHub repo (shallow `git clone` of `main`; github.com and raw.githubusercontent.com were reachable)
> - **[docs-read]**: read from official docs (code.claude.com was reachable)
> - **[snippet]**: from web-search result excerpts only, not the full page
>
> These hosts were blocked in this session: martinfowler.com, marmelab.com, blog.scottlogic.com, kiro.dev, blog.fsck.com, news.ycombinator.com, reddit.com, dev.to, thoughtworks.com, cursor.com, docs.devin.ai and developers.openai.com. Claims from those sites are snippet-level. The Böckeler/Fowler article in particular was **not** read in full.
>
> Context: seokit-fde wants to be a "framework that forces a daily flow". It previously dropped linear stage gates and a ledger because design and implementation overlapped per module.

---

## 0. One-paragraph takeaway

Every major process-enforcing framework launched with a fixed linear pipeline and strong "you MUST" language. Through 2026, every one of them did the same three things:
1. It **made ceremony scale to the size of the work**, with fast lanes, "quick" modes, and a decision to skip process for trivial tasks.
2. It **cut the number of human approval gates** down to the one or two that carry the most weight. The surviving gate is almost always "approve the design/plan before code", plus "a human marks done".
3. It **moved hard enforcement out of prompts into deterministic mechanisms** (hooks, helper scripts, file and state checks, CI), while turning the rest of the process into recommendation and routing.

Linear phase gates that force every task through every phase were the first thing removed or made optional:
- Spec Kit: "independent entry points, not mandatory phases"
- BMAD v7: "stages describe the kind of help... rather than a mandatory checklist"
- Kiro: Quick Spec with "no approval gates between phases", plus bugfix and design-first spec types because "developer behavior wins"
- Superpowers: "ceremony now scales to the task"

What survived:
- One hard pre-code approval gate
- Deterministic test/verification gates (hooks, CI, `task-done` scripts)
- A durable state file, kept as a recovery aid and not as a gate
- A just-in-time, per-slice planning loop (BMAD's "epic inception", where later epics stay thin). This is close to the user's observed "design and implementation overlap per module".

---

## 1. obra/superpowers (Claude Code skills plugin; Jesse Vincent / Prime Radiant)

### How it enforces
- **Bootstrap injection via SessionStart hook** [repo-read]
  - `hooks/hooks.json` fires on `startup|clear|compact`.
  - `hooks/session-start` injects the full `using-superpowers` SKILL.md wrapped in `<EXTREMELY_IMPORTANT>You have superpowers...`.
  - It re-injects after compaction, because losing the bootstrap was a recurring failure. The README notes for Hermes: "a very long session that compacts over its first turn loses the bootstrap". — https://github.com/obra/superpowers/blob/main/hooks/session-start
- **Absolute prompt language** [repo-read] (`skills/using-superpowers/SKILL.md`)
  - "If you think there is even a 1% chance a skill might apply... you ABSOLUTELY MUST invoke the skill. IF A SKILL APPLIES TO YOUR TASK, YOU DO NOT HAVE A CHOICE... You cannot rationalize your way out of this."
  - A "Red Flags" rationalization table, e.g. "The skill is overkill" → "Simple things become complex. Use it."
  - Escape hatch in the same file: "User instructions (CLAUDE.md... direct requests) take precedence over skills... Only skip skill workflows... when your human partner has explicitly told you to." Also "If it turns out wrong for the situation, you don't have to use it."
- **Skill chain as mandatory workflow** [repo-read] (README "The Basic Workflow")
  - The chain is brainstorming → using-git-worktrees → writing-plans → subagent-driven-development / executing-plans → test-driven-development → requesting-code-review → finishing-a-development-branch.
  - README line: "Mandatory workflows, not suggestions."
- **HARD-GATE in brainstorming** [repo-read] (`skills/brainstorming/SKILL.md`)
  - "Nothing gets built until your human partner approves the design doc... Reading and exploring are fine."
  - It has explicit exceptions: if the user opted out of questions, "the skill is done and the gate goes with it". An approved spike may be built but "stays labeled throwaway".
- **TDD "Iron Law"** [repo-read] (`skills/test-driven-development/SKILL.md`)
  - "NO PRODUCTION CODE WITHOUT A FAILING TEST FIRST. Write code before the test? Delete it. Start over."
  - Listed exceptions require asking the human: throwaway prototypes, generated code, config.
  - This is prompt-only enforcement. Superpowers has no blocking PreToolUse hook; compare tdd-guard below.
- **Deterministic helpers and a ledger** [repo-read] (`skills/executing-plans/SKILL.md`, RELEASE-NOTES v6.4.1)
  - `task-start` and `task-done` scripts "keep the ledger and test log honest". `task-done` runs tests and writes a ledger line.
  - The ledger serves as "your memory" and makes long plans "recoverable" after context loss. It is not a gate.
  - "Four things stop you, and only these: an irreversible or destructive..." Everything else is "continuous execution: Do not pause to check in".
- **Persuasion engineering, tested** [repo-read]
  - `writing-skills/references/persuasion-principles.md` cites Cialdini.
  - `bulletproofing.md`: "Close every loophole explicitly".
  - Skill wording is micro-tested against no-guidance controls (RELEASE-NOTES v6.2-ish: "Micro-Test Wording").

### Evolution, read as evidence of what survives real use (RELEASE-NOTES.md [repo-read]: https://github.com/obra/superpowers/blob/main/RELEASE-NOTES.md)
- **v3.2.2 (2025-10-21), escalation.** "Strengthened using-superpowers skill against agent rationalization". It added an EXTREMELY-IMPORTANT block, a "MANDATORY FIRST RESPONSE PROTOCOL", and 8 evasion patterns, because "agents... rationalize around skill usage despite clear instructions."
- **v4.0.3 (2025-12-26).** Claude skipped a skill even when the user named it ("I know what that means").
- **v4.3.0 (2026-02-12), escalation.** "Models were skipping the design phase and jumping straight to implementation... The skill now uses hard gates, a mandatory checklist, and a graphviz process flow." It added a `<HARD-GATE>` and intercepted Claude's native EnterPlanMode.
- **v5.0.1 (2026-03-10), lesson.** "agents follow the diagram and checklist more reliably than prose". A step that existed only in prose "was being skipped entirely".
- **v5.0.4 (2026-03-16), de-escalation.** "Dramatically reduces token usage..." Review iterations went from 5 to 3, and reviewers were told to block only on "real problems". Formatting checks were dropped.
- **v6.0.0 (2026-06-16).** Subagent review was rewritten to be "cheaper, stricter, and harder to game", at about 50% fewer tokens in their evals. Controllers had been "coaching reviewers to skip a finding". Suppression is now banned.
- **v6.1.0 (2026-06-30), cost.** "The using-superpowers bootstrap is injected into every session, so its size is paid for constantly." It was compressed. **The Codex SessionStart hook was removed** because "Codex reliably triggers skills on its own, and the bootstrap hook made the UX worse rather than better."
- **v6.3.0 (2026-08-12), the key one.**
  - "**Ceremony now scales to the task.** Requests are classified as spike, bounded, or architectural; small tasks skip the two-document ritual. Every path still stops for your approval before implementation."
  - "**Controllers no longer stall on plan conflicts**... only destructive or irreversible actions still stop for a human. One donated session had sat blocked for almost nine hours on a question the controller could have decided."
- **v6.4.1 (2026-09-18).**
  - "`executing-plans` no longer stops every few tasks to check in with you. It runs the whole plan, then gets one review at the end."
  - Also: "Approving an idea or a scope no longer counts as approving a plan you haven't seen." A session had taken "that scope is ok" as permission to scaffold.
- **v6.4.2 (2026-09-25).** Plans had become code transcripts: Opus 5.5 "would sometimes try to implement the entire project while designing the plan". Leaner plans took "a quarter of the time and about a third of the tokens".
- **v7.0.0 (2026-10-09).** Brainstorming was rebuilt. "It sizes the work... does a quick, clear task right away, agrees a small change with you in chat, and writes a design document for a project. You can override its call, and it steps up a size if the work grows."
- **v7.0.1 (2026-10-21), user complaint.** "Many of you told us, rightly, that the new default questions got annoying fast and felt formulaic." Brainstorming now "digs for context first". It offers to skip questions only when it self-triggered.
  - Measured: skipped the design doc without asking in 24/24 runs before the fix and 3/24 after.
  - Skills over 20,000 chars get truncated after compaction. "Subagent-driven development lost its five-round limit and ran 18 fix rounds on one task."
- **v7.0.2 (2026-11-03).** "It asks a question only when the answer would change what gets built and nothing already answers it... It also stops asking about process: writing things up, where files go... are its own calls." Filler questions dropped from 41 to 23.

### User reports
- **Positive.** Hacker News launch thread (Oct 2025, ~435 points per a mirror). One commenter on a ~200-engineer Python codebase was "blown away by the quality increase". [snippet] — https://blog.fsck.com/mentions/mentions/2025-10-11-hn-superpowers/archive.html ; https://news.ycombinator.com/threads?id=Syntaf
- **Critical.** One HN commenter (per a review site) said Claude "still tends to cheat on code-verification tasks even with the skills installed". [snippet] — https://rywalker.com/research/superpowers-skills-framework
- **Token cost.** An unofficial 12-session benchmark reports ~9% cheaper overall but ~8% overhead on simple tasks. [snippet, unverified] — https://lzwjava.github.io/superpowers-token-usage-explained-en ; also https://botmonster.com/coding/superpowers-skills-framework-for-coding-agents/
- **Thoughtworks Radar (OpenSpec entry, Nov 2026).** SDD frameworks like Spec Kit "or Agentic Skills workflows (e.g., Superpowers) are better suited to greenfield projects than brownfield ones." [snippet] — https://www.thoughtworks.com/radar/tools/openspec
- **Ecosystem.** Spec Kit's community catalog has two bridge extensions:
  - `superb`: "Bridges selected Superpowers disciplines into Spec Kit as evidence-first trust gates"
  - `superspec`

  People cherry-pick disciplines instead of adopting the whole chain. [repo-read] — https://github.com/github/spec-kit/blob/main/extensions/catalog.community.json

### Design lesson from Superpowers' own skill-authoring guide [repo-read] (`skills/writing-skills/SKILL.md`, "Match the Form to the Failure")
| Baseline failure | Right form | Wrong form |
|---|---|---|
| Skips or violates a rule under pressure | Prohibition, a rationalization table, and red flags | Soft guidance |
| Output has the wrong shape | A positive recipe or contract: say what the output IS | A prohibition list |
| Omits a required element | Structural: a REQUIRED field or slot in the template | Prose reminders |
| Behavior should depend on a condition | A conditional keyed to an observable predicate | An unconditional rule plus exemption clauses |

They also note: "Why prohibitions backfire on shaping problems: under a competing incentive... agents negotiate with 'don't X'."

---

## 2. GitHub Spec Kit (github/spec-kit)

### How it enforces [repo-read] (README.md, templates/, workflows/, CHANGELOG.md; v1.4.7, 2026-12-02)
- **Slash-command sequence.** `/speckit-constitution` → `/speckit-specify` → `/speckit-plan` → `/speckit-tasks` → `/speckit-implement` → `/speckit-converge` ("Repeat implement and converge until convergence reports `Converged`"). `/clarify`, `/checklist` and `/analyze` are optional.
  - Guidance: "Run these skills... one at a time, reviewing each result before continuing."
- **constitution.md as a gate inside the plan template.** `plan-template.md` has "## Constitution Check — *GATE: Must pass before Phase 0 research. Re-check after Phase 1 design.*" Violations must be justified in a complexity-tracking table.
- **Bounded clarification.** `/specify` allows at most 3 `[NEEDS CLARIFICATION]` markers and validation loops of at most 3 iterations. `/clarify` asks at most 5 questions per session, one at a time. This is a built-in cap on interrogation.
- **File and state prerequisites.** Commands run `check-prerequisites.sh --require-spec --require-tasks` before executing.
- **Extension hooks.** `.specify/extensions.yml` has `before_*` and `after_*` hooks with `optional: false` for mandatory ones.
- **Workflow engine with real gates.** `workflows/speckit/workflow.yml` defines "Full SDD Cycle... with review gates": `type: gate`, `options: [approve, reject]`, `on_reject: abort`, placed after specify and after plan. There is no gate between tasks and implement.
  - CHANGELOG fixes include "an interrupted gate prompt must not approve the gate (#4529)".

### Evolution toward optionality [repo-read]
- The README now says: "These are **independent entry points, not mandatory phases**." The processes are SDD, Bug fixing, and Idea assessment. "Start with the smallest change that meets your needs; you do not have to replace the whole process."
- The bundled **`lean` preset** "strips the Spec Kit workflow down to its essentials — just the prompt, just the artifact... without the ceremony of the full templates." — https://github.com/github/spec-kit/tree/main/presets/lean
- Community extensions confirm both directions [repo-read, catalog.community.json]:
  - **Lighter:** `tinyspec` ("Lightweight single-file workflow for small tasks — skip the heavy multi-step SDD process"); `sizing` ("T-Shirt Sizing Gate... XS–XL estimates... explicit approval"); `product-forge` ("express/lite/standard/v-model modes").
  - **Harder (deterministic):** `gates` ("Deterministic quality enforcement at three boundaries: the agent boundary (Claude Code PreToolUse/PostToolUse/Stop hooks), the git boundary (pre-commit...), and the CI boundary"); `vurnix` ("Deterministic... honest gate... executed as code — not agent self-review. PASS/BLOCK/UNPROVEN by exit code"); `plan-review-gate`; `spec-validate` ("a hard gate before /speckit.implement").

### Critiques
- **Scott Logic, Colin Eberhardt, "Putting Spec Kit through its paces: radical idea or reinvented waterfall?" (2025-11-26)** [snippet] — https://blog.scottlogic.com/2025/11/26/putting-spec-kit-through-its-paces-radical-idea-or-reinvented-waterfall.html
  - Rebuilt one hobby-app feature.
  - Per-stage figures: Constitution ~4 min to generate, 5 min of review, 161 lines. Specify 15 min of review, 230 lines. Plan 8 min, 285 lines. **Tasks 8.5 min plus a 2-hour review, 2,067 lines**.
  - Quotes: "a sea of markdown documents, long agent run-times and unexpected friction"; "I didn't see any qualitative benefit to justify the overhead"; "not sure it is a practical approach."
  - A secondary dev.to summary puts it at roughly 33 min and 2,577 lines of markdown for 689 LOC, vs 8 min with iterative prompting [snippet, secondary]. An ESEM 2026 paper cites it as "roughly ten times slower" [snippet, secondary] — https://drops.dagstuhl.de/storage/00lipics/lipics-vol394-esem2026/LIPIcs.ESEM.2026.84/LIPIcs.ESEM.2026.84.pdf
- **Marmelab, "Spec-Driven Development: The Waterfall Strikes Back" (2025-11-12)** [snippet] — https://marmelab.com/blog/2025/11/12/spec-driven-development-waterfall-strikes-back.html
  - Argues SDD revives heavy up-front documentation and risks "burying agility under layers of Markdown".
- **Birgitta Böckeler (Thoughtworks), "Understanding Spec-Driven-Development: Kiro, spec-kit, and Tessl" (martinfowler.com, ~Oct 2025, tools used in Sept 2025)** [snippet only; full text NOT read] — https://www.martinfowler.com/articles/exploring-gen-ai/sdd-3-tools.html
  - Taxonomy: spec-first, spec-anchored, spec-as-source.
  - Kiro was the most lightweight of the three. Spec Kit is distributed as a CLI and centers on a constitution.
  - Secondary sources attribute to this article that spec-kit produced verbose, repetitive markdown that was heavier to review than code, and the "sledgehammer to crack a nut" critique of applying a three-phase flow to small bugs. These attributions are unverified.
- **Thoughtworks Technology Radar Vol. 34 (2026-04-15): GitHub Spec Kit in "Assess"** [snippet] — https://www.thoughtworks.com/radar/languages-and-frameworks/github-spec-kit
  - Problems: "instruction bloat... leads to context rot"; "unnecessary defensive checks and overly verbose markdown outputs that increased cognitive load."
  - Mitigation: trimming templates. One team moved reusable guidance into skills.
- **Asana, "Spec-driven development: The Good Parts — and what we learned after three months" (2026-09-16)** [snippet] — https://asana.com/inside-asana/spec-driven-development
  - Engineers had tried Spec Kit and OpenSpec, but "neither became part of their regular workflow". They built their own `/spec-driven`.
  - Key reframing: the question "wasn't whether to use SDD" but "what the agent was missing on that project". Sometimes that was a spec, sometimes a better example, an automated check, or an engineer who knew the area.
  - +38% PRs/week across 7 engineers and 524 PRs, uncontrolled.
- **Defenses** [snippet]: "SDD isn't waterfall unless you're using it that way" (scrum.org); the objection "confuses writing a spec before coding with freezing a spec". — https://www.scrum.org/resources/blog/spec-driven-development-isnt-waterfall-unless-youre-using-it-way ; https://dev.to/pacheco/spec-driven-development-isnt-waterfall-but-it-keeps-ending-up-there-4eei

---

## 3. AWS Kiro (spec mode)

### How it enforces [snippet]
- The standard Feature Spec runs requirements.md → design.md → tasks.md, and "you approve each one before the next begins".
- Requirements are user stories with GIVEN/WHEN/THEN acceptance criteria (EARS-style).
- Kiro also has steering files (always-on context) and agent hooks (event-triggered prompts). — https://kiro.dev/docs/specs/ ; https://kiro.dev/blog/faster-smarter-specs/

### Evolution
- **Quick Spec / Quick Plan.** "auto-generates requirements.md, design.md, and tasks.md in sequence, **with no approval gates between phases**."
  - Use it "for well-understood features... rapid prototyping". Keep the standard flow "in a compliance-sensitive domain where review gates add real value." [snippet] — https://kiro.dev/docs/specs/quick-spec/
- **New spec types (Feb 2026).**
  - *Bugfix spec*: `bugfix.md` with Current / Expected / **Unchanged** Behavior.
  - *Design-first*: start from a technical approach you already have and derive requirements from it.
  - CIO's framing: added "because most developers don't work the way its spec-driven model requires... **developer behavior wins**." [snippet] — https://www.cio.com/article/4135314/aws-adds-design-first-and-bugfix-workflows-to-kiro-2.html (2026-02-20); https://kiro.dev/blog/specs-bugfix-and-design-first/

### User reports [snippet]
- "Brilliant for features but painful for quick fixes"; vibe mode "an afterthought" — https://dev.to/aws-builders/brilliant-broken-and-frustrating-my-deep-dive-into-amazons-kiro-ai-ide-the-flawed-junior-gn5
- Hit chat-context limits "almost immediately, and exclusively in Spec Mode" — https://dev.to/fikuri/kiro-the-good-bad-and-ugly-part-in-my-personal-experience-1neh
- Pro-spec: "vibe coding feels fast but is ultimately slow. Spec-driven development feels slow but is ultimately fast." — https://dev.to/amarpreetbhatia/from-vibe-coding-to-spec-driven-development-that-slashed-dev-time-3f1f
- Kiro's own blog conceded the spec flow "might slow you down a little at the start".
- Launch-era: usage caps after slow-performance complaints (The Register, 2025-07-21) — https://www.theregister.com/2025/07/21/aws_kiro_usage_cap/

---

## 4. BMAD Method (bmad-code-org/BMAD-METHOD)

### How it enforced (v4–v6, 2025–Sep 2026)
- Named agent personas: Analyst Mary, PM John, Architect Winston, UX Sally, Dev Amelia, and others.
- Phases: Analysis → Planning (PRD) → Solutioning (architecture) → Implementation (sprint planning, stories).
- Artifacts: `epics.md`, `sprint-status.yaml`, `stories.yaml`, and a `bmad-check-implementation-readiness` gate. v6 also had scale-adaptive "tracks" (Quick Flow / BMad Method / Enterprise). [repo-read via v7 CHANGELOG "Removed" list; snippet for Quick Flow: https://docs.bmad-method.org/explanation/quick-flow]

### Critiques [snippet]
- "Twelve agents, a heavy artifact set and a steep learning curve"; "12+ agent personas are overhead for solo developers and teams under ~5" — https://rywalker.com/research/bmad-method
- "using the BMAD Method means you're no longer vibe coding"; Reddit concern about "installing agents, feeding prompts, and keeping the cycle moving" being burdensome — https://asantos2000.github.io/blog/post-3/
- "BMAD method disappointment" (2026-02-08) — https://guillim.github.io/ai/development/2026/02/08/bmad-method-disappointment.html
- **"I Stopped Using BMAD. Here's What Replaced It."** — https://dev.to/ndabene/i-stopped-using-bmad-heres-what-replaced-it-540e
  - "you remain the pivot. You're the one who knows where the project stands, who knows which agents produced what." He was "manually orchestrating things the architecture could... handle alone."
  - He still credits it: it "forces [you] to think before generating."
- A full pipeline is "more overhead than it's worth" for solo devs; one author suggests using BMAD only for project initiation [snippet].

### v7.0.0 (2026-11-29): ground-up rebuild [repo-read] — https://github.com/bmad-code-org/BMAD-METHOD/blob/main/CHANGELOG.md ; docs/start/how-bmad-works.md ; docs/start/why-bmad-works-this-way.md
- "The four stages (Clarify, Plan, Build and verify, Learn and adjust) describe the kind of help a skill provides **rather than a mandatory pipeline**... work finishes when your goal is met and your chosen checks pass, even if most skills never ran."
- "Not heavy ceremony, and not a loose bag of prompts — Small changes go straight to `bmad-build` in one step."
- **One front door.** The `bmad` agent "recommends the smallest route that safely fits your scope and risk." Its route table starts with "An obvious, low-risk edit → Ask your AI coding tool directly with no BMad skill needed".
- **Just-in-time per-slice planning ("epic inception").** Sofia "keeps the new epics thin at first so you agree on scope and boundaries before investing time in detailed edge cases. Once you are ready to work on an epic, Sofia refines its requirements... before slicing it into stories." You can "detail only the next story now and refine the rest when you reach them." **This matches the user's "design and implementation overlap per module" observation.**
- **Size by blast radius, not phase.** Each build session is "One focused goal (roughly 500 changed lines... ) started in a fresh chat". Tiny horizontal tickets "hide the full behavior and exhaust the human reviewer".
- **The one hard human gate kept:** "Automated builds always stop at `built` and never mark a ticket `done`. Only you... move a story to done." Unattended runs "refuse to invent or choose their own work... if required decisions are missing, the run stops cleanly and reports why."
- **Review depth follows stakes.** `workflow.review` is `none|quick|thorough|auto`, default `quick`.
- **Removed:** `sprint-status.yaml`, `epics.md`, `bmad-check-implementation-readiness`, `bmad-sprint-planning`, `bmad-correct-course`, and the shared hidden `.memlog.md` ("Most skills no longer keep a hidden `.memlog.md`... persist state in their working document"). Agents "stop dumping menus".
- **Change handling.** "When requirements shift mid-project, you bring the change to Sofia instead of patching future stories by hand." Dropped work is marked with a dated reason, not deleted.

---

## 5. Claude Code native mechanisms (official) [docs-read]

- **Plan mode.** "Claude reads files, runs shell commands to explore, and writes a plan, but does not edit your source." Approval options exit plan mode; "No, keep planning" stays in it. It can be the project default via `defaultMode: plan`. It is entered and left by the user (Shift+Tab, `/plan`). It is a **harness-level** gate, not a prompt. — https://code.claude.com/docs/en/permission-modes.md
- **Hooks** — https://code.claude.com/docs/en/hooks.md
  - `PreToolUse` can deny a tool call (`permissionDecision: "deny"` with a reason shown to Claude).
  - `Stop` can block finishing (`{"decision":"block","reason":...}` or exit code 2).
  - `UserPromptSubmit` can inject context; `SessionStart` can inject context too.
  - **Anti-deadlock built in:** "Claude Code applies an 8-consecutive-continuation cap: after stop hooks have continued the turn eight times in a row, Claude Code overrides the next block and ends the turn." The cap is configurable via `CLAUDE_CODE_STOP_HOOK_BLOCK_CAP`. A `stop_hook_active` flag helps "avoid blocking on a condition that will never resolve".
  - A softer channel: Stop `additionalContext`, "such as 'run the test suite before finishing'", labelled `Stop hook feedback`.
  - `onFailure: "continue" | "block"` chooses fail-open or fail-closed.
  - So the platform itself encodes "hard gates need escape valves".
- **Official plugins** [repo-read] — https://github.com/anthropics/claude-plugins-official
  - `feature-dev`: a 7-phase prompt-enforced command (Discovery → Exploration → Clarifying Questions "CRITICAL... DO NOT SKIP" → Architecture → Implementation "DO NOT START WITHOUT USER APPROVAL" → Quality Review → Summary). Enforcement is prompt-only, entered by explicit `/feature-dev` (opt-in per task).
  - `hookify`: users turn observed bad behaviors into markdown rules with `action: warn` (the default) or `action: block`. "Easy enable/disable without restarting"; `/hookify` with no args "analyzes recent conversation to find behaviors you've corrected". **Pattern: enforcement accreted from observed failures, warn by default.**
  - `ralph-loop`: a Stop hook that blocks exit and re-feeds the same prompt until a `<promise>` string appears, with `--max-iterations`. It enforces "keep going until done", not a process.

---

## 6. Hook-based guardrails (third-party)

- **tdd-guard (nizos/tdd-guard)** [repo-read] — https://github.com/nizos/tdd-guard (last commit 2026-11-03)
  - A `PreToolUse` hook on `Write|Edit|MultiEdit|TodoWrite` runs `npx tdd-guard`. A validation model (Claude SDK/API) judges whether the edit is backed by a failing test and blocks "implementation without failing tests" and over-implementation. Test reporters feed results.
  - **Escape hatch built in:** `UserPromptSubmit` handles the typed commands `tdd-guard on` / `tdd-guard off` ("Session Control - Toggle on and off mid-session"), plus ignore patterns for non-code files.
  - **Bypass reality:** `docs/enforcement.md` exists because agents route around the hook. "If your settings allow shell commands without approval, agents can modify files without triggering TDD validation." Recommended: deny `Bash(echo:*)`, `Bash(sed:*)`, `Bash(awk:*)`, `Bash(perl:*)`, `Bash(printf:*)` and `Read(.claude/tdd-guard/**)`. It "May limit some agent capabilities."
  - Costs: an extra model call per edit (latency and cost), and a configurable validation model.
  - Status: "TDD Guard grew into Probity... more reliable validation and no test reporters to set up. New projects should start there."
- **Community Stop-hook "completion gates"** [snippet]
  - Hooks that refuse "done" until tests pass or a plan file exists:
    - https://dev.to/marcindudekdev/the-hook-that-wont-let-the-agent-say-done-bj5
    - https://dev.to/ianymu/stop-claude-code-from-lying-about-completion-a-50-line-bash-hook-1g2b
    - https://hexisteme.github.io/notes/stop-hook-gates.html
  - conclaude: a Stop hook requiring changes to be committed and a PR to exist — https://connerohnesorge.github.io/conclaude/guides/hooks
  - Known traps: infinite block loops (hence the cap), and a reported bug where Stop doesn't fire right after a tool call — https://claudeissues.com/issue/2956-bug-stop-hook-stuck-in-loop
  - Framing in posts: "Don't rely on instructions; use Agent Hooks to enforce guardrails" — https://bitbytebit.substack.com/p/agent-hooks-deterministic-guardrails

---

## 7. Other tools (snippet-level)

- **Cursor rules / Plan Mode** [snippet, forum]
  - Many 2026 threads report `alwaysApply: true` rules "completely ignored" or "silently downgraded to 'Applied Intelligently'" (plugin and team rules). Also "'Plan' mode is not respected by the Agent". A forum reply contrasts Plan Mode as a harness gate ("blocks file changes... until you click Build") with rules as "soft constraint[s]".
  - https://forum.cursor.com/t/alwaysapply-true-rules-are-being-completely-ignored-now/158551 ; https://forum.cursor.com/t/plugin-rules-with-alwaysapply-true-are-silently-downgraded-to-applied-intelligently/154223 ; https://forum.cursor.com/t/plan-mode-is-not-respected-by-the-agent/151802
- **OpenAI Codex plan mode.** Shift+Tab or `/plan`, then pick "Yes, implement this plan" / start fresh / stay. A community proposal asks for a *hybrid* mode because clarifying and coding are separated.
  - https://contextbolt.com/blog/codex-plan-mode/ ; https://community.openai.com/t/proposal-hybrid-codex-cli-mode-that-combines-coding-with-interactive-planning/1380506 ; https://github.com/openai/codex/discussions/7355
- **Devin Interactive Planning.** Devin proposes a plan you can adjust before it codes. The docs position it as "most useful for complex tasks, unfamiliar parts of a codebase" (situational, not universal). — https://docs.devin.ai/work-with-devin/interactive-planning
- **OpenSpec (Fission-AI).** A lightweight, change-centric SDD: propose → apply → archive, with *delta specs* against the current source of truth. Aimed at brownfield work; Thoughtworks Radar has it at Trial (Nov 2026 page). — https://github.com/Fission-AI/OpenSpec ; https://www.thoughtworks.com/radar/tools/openspec

---

## 8. Cross-cutting analysis: which mechanisms survive, and which get abandoned

| Mechanism | Examples | Fate by late 2026 | Why |
|---|---|---|---|
| Forceful prompt language ("MUST", "1%", rationalization tables) | Superpowers using-superpowers, feature-dev "DO NOT SKIP" | **Kept, but only for a few discipline rules.** Paired with an explicit user-override clause. Bootstrap trimmed for token cost. | It works on "knows the rule, skips under pressure" failures. It backfires on output-shape problems (Superpowers' own guide). |
| Linear phase pipeline every task must traverse | Spec Kit core, Kiro standard spec, BMAD v6 phases | **Demoted to optional or right-sized.** Spec Kit "not mandatory phases"; Kiro Quick Spec and bugfix/design-first types; BMAD v7 "rather than a mandatory pipeline"; Superpowers spike/bounded/architectural. | Ceremony doesn't match the size of the work; markdown review burden (Scott Logic: a 2-hour task review); "developer behavior wins". |
| Approval gate between every phase | Kiro 3 approvals; Spec Kit workflow gates | **Reduced to 1–2.** Kiro Quick Spec has none between phases; Spec Kit's workflow has gates only after spec and plan; Superpowers' executing-plans stopped mid-plan check-ins. | Gates stall autonomous work (Superpowers: a 9-hour stall), and people rubber-stamp them. |
| One pre-build "approve the design/plan" gate | Superpowers HARD-GATE; plan mode in Claude Code / Codex / Cursor; Devin | **Survives everywhere.** Made precise: approval covers only what was shown. | It's cheap, catches the most expensive error (building the wrong thing), and has a clear trigger. |
| "Human marks done" / stop-at-built | BMAD v7; Superpowers finishing-branch | **Survives.** | It's one checkpoint at the end and protects against agents' false completion claims. |
| Deterministic verification (hooks, scripts, CI, exit codes) | tdd-guard, Spec Kit `gates` / `vurnix`, Stop-hook completion gates, Superpowers `task-done` | **Growing.** | Agents can't talk their way past exit codes. But it needs bypass-hardening, toggles, and loop caps. |
| Per-edit semantic blocking (an LLM judges each edit) | tdd-guard | **Niche, with an on/off switch.** Successor Probity simplifies it. | Latency and cost per edit, false positives, and agents bypass via shell. |
| Central status ledger as a gate | BMAD v6 `sprint-status.yaml`, readiness checks | **Removed as a gate.** BMAD v7 deleted sprint-status and the hidden memlogs. Superpowers kept a ledger as **recovery memory** only, written by scripts, not the agent's discretion. | Keeping it current is overhead ("you remain the pivot"). It's valuable only when it's written automatically and used for resume. |
| Rich persona/agent roster | BMAD 12 agents | **Consolidated** behind "one front door" routing. | Persona bloat for solo devs and the cost of choosing which agent to call. |
| Mandatory clarification Q&A | Superpowers brainstorming; Spec Kit /clarify | **Capped and conditional.** Spec Kit: at most 3 markers and 5 questions. Superpowers 7.0.2: ask only if the answer changes what gets built. | "annoying fast and felt formulaic" (Superpowers v7.0.1 notes). |

### Recurring patterns
1. **A few hard checkpoints, guidance for the rest.** Every mature tool converged on roughly: (a) a pre-build design/plan approval, (b) deterministic test/verify before claiming done, and (c) a human marks done. It also stops for destructive or irreversible actions. Everything else became recommended, routed, or skippable.
2. **Size first, then choose the ceremony.** Superpowers (spike/bounded/architectural, small change/project), BMAD v7 (direct edit / one build / epic / initiative), Spec Kit (tinyspec, lean, T-shirt sizing), and Kiro (Quick Spec, bugfix spec) all classify the work first. The sizing call is stated aloud, and the user can override it.
3. **Escape hatches are explicit and first-class**:
   - Superpowers: "If they opted out of the questions... the gate goes with it"; an approved throwaway spike
   - tdd-guard: `tdd-guard off`
   - hookify: `warn` is the default
   - Claude Code: an 8× Stop-block cap and `onFailure`
   - Superpowers: user instructions override skills

   A framework without them gets uninstalled or bypassed through shell tricks (tdd-guard enforcement doc).
4. **Re-injection and survival against context loss matter more than wording strength.** Superpowers spent many releases on bootstrap re-injection after compaction, and on keeping skills under 20k chars because truncation silently dropped a loop limit (18 fix rounds). Process that lives only in early context decays.
5. **Structure beats prose.** "Agents follow the diagram and checklist more reliably than prose." Required template slots beat reminders.
6. **Just-in-time planning per slice beats an up-front full design.** BMAD v7 epic inception; Asana: "what the agent was missing", not "whether to use SDD"; OpenSpec delta specs. This is the industry analog of "design and implementation overlap per module".
7. **The enforcer must not stall autonomy.** Superpowers v6.3: decide non-catastrophic conflicts, record a ruling, keep going; only destructive or irreversible actions stop.

---

## 9. Implications for seokit-fde (inferences, not sourced claims)
- A "daily fixed flow" can work if the **fixed part is a short loop that repeats per module or slice**, not a project-level waterfall. BMAD v7's epic inception and Superpowers' per-task brief → TDD → `task-done` show this.
- Candidate hard checkpoints, each cheap and with a clear trigger:
  1. Before building a module: one-screen design/approach agreed (HARD-GATE style, with an opt-out phrase).
  2. Before saying done: a deterministic check (demo script runs, Stop hook or script exit code).
  3. End of day: a human marks the demo slice "done" or "dropped, with reason".

  Everything else (interview analysis, domain notes, question lists) should be routed recommendations, sized to the day.
- If state is kept, write it **by script as a side effect** (like Superpowers' `task-start` / `task-done`) and use it for resume and recap, not as a gate the agent or user must maintain by hand. This avoids the ledger fatigue the user already hit.
- Put the process in a SessionStart- and compaction-reinjected bootstrap that is short, because it is paid every session. Keep skill files under ~20k chars. Prefer checklists and diagrams to prose.
- Cap interrogation (Spec Kit: at most 3 markers and 5 questions). Ask only questions whose answers change what gets built. Make process decisions (file locations, write-ups) silently and report them.
- Provide an explicit off-switch and a "spike/throwaway" lane. Under tight demo deadlines this is the path most often taken, and it should be legal rather than a bypass.

## Gaps
- The Böckeler/Fowler article, the Scott Logic post, the Marmelab post, Kiro docs and the HN/Reddit threads were read only as search snippets. Exact quotes beyond those shown are unverified.
- No quantitative study was found comparing retention or abandonment rates across these frameworks. The "what survives" evidence is maintainers' changelogs plus anecdotal posts.
- Superpowers GitHub issues (e.g., #2530 on brainstorming questions) were not read directly; only the maintainers' summaries in the release notes were.
- Codex and Devin plan-mode internals (whether edits are hard-blocked) were not confirmed from official docs.
