# CV template gallery and printable layouts

- Scope: Frontend
- Base: `dev`
- Date: 2026-12-27

## Changes
- Add original Editorial, Sidebar and Executive layouts, and redesign Modern as a two-column layout.
- Replace skeleton thumbnails with representative miniature CVs; keep the selected layout in live preview and print/PDF output.
- Preserve Classic and Minimal, draft storage, saved CV selection and admin template controls.

## Verification
- `CvBuilderPage.test.tsx`: 11 passed.
- `npm run build`: successful with existing unrelated lint warnings.
- Frontend dev Docker image rebuilt and container restarted.

## Related backend
- The paired backend PR seeds and validates the new template keys and updates the AI Live greeting.
