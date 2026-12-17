# Google login fix — approved acceptance criteria

Scope: FE change on Login and Register; backend Google authentication and account rules remain unchanged. User reports no Google account chooser on staging and localhost.

1. Given a configured Google client ID and a loaded Google Identity Services SDK, when Login or Register renders, then the official Google button is visible and directly clickable, without an invisible overlay or a fake button intercepting it.
2. Given Google returns an ID token after account selection, when the callback runs, then the existing `loginWithGoogle` flow authenticates an eligible user and navigates to the appropriate signed-in destination.
3. Given no client ID or an SDK load failure, when the user tries Google sign-in, then the page displays an actionable failure message; email/password and GitHub remain usable.
4. Given an invalid, expired, or wrong-audience token, when the backend receives it, then it rejects the attempt without issuing a session; this existing backend behavior must not regress.
5. Given a user cancels the chooser, then the form stays usable and the Google button remains available for retry.

Non-goals: account-linking changes, redesign, changing backend token validation, or repairing the separate local Flyway V23 failure. Local end-to-end authentication cannot be verified until the dev backend starts; staging is the target for final verification after a reviewed merge/deploy.
