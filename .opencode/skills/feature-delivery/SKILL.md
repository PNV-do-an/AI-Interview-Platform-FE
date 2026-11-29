---
name: Feature Delivery
description: Develop or fix a feature in this React/TS/Tailwind frontend using the BA → senior FE developer → reviewer subagent pipeline, then write a report with ACs, status, file changes, and review results under .reports/.
---

# Feature Delivery Workflow

Use this skill when the user asks to develop, implement, or fix a feature/bug in this codebase and wants the full subagent pipeline (BA → developer → reviewer) plus a written report. Do not use it for trivial one-line edits or pure questions.

## Inputs

Collect from the user (ask if missing):
- A short description / slug of the feature or bug (kebab-case, used for the report folder and spec file).
- The requirement: feature request text, mockup/Stitch screen reference, or bug description + reproduction.
- Whether it is a **feature** (new capability) or a **bug fix** (regression). This decides the report location:
  - Feature → `.reports/features/<slug>/`
  - Bug → `.reports/bugs/<slug>/`

## Pipeline

Run the three subagents in order. Each step depends on the previous one's output, so do them sequentially (not in parallel). Keep the user informed of progress between steps.

### Step 0 — Create a feature/fix branch from `dev`

Before any analysis or edits, set up an isolated branch so work never lands directly on `dev`:

1. Confirm the working tree is clean (`git status --porcelain`). If there are uncommitted changes, stop and ask the user how to handle them (stash/commit) before proceeding.
2. Ensure `dev` is up to date: `git fetch origin` then `git checkout dev` and `git pull --ff-only origin dev` (if `dev` is not present locally, create it tracking `origin/dev`).
3. Derive the branch type from the task: `feature` for new capability, `fix` for a bug fix (match the report location: `.reports/features/` → `feature`, `.reports/bugs/` → `fix`).
4. Branch name: `<type>/<slug>` (e.g., `feature/avatar-interview-rubric`, `fix/login-localhost-url`), kebab-case, ≤ 50 chars.
5. Create and switch: `git checkout -b <type>/<slug> dev`.
6. Set upstream so pushes never go to `dev`: run `git push -u origin <type>/<slug>`. This creates the remote branch and configures tracking. If it fails (auth/offline), record it and instruct the user to run `git push -u origin <type>/<slug>` before their first push; do not proceed to push anything to `dev`.
7. Record the branch name in the report (Branch field).

Capture the branch name for the report.

### Step 1 — BA: analyze & split into Acceptance Criteria

Invoke the `ba` subagent with a prompt that includes:
- The requirement and any mockup paths.
- The slug.
- Instruction: write/update `spec/features/<slug>.md` from `spec/templates/feature-plan.md`, and return a numbered list of **Acceptance Criteria (ACs)**. Each AC must be testable, reference real API fields/columns (no invented data), and state the expected user-visible outcome. Also return open questions and the recommended implementation order.

Wait for the BA to finish. Capture:
- The AC list (verbatim, numbered).
- The spec file path.
- Any open questions. If there are blocking open questions, ask the user before proceeding.

### Step 2 — Developer: implement all ACs

Invoke the `senior-frontend-developer` subagent with a prompt that includes:
- The slug and the spec path.
- The full AC list from Step 1.
- Instruction: implement every AC end to end (model → service → controller → page), follow the design system and data rules, run `npx tsc --noEmit` and the grep checks, update `spec/INDEX.md` status, and return a summary of **files changed** (created/modified) with one-line descriptions, plus any ACs that could not be fully implemented and why.

Wait for the developer to finish. Capture:
- Files changed list.
- tsc/build result.
- Any unimplemented ACs or deviations.

### Step 3 — Reviewer: review all updated code

Invoke the `reviewer` subagent with a prompt that includes:
- The slug.
- The list of changed files from Step 2 (so the reviewer focuses on them; also let them run `git diff`).
- The AC list from Step 1.
- Instruction: review for correctness, type safety, design-system compliance, data integrity (no invented data), accessibility, regressions; verify each AC is satisfied; run `npx tsc --noEmit`. Report findings grouped by severity (Critical/High/Medium/Low/Nitpicks) with `file:line`, and give an overall verdict (approve / request changes).

Wait for the reviewer to finish. Capture:
- Verdict.
- Findings by severity.
- AC-by-AC satisfaction (satisfied / not satisfied / partial) if the reviewer provides it; otherwise derive from findings.

### Step 4 — Write the report

Create the report directory and file:
- `.reports/features/<slug>/report.md` for a feature
- `.reports/bugs/<slug>/report.md` for a bug fix

Use the template in `references/report-template.md`. Fill in:
- Type (Feature / Bug fix), slug, date, status.
- **Acceptance Criteria** — numbered list from Step 1, each with status (✅ Done / ⚠️ Partial / ❌ Not done) and a short note.
- **Implementation status** — overall (Done / Partial / Blocked) + tsc result + which ACs are incomplete.
- **File changes** — table of changed files (path, type create/modify, description) from Step 2.
- **Review results** — verdict + findings by severity (with file:line) + AC satisfaction from Step 3.
- **Open items / follow-ups** — deviations, open questions, anything needing user decision.

Set the top-level **Status** field:
- `Done` if all ACs satisfied and reviewer verdict is approve (no Critical/High).
- `Partial` if some ACs incomplete or reviewer has Medium+ findings but no Critical/High blockers.
- `Blocked` if Critical/High findings or a blocking open question remains.

### Step 5 — Summarize to the user

Report back concisely:
- Report path.
- Overall status.
- AC count (done/total).
- Reviewer verdict and number of findings by severity.
- Any required user action (open questions, approvals).

## Rules

- Never skip a step or run subagents in parallel when one depends on the previous output.
- Never commit or push to `dev`; all work happens on the `<type>/<slug>` branch created in Step 0, and pushes must target that branch (upstream set in Step 0).
- Do not invent data or endpoints; if the BA flags a missing backend contract, surface it to the user instead of letting the developer guess.
- The report must reflect actual outcomes, not intentions. If tsc failed, say so.
- Do not commit or push unless the user asks. Creating the report file is expected; committing is not.
- If the user only wants a subset (e.g., "just review"), adapt: run only the relevant steps but still write a report noting skipped steps.

## Naming

- Slug: lowercase kebab-case, ≤ 40 chars, derived from the feature/bug title (e.g., `avatar-interview-rubric`, `login-localhost-url`).
- Report directory uses the slug exactly. If a report already exists for that slug, append a numeric suffix (`-2`, `-3`) rather than overwriting, unless the user says to overwrite.
---

Return your findings concisely.
