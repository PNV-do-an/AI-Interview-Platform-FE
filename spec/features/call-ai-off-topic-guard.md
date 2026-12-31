# Call AI Off-Topic Guard & Fullscreen Voice-to-Preview (`AI_LIVE`)

- **Base feature**: `spec/features/ai-live-voice-interview.md`
- **Mode**: `AI_LIVE` (chỉ áp dụng cho phỏng vấn thoại Call AI)
- **Scope**: Full-stack (`AI-Interview-Platform-BE` + `AI-Interview-Platform-FE`)
- **Branch**: `feature/call-ai-off-topic-guard`

## Mục tiêu

1. Chuyển phòng phỏng vấn Call AI sang **chế độ toàn màn hình** với trải nghiệm **nhấn mic để nói → xem trước & chỉnh sửa văn bản chuyển đổi → bấm Gửi** (giống khung chat mic của Gemini).
2. Ngăn tiêu hao token Gemini Live và token LLM chấm báo cáo khi ứng viên hỏi các câu lệch khỏi chức năng phỏng vấn tuyển dụng (*"Bạn là ai?"*, *"Hôm nay trời có mưa không?"*, *"Kể chuyện cười đi"*), đồng thời giữ phong cách nhà tuyển dụng thật (nhắc ngắn gọn quay lại câu hỏi phỏng vấn và đưa vào đánh giá cuối buổi).

## Hợp đồng API (mapping dữ liệu thật)

- **`POST /api/v1/mock-interviews/{id}/live-token`** (`LiveSessionToken`):
  - Giữ nguyên: `token`, `model`, `websocketUrl`, `voiceName`, `language`, `maxMinutes`, `expiresAt`, `setup`.
  - Bổ sung: `maxOffTopicStrikes?: number` (BE mặc định `3`).
  - `setup.generationConfig.maxOutputTokens`: BE khóa trần output token (mặc định `300`).
- **`POST /api/v1/mock-interviews/{id}/answer`**:
  - Không đổi payload `{questionText, answerText, questionIndex, durationSec, confirm}`.
  - Cả lượt hợp lệ và lượt lạc đề đều được relay về BE để lưu lịch sử; FE tách riêng bộ đếm lượt hợp lệ (`savedTurns`) và số lần lạc đề (`offTopicStrikes`).
- **`POST /api/v1/mock-interviews/{id}/finish`**:
  - BE lọc lượt lạc đề bằng `InterviewOffTopicFilter` (0 token):
    - Nếu 0 lượt hợp lệ: bỏ qua gọi LLM chấm báo cáo, trả báo cáo 0 điểm kèm ghi chú.
    - Nếu có lượt hợp lệ + lượt lạc đề: chỉ gửi lượt hợp lệ kèm `offTopicCount` vào LLM chấm điểm; lượt lạc đề nhận điểm `0` và nhận xét tất định.

## Hành vi UI (`AiLiveInterviewSessionPage.tsx`)

- **Chế độ toàn màn hình**:
  - Layout `fixed inset-0 z-50 flex flex-col bg-surface` phủ kín viewport (ẩn sidebar/header để tập trung vào buổi phỏng vấn).
  - Nút bật/tắt **Toàn màn hình** (Browser Fullscreen API) trên thanh tiêu đề cùng đồng hồ, tiến độ câu hỏi, badge `Lệch chủ đề: X/Y` (khi `> 0`) và nút **Kết thúc phỏng vấn**.
- **Luồng nhập câu trả lời bằng Mic có xem trước (tái sử dụng `useSpeechInput`)**:
  - `LiveAudioSession` chỉ phát giọng nói AI từ Gemini Live (`24kHz PCM16`), không stream PCM micro liên tục lên WebSocket.
  - Thanh nhập liệu phía dưới khung hội thoại gồm:
    - Nút **Nhấn để nói / Dừng ghi âm** (`useSpeechInput`, `vi-VN`). Khi bấm nói lúc AI đang phát tiếng, tự động ngắt tiếng AI (`interrupt`).
    - Hiển thị **bản chuyển đổi trực tiếp** (`interimTranscript` khi đang nói) và ô **textarea chỉnh sửa được** (`draft`) để ứng viên kiểm tra lại nội dung chuyển đổi trước khi gửi.
    - Nút **Xóa** (xóa nháp để nói lại) và nút **Gửi** (hoặc `Enter`).
- **Chặn lệch chủ đề trước khi gửi (0 token)**:
  - Khi bấm **Gửi**, FE chạy `isOffTopicUtterance(text)` trước khi gọi `GeminiLiveClient.sendText(text)`.
  - Nếu lệch chủ đề: không gửi lên Gemini Live, hiện ngay tin nhắn ứng viên + phản hồi nhắc tập trung kiểu nhà tuyển dụng trong khung chat, tăng `offTopicStrikes`, lưu về BE, không tăng `savedTurns`.
  - Khi `offTopicStrikes >= maxOffTopicStrikes`: tự động dừng ghi âm, đóng WebSocket và gọi `endCall()`.

## Non-goals

- Không thay đổi màn `MockInterviewsPage`, `AvatarInterviewSessionPage`, `MockInterviewSessionPage`.
- Không thay đổi `FreeInterviewAssistantService`.
- Không thêm DB migration.
