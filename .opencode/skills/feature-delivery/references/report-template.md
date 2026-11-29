# Report: <Title>

- **Branch:** `<type>/<slug>`
- **Type:** Feature | Bug fix
- **Slug:** <slug>
- **Date:** <YYYY-MM-DD>
- **Status:** Done | Partial | Blocked
- **Spec:** `spec/features/<slug>.md` (if applicable)
- **Report path:** `.reports/<features|bugs>/<slug>/report.md`

## Summary

One-paragraph summary of what was done and the outcome.

## Acceptance Criteria

| # | Acceptance Criterion | Status | Notes |
|---|---|---|---|
| AC-1 | ... | ✅ Done / ⚠️ Partial / ❌ Not done | ... |
| AC-2 | ... | ✅ Done / ⚠️ Partial / ❌ Not done | ... |

## Implementation status

- **Overall:** Done / Partial / Blocked
- **TypeScript (`npx tsc --noEmit`):** Pass / Fail (details)
- **Grep checks (`style={{}}`):** Clean / Issues (details)
- **Unimplemented / partial ACs:** list with reasons
- **Deviations from plan:** list

## File changes

| Path | Type | Description |
|---|---|---|
| src/views/pages/FooPage.tsx | modified | ... |
| src/models/Foo.model.ts | created | ... |

## Review results

- **Verdict:** Approve / Request changes
- **AC satisfaction:** AC-1 ✅, AC-2 ⚠️, ...

### Findings

**Critical**
- `path/to/file.tsx:42` — description — suggested fix

**High**
- ...

**Medium**
- ...

**Low**
- ...

**Nitpicks**
- ...

## Open items / follow-ups

- Blocking open questions
- Items deferred to a later wave
- User decisions needed
---

Return your findings concisely.
