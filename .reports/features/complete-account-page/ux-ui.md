# UX/UI — `/account`

- Đối tượng: ứng viên đã đăng nhập (`ROLE_USER`), dùng shell `CandidateLayout`.
- Mục tiêu: giữ luồng hiện có nhưng xóa các khối demo; mọi trạng thái có nguồn thật hoặc lời giải thích chính xác.

## Hành trình

1. Vào trang → tải riêng profile, 2FA, phiên, OAuth links, preferences. Score/tips chờ đủ nguồn; mỗi khối lỗi có thông báo ở vị trí của mình.
2. Kiểm tra email/SĐT/avatar/2FA/phiên; đổi ảnh hợp lệ hoặc xóa ảnh; 2FA dùng modal QR/OTP/mã dự phòng hiện có.
3. Chỉnh ba toggle → trạng thái dirty, nút Lưu mới bật; lưu thành công hiện xác nhận, reload vẫn giữ; lỗi giữ form.
4. Kết nối Google qua modal GSI hoặc GitHub qua OAuth redirect `/account` + state; hủy link qua modal xác nhận, chặn mất phương thức đăng nhập cuối.
5. Danger Zone: modal xác nhận mật khẩu; yêu cầu xóa thêm `XOA`. Lỗi 400 hiện trong modal, thành công về `/login` với notice. Tạm khóa đăng nhập lại mở; xóa mềm thì không.

## Trạng thái và nội dung

| Khối | Loading | Ready | Error/empty |
|---|---|---|---|
| Điểm an toàn | Chờ profile + 2FA | 30/20/50, nhãn theo ngưỡng | Không bịa điểm khi thiếu dữ liệu |
| Kênh nhận | Email từ profile | Permission browser (granted/denied/default/unsupported) | Không tuyên bố browser gửi notification từ app |
| OAuth links | Đang tải | Google, GitHub: kết nối/chưa kết nối | Lỗi tại khối, không gọi 401 cho credential sai |
| Preferences | Đang tải | Ba boolean + dirty/save | Lỗi lưu giữ lựa chọn |
| Tạm khóa/xóa | Modal nhập | Nút gửi disabled khi thiếu xác nhận | Sai mật khẩu/`XOA` giữ modal + phiên |

## Tiếp cận và dữ liệu

- Nút là `<button type="button">`; switch có `role="switch"` + `aria-checked`; avatar có alt; input modal có label/placeholder, submit đang gửi disabled.
- Không có LinkedIn, chỉ số 85% hoặc số “AI” suy đoán. `Notification.permission` không tương đương gửi push.
- Nguồn API: xem `spec/features/complete-account-page.md`.
