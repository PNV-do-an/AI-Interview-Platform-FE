# Năng lực cốt lõi AI — điểm từ báo cáo thật

## Mục tiêu
Thay bốn con số demo ở dashboard ứng viên bằng trung bình rubric từ các báo cáo phỏng vấn AI đã hoàn tất của chính ứng viên.

## Nguồn dữ liệu / hợp đồng
- `GET /api/v1/mock-interviews/my/competencies` (ROLE_USER).
- Response `data`: `chuyenMon`, `duAn`, `tuDuy`, `truyenDat`, mỗi field `number | null`; BE tính trung bình riêng từng chiều và làm tròn số nguyên. Không trả `mucKhop` vì khối có bốn chỉ số.
- Chỉ đọc báo cáo thuộc phiên đã hoàn tất và đúng ứng viên hiện tại. Không dùng `overallScore` để suy ra điểm thành phần.

## Hiển thị
- `chuyenMon`: Kiến thức chuyên môn.
- `duAn`: Kinh nghiệm dự án.
- `tuDuy`: Tư duy giải quyết vấn đề.
- `truyenDat`: Kỹ năng truyền đạt.
- Giá trị null hiển thị “Chưa có dữ liệu”; không hiện phần trăm mẫu.
- Không có rubric nào: card giải thích cần hoàn thành phiên phỏng vấn AI để xem đánh giá.
- Tải/lỗi/retry độc lập với các nguồn dashboard khác.
