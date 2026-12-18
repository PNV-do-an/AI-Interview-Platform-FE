# Visual direction — `/account`

- Giữ `CandidateLayout`, `CandidatePageHeader`, `SectionCard`, `CARD`/`SOFT`, `adminButton`, `Pill`, `Toggle` và token `ds-*`/`surface-container-*`; không thêm bộ màu riêng hay dựng lại shell.
- Bố cục card chính + cột phụ: security score và kênh nhận phía trên; cột chính profile/2FA/phiên/Danger Zone; cột phụ OAuth/preferences/tips. Khi hẹp các card chồng một cột, nút tự xuống dòng.
- Modal dùng `ModalBackdrop`, heading rõ ràng, câu giải thích hành động/khôi phục, nút Hủy/Đóng tương phản với hành động nguy hiểm; loading/disabled tránh gửi lặp.
- Biểu đồ điểm dùng vòng tiến độ lấy số tính từ trạng thái thật; checklist hiển thị email/SĐT/2FA; status badge không lặp “mật khẩu theo quy định”.
- Avatar hiển thị ảnh data URL hoặc initials trong hình tròn; bộ chọn ảnh PNG/JPG/WEBP tối đa 2MB; thông báo thành công/lỗi nằm ngay dưới khối.
- Mẹo là danh sách ngắn theo trạng thái thật, không vẽ tỷ lệ/đếm dữ liệu không có contract.

Kiểm tra polish: không tràn ở màn hẹp, tên/email dài ngắt dòng, focus/hover các nút, loading không làm nhảy số giả, copy Danger Zone chỉ nói đánh dấu xóa + admin khôi phục. Ảnh kiểm tra local: báo cáo BE `account-page-local.png`.
