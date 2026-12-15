# BL-01 ? Bộ tiêu chí chấm điểm theo dạng câu hỏi

FE implementation on feature/admin-archetype-rubrics. Scope: Admin rubric management and Study evaluation display; BE owns scoring/classifier/report persistence.

## Acceptance criteria
1. Only ROLE_ADMIN opens /admin/rubrics within AdminLayout; matching Admin navigation and settings link; no Staff link.
2. Six archetypes use Study.model ARCHETYPE_LABELS. Load real definitions; empty list means no active configuration; failure means retry, never seeded/published data.
3. Edit title, ordered criteria, names/descriptions, positive finite weights totaling 100%, score descriptors, ascending classification thresholds starting at 0 within 0..10 and unique nonblank labels.
4. New criterion scale 0..4 (approved). Loaded maximum derives from descriptors.length - 1. Initial fields are blank and require user completion.
5. PUT sends expectedRevision (0 for first configuration). Save creates immutable immediately active revision. Only server success updates active state; failure preserves draft/revision. Concurrent modification errors remain visible; reload requires confirmation if dirty.
6. Confirm abandoning dirty edits on archetype change/reload; beforeunload protects browser close/refresh. Controls locked during requests. No draft/publish backend workflow.
7. Preview calls server with saved criterion IDs; disabled while dirty/unconfigured. Display server score/classification/revision. Clear stale result on edit or score change.
8. Vietnamese accessible labels, keyboard controls, responsive stacked form, adminKit/tokens. Explain normalized weighted 0..10 score and one-decimal HALF_UP rounding.
9. Study live evaluation and answer log render additive rubric metadata, weights and contributions only when supplied. Correctness badge only for known MCQ, never essay. Classification is labeled ?M?c luy?n t?p?. Historical records use their own returned metadata, never current config.

## Contract
- GET /api/v1/admin/rubrics ? ApiResponse<RubricDefinition[]>.
- PUT /api/v1/admin/rubrics/{archetype} ? ApiResponse<RubricDefinition>; body expectedRevision,title,criteria[{id,name,description,weight,descriptors}],classifications[{label,minScore}]. Definition adds archetype,revision,updatedAt.
- POST /api/v1/admin/rubrics/{archetype}/preview {scores: Record<string,number>} ? ApiResponse<{score,classification,revision,contributions}>.
- contributions shape awaits BE confirmation and is intentionally unknown, not fabricated.
- Study additive optional nullable fields: rubricArchetype, rubricRevision, classification, rubricSnapshot (opaque immutable string); criterionId, weight, contribution alongside name/score/maxScore/comment. Optional log criteria/metadata support legacy records.

## Follow-up
Avatar result contract pending worker; do not invent fields. Verify end-to-end with BE wrapper rollout and deployed authenticated Admin. Router uses BrowserRouter without blocker support: archetype/reload/close are guarded; other in-app route navigation is not blocked.
