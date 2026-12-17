# BL-04 — Đặt lại mật khẩu từ trang tài khoản

- Route hiện có: /account (ứng viên), /admin/account (Admin).
- Component dùng chung: PasswordResetAction, nhận email tài khoản từ dữ liệu hồ sơ hiện có.
- Không hiển thị ô mật khẩu hoặc gửi request khi mở trang.
- Bấm Đặt lại mật khẩu gọi AuthService.forgotPassword(email), tương ứng POST /api/v1/auth/forgot-password.
- Khóa khi thiếu email, đang gửi hoặc trong thời gian chờ gửi lại 60 giây sau thành công.
- Hiển thị thông báo server khi thành công; lỗi cho phép thử lại và không báo thành công.
- Trang reset hiện có tiếp tục kiểm tra token và gửi mật khẩu mới. Không đổi API backend.
- Trang Staff `/staff/profile` được triển khai theo BL-03; có thể tích hợp component này khi yêu cầu BL-04 áp dụng cho Staff.
- Kiểm thử giả lập API, không gửi email thật.
