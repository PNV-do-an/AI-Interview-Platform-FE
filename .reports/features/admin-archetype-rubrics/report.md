# BL-01 Admin archetype rubrics — FE report

- Type: feature
- Scope: FE
- Branch: feature/admin-archetype-rubrics
- Date: 2026-12-14
- Status: Partial — FE implementation and tests pass; final acceptance waits for BE persistence/migration verification.

## Implementation

- Moved `/admin/rubrics` into the Admin shell and restricted the route/menu to `ROLE_ADMIN`.
- Replaced the static studio with an API-backed editor for archetype, criteria, five descriptors for scores 0–4, weights, classifications and deterministic preview.
- Added FE validation and optimistic-revision handling for save conflicts.
- Rendered server-owned `archetype-v1` AVATAR report entries separately from per-answer evaluation DTOs.
- Preserved legacy report fields as nullable and kept historical report rendering compatible.

## Testing

- `npm test -- --watchAll=false --runInBand`: 6 suites passed, 34 tests passed.
- `npm run build`: passed; existing project ESLint warnings remain, with no build failure.

## Open issue

Real-browser smoke testing and real-MySQL Flyway execution remain deployment follow-ups.

## Review update

- Renamed the report-level/per-answer envelope model to `AvatarAnswerEvaluationResponse`.
- Retained `AnswerEvaluationResponse` for the inner evaluation contract and existing Study/AI consumers.
- FE tests and production build pass after the contract update.
- Real-MySQL Flyway execution has passed on the root compose database; browser smoke testing remains a follow-up.
