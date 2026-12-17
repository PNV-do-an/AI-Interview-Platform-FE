# Google login — investigation and acceptance criteria

Status: FE button fix ready for review; not merged/deployed (2026-12-17).

## Scope
- Investigate both `/login` and `/register` (Google Identity Services), `GET /api/v1/auth/google/client-id`, and `POST /api/v1/auth/google`.
- FE-only button change addresses the suspected click-path issue; the root cause remains unconfirmed until an end-to-end check. Keep email/password, GitHub, and existing account/session rules intact.
- Never log or persist Google ID tokens in diagnostic output.

## Current evidence
- Staging returned HTTP 200 for the public Google client-ID endpoint and rendered the Google sign-in iframe. This does not prove that account selection, token submission, or session creation succeeds.
- The local backend does not start: the existing dev database has a failed Flyway V23 migration. This is a separate environment blocker; do not repair or bypass migration as part of Google login without explicit approval.
- User reports clicking Google does not open account selection on both staging and localhost. No token POST failure has been reported.

## Expected behavior
1. A valid Google ID token authenticates an eligible existing or new user and takes them to the correct signed-in route.
2. A missing, invalid, expired, or wrong-audience token does not create a session/account and results in a safe, actionable error.
3. Closing the chooser or a transient failure leaves the form usable and permits retry.
4. Login and Register use the same supported Google flow; email/password and GitHub are unchanged.

## Follow-up verification
- On staging, confirm the visible native Google button opens the account flow on both `/login` and `/register`, then confirm session creation with an authorized test account (never record ID tokens).
- If a configured client ID still fails to produce a GIS iframe, the UI falls back to an actionable error after eight seconds. Check the browser console and Google OAuth authorized origins if that happens.
- Local end-to-end sign-in is blocked until the separate failed dev Flyway V23 migration is resolved with explicit approval.
- Existing password-based accounts keep their current server-side Google account behavior.
