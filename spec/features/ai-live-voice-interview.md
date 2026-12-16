# AI Live voice interview

- Mode: `AI_LIVE` (thay phòng `AVATAR`/LiveTalking cũ; giữ `MOCK`, `KNOWLEDGE`)
- Scope: full-stack (BE `AI-Interview-Platform-BE`, FE `AI-Interview-Platform-FE`)
- Branch: `feature/ai-live-voice-interview`

## Flow

1. **Upload CV** — dùng `POST /api/v1/cv/upload` sẵn có; bắt buộc CV mới nhất trước khi mở phiên.
2. **Gemini CV analysis / extract skills** — dữ liệu `user_cv.parsed_skills|parsed_experience|parsed_education|knowledge_gaps` do AI trích xuất lúc upload.
3. **Create interview context** — BE dựng `InterviewContext` tất định (không gọi AI) từ CV + JD và lưu `interview_sessions.context_json`.
4. **Gemini Live** — `POST /api/v1/mock-interviews/{id}/live-token` mint ephemeral token (BE giữ API key), FE nối thẳng `BidiGenerateContentConstrained`.
5. **Real-time voice interview** — FE stream PCM16 16kHz từ micro, phát PCM16 24kHz trả lời; transcript hiển thị realtime và relay từng lượt về `POST /{id}/answer`. Mất kết nối: tự nối lại bằng `sessionResumption` handle (tối đa 2 lần), các lượt đã lưu không mất. Đủ số câu cấu hình: AI nói lời kết rồi tự kết thúc.
6. **AI interview report** — `POST /{id}/finish` gọi Gemini (feature `AI_INTERVIEW_EVALUATE`) chấm 5 chiều rubric + điểm mạnh/cải thiện + nhận xét từng lượt; lỗi AI thì fallback rubric tất định.

## API

- `POST /api/v1/mock-interviews` body `{mode: "AI_LIVE", jobId, questionCount}` → tạo phiên + context.
- `POST /api/v1/mock-interviews/{id}/live-token` → `{token, model, websocketUrl, voiceName, language, maxMinutes, expiresAt, setup}`.
- `POST /api/v1/mock-interviews/{id}/answer` → lưu lượt hội thoại (upsert theo `questionIndex`).
- `POST /api/v1/mock-interviews/{id}/finish` → kết thúc + báo cáo AI.

## Config

- `GEMINI_API_KEY` (bắt buộc để gọi Live API; chưa có thì endpoint trả lỗi rõ ràng).
- `AI_LIVE_MODEL` (mặc định `gemini-4-live` — model Live đã kiểm tra chạy được; ảnh yêu cầu "Gemini 3.1 Flash Live" nhưng key hiện tại không mở model đó), `AI_LIVE_VOICE`, `AI_LIVE_MAX_MINUTES`, `AI_LIVE_TOKEN_TTL_MINUTES`.

## Non-goals

- Không đổi luồng đặt lịch phỏng vấn người thật (`interview_slots`).
- Không có video avatar trong mode mới (voice-only).
- Không đa ngôn ngữ ngoài tiếng Việt ở bản này.
