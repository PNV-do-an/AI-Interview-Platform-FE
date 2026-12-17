# UX/UI notes — AI Live voice interview

## User flow
1. `/mock-interviews`: chọn JD + số câu; card **Gọi thoại với AI** (thay card Video Call). Nếu chưa có CV: chặn nút + link `/cv-analyzer`.
2. Bấm bắt đầu → BE tạo phiên `AI_LIVE` (dựng context từ CV + JD) → chuyển `/mock-interviews/:id`.
3. Phòng gọi (trước khi gọi): giải thích pipeline, nút **Bắt đầu buổi phỏng vấn**.
4. Trong cuộc gọi: orb trạng thái (AI nói / đang nghe), timer so với trần, nút tắt micro, nút kết thúc; panel transcript realtime bên phải.
5. Kết thúc (nút hoặc hết giờ): xác nhận → BE tạo báo cáo → chuyển trang kết quả.

## Screen structure
- Header bar: badge live, tên JD, timer, kết thúc.
- Main 2 cột (lg): cột trái = orb + trạng thái + hành động; cột phải = transcript (bong bóng AI trái, ứng viên phải, tự cuộn).
- Pre-call: danh sách 7 bước pipeline + ghi chú quyền micro/API key.
- Error: banner đỏ, giữ transcript; nút **Thử kết nối lại**.

## Interaction states
| status | UI |
|---|---|
| idle | Card hướng dẫn + nút bắt đầu |
| connecting | Orb tĩnh, "Đang kết nối Gemini Live…", nút kết thúc bật |
| reconnecting | Banner "đang nối lại (x/2)" + orb tĩnh; transcript giữ nguyên |
| live + AI nói | Orb animate-ping, chip "AI đang nói" |
| live + chờ | Orb tĩnh, chip "Đang nghe" |
| muted | Nút đổi "Đang tắt micro" |
| auto-ending | Banner "Đã đủ số câu — AI đang kết thúc…" rồi tự chuyển báo cáo |
| error | Banner lỗi + nút thử lại, transcript giữ nguyên |
| ending | "Đang tổng hợp báo cáo…", disable nút |
| ended | Tự chuyển trang kết quả |

## Accessibility
- Nút có text + icon, trạng thái nói/nghe có chữ không chỉ màu.
- Transcript là vùng cuộn, không tự chiếm focus.
- Cảnh báo quyền micro hiển thị lỗi từ `getUserMedia` nguyên văn.
