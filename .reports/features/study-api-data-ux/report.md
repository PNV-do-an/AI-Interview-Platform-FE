# Study API Data UX

- Type: feature
- Scope: FE
- Branch: `feature/study-api-data-ux`
- Slug: `study-api-data-ux`
- Date: 2026-12-06
- Status: Partial

## 1. Requirement

Đồng bộ frontend Study với API thật, hiển thị đầy đủ dữ liệu trả về và cải thiện UX/UI.

## 2. Acceptance Criteria

| # | Acceptance Criterion | Status | Notes |
|---|---|---|---|
| 1–7 | Skill options, manual skill, generate payload, navigation và error | Done | Đã nối API và validate 1–5 skill |
| 8–10 | Program/topic/question data và MCQ/ESSAY | Done | Đã map contract thật |
| 11 | Pagination questions/history | Done | Đã dùng metadata pagination |
| 12–13 | Submit answer và evaluation/criteria | Done | Score decimal, null = `—` |
| 14–15 | State isolation, summary, log, empty/error states | Partial | Đã reset state và nối summary/log; initial empty state còn có thể tối ưu thêm |
| 16 | Convention/build | Done | Typecheck/build pass |

## 3. Implementation Summary

- Bổ sung model/service/controller cho skill options, generate payload, summary, history, study log và evaluation criteria.
- `/study` hỗ trợ skill từ CV, nhập skill thủ công, đổi difficulty, validate 1–5 skill và hiển thị lịch sử phân trang.
- `/study/:id` hiển thị metadata, progress, summary, AI summary, by-skill/by-archetype stats, study log, criteria và score dạng thập phân.
- Đổi question type theo BE contract hiện tại: `MCQ | ESSAY`.
- Không tạo endpoint hoặc dữ liệu giả; bám contract BE hiện tại.

## 4. File Changes

| Status | File | Description |
|---|---|---|
| Added | `spec/features/study-api-data-ux.md` | FE spec và API mapping |
| Added | `.reports/features/study-api-data-ux/acceptance-criteria.md` | 16 acceptance criteria |
| Added | `.reports/features/study-api-data-ux/report.md` | Feature report |
| Modified | `src/models/Study.model.ts` | Study response models và enum |
| Modified | `src/services/study.service.ts` | Study API methods |
| Modified | `src/controllers/useStudyController.ts` | State/actions cho Study data |
| Modified | `src/views/pages/StudyProgramsPage.tsx` | Skill selection và history |
| Modified | `src/views/pages/StudyProgramDetailPage.tsx` | Summary, log, criteria |
| Modified | `spec/INDEX.md` | Đăng ký feature spec |

## 5. Review Results

- Initial verdict: Request changes.
- High findings đã xử lý: guard các mảng evaluation và reset state khi đổi program.
- Medium follow-up còn lại: initial API loading/empty state có thể tách loading state theo khu vực; response model có thể nới optional cho các response subset.

## 6. Testing Results

### Unit/Build Tests

- `npm.cmd exec -- tsc --noEmit`: Pass.
- `npm.cmd run build`: Pass; còn ESLint warnings baseline không liên quan đến feature.

### API Tests

- Chưa chạy end-to-end vì chưa có API server đang phục vụ trong phiên này.

## 7. Open Issues / Follow-ups

- Test thủ công với user có CV, không có CV, summary rỗng và evaluation score null.
- Có thể tách loading state riêng cho skill options/program list/history/topics để empty state hiển thị chính xác hơn trong lúc tải song song.
- Chưa commit/push branch theo yêu cầu workflow.
