# BL-03 — Hồ sơ cá nhân Staff

- Route: `/staff/profile`, chỉ `ROLE_STAFF`.
- Trang tải hồ sơ cá nhân qua `GET /api/user/profile` (JSON trần). Backend dùng principal hiện tại; FE không gửi user ID.
- Hiển thị email, họ tên, số điện thoại và vai trò. Email/vai trò chỉ đọc.
- Sửa họ tên và số điện thoại qua `PUT /api/user/profile` với payload `{ fullName, phone }`.
- `fullName` bắt buộc. Form gửi toàn bộ hai field; phone được trim, gửi `null` khi người dùng xóa để backend xóa số điện thoại. Contract backend cũng hỗ trợ giữ số hiện tại nếu request bỏ hẳn field phone.
- API response sau cập nhật là JSON trần gồm `email`, `fullName`, `phone`, `role`; FE hiển thị dữ liệu server trả về và thông báo trạng thái.
- Input phone tối đa 20 ký tự; không tự áp định dạng quốc gia.
- Lỗi tải hiển thị trong trang và có thể thử lại; lỗi lưu hiển thị trong form, giữ nội dung người dùng vừa nhập.
- Backend là nguồn phân quyền và danh tính; UI chỉ cho Staff thấy route, không thay thế authorization.
