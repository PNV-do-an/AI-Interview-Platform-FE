# Study API Data UX

- Type: feature
- Scope: FE
- Branch: `feature/study-api-data-ux`
- Contract: `AI-Interview-Platform-BE/docs/api-inventory.csv` (Study rows 143–152)

## Goal

Đồng bộ `/study` và `/study/:id` với Study API hiện tại, hiển thị đủ dữ liệu trả về và cải thiện loading, empty, error, pagination và evaluation UX.

## Scope

- Model/service/controller cho skill options, generate, program, topics, questions, answer, summary, history và study log.
- `/study`: skill từ CV, skill nhập tay, difficulty, generate payload, program list và history.
- `/study/:id`: metadata, topics, paged questions, evaluation criteria, summary, AI summary và study log.
- Chỉ sử dụng endpoint/field đã có trong BE contract; không sửa BE, không tạo dữ liệu giả.

## Approved decisions

- Summary hiển thị ngay trên `/study/:id`.
- Cho phép nhập skill thủ công ngoài danh sách từ CV.
- Score hiển thị dạng số thập phân như `6.3`; null hiển thị `—`.
- Criteria giữ điểm dạng `3.0/4.0`, không tự thêm phần trăm.

## API mapping

| Endpoint | UI mapping |
|---|---|
| `GET /api/v1/study/skill-options` | `skillName`, `skillKey`, `recommended`, `suggestedDifficulty` |
| `POST /api/v1/study/generate` | `programType`, `skills[]`, `questionsPerTopic`; thành công điều hướng theo `data.id` |
| `GET /api/v1/study/programs` | title, description, type, target position, difficulty, status, progress, timestamps |
| `GET /api/v1/study/programs/{id}` | detail header, description, metadata, progress |
| `GET /api/v1/study/programs/{id}/topics` | topic order/title/description/skill/difficulty/progress |
| `GET /api/v1/study/topics/{topicId}/questions` | question metadata, MCQ options, ESSAY textarea, pagination |
| `POST /api/v1/study/topics/{topicId}/answer` | score, correct state, feedback, model answer, explanation, strengths, improvements, criteria |
| `GET /api/v1/study/programs/{id}/summary` | stats, by-skill, by-archetype, AI level/strengths/gaps/next steps |
| `GET /api/v1/study/programs/{id}/answers` | topic-grouped question log, score, attempts and answer metadata |
| `GET /api/v1/study/history` | program history, answered/total, average score and timestamps |

## Acceptance criteria

1. User có thể tải skill options, thấy recommended và chọn difficulty.
2. User có thể nhập skill thủ công; generate chỉ gửi 1–5 skill hợp lệ.
3. Generate dùng đúng enum/API field và điều hướng theo response thật.
4. Program list/detail/topic/question render đầy đủ field nullable mà không crash.
5. MCQ render options; ESSAY render textarea; pagination giữ đúng topic.
6. Evaluation hiển thị cả score `0`, `isCorrect=false`, criteria và các phần feedback có dữ liệu.
7. Summary, AI summary, history và study log hiển thị dữ liệu thật hoặc empty state.
8. Loading/error/empty state rõ ràng, giữ input khi request lỗi.
9. UI dùng component/token hiện có, responsive và không hiển thị endpoint kỹ thuật cho người dùng.
10. `npm.cmd exec -- tsc --noEmit` và `npm.cmd run build` pass.

## Edge cases

- Không có CV hoặc skill options rỗng.
- Skill trùng sau normalize, chọn 0 hoặc quá 5 skill.
- `criteria`/summary/log null hoặc rỗng.
- Score bằng 0, `isCorrect=false`, tổng câu hỏi bằng 0.
- 401/403/404/500/timeout và topic không có câu hỏi.
