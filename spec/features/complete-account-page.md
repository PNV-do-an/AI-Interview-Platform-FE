# Hoàn thiện trang Cài đặt tài khoản ứng viên

- Loại: feature
- Phạm vi: full-stack (BE + FE), route `/account` cho `ROLE_USER`
- Nhánh: `feature/complete-account-page` ở cả hai repo
- Ngày: 2026-12-18
- Nguồn UI: trang `/account` hiện có và mockup ứng viên ghi tại `spec/INDEX.md`; hợp đồng chính thức là mã BE/FE cùng nhánh.

## Mục tiêu và quyết định

Thay các khối minh họa của `/account` bằng hành vi phản ánh dữ liệu tài khoản thật. Giữ shell ứng viên, token `candidateKit`/`adminKit` và các luồng 2FA/phiên/đặt lại mật khẩu đã có. Không làm LinkedIn (không có OAuth contract), SMS/push delivery, AI model tư vấn riêng, xóa vật lý vĩnh viễn hoặc giao diện admin restore mới.

- Điểm an toàn thang 100: email đã xác minh +30, có SĐT +20, 2FA bật +50; `>=80` Tốt, `50–79` Khá, `<50` Cần cải thiện. Không tính mật khẩu theo chính sách.
- Kênh nhận thông báo hiển thị email thật và `Notification.permission` của trình duyệt. Ba tùy chọn (`aiMatch`, `newsletter`, `recruiterVisible`) lưu trên máy chủ; **chưa phải hệ thống gửi email/push hay áp dụng việc hiển thị hồ sơ tại các module khác**.
- Tạm khóa: xác nhận mật khẩu, đánh dấu `deactivatedAt`, tăng `tokenVersion`, thu hồi phiên và đăng xuất; lần đăng nhập hợp lệ kế tiếp tự xóa mốc tạm khóa.
- Yêu cầu xóa: xác nhận mật khẩu và đúng chuỗi `XOA`, đánh dấu `deletedAt`, thu hồi phiên và đăng xuất; tài khoản bị chặn đăng nhập, quản trị viên có thể khôi phục theo cơ chế hiện có. Không mô tả là xóa vĩnh viễn.
- Liên kết Google/GitHub: khi hủy thì chặn đăng nhập bằng provider đó tới lúc đăng nhập bằng phương thức khác rồi kết nối lại; không cho hủy provider cuối cùng nếu tài khoản chưa đặt mật khẩu. Trường hợp provider id thuộc user khác trả 409. Lỗi xác minh provider khi đang đăng nhập trả 400, tránh interceptor FE coi là hết phiên.

## Ánh xạ dữ liệu và tương tác

| Thành phần | Nguồn / hành động | Trạng thái lỗi, rỗng |
|---|---|---|
| Email, SĐT, avatar, pill xác minh, cờ mật khẩu | `GET /api/user/profile` trả trực tiếp `ProfileResponse` gồm `avatar`, `emailVerified`, `twoFactorEnabled`, `passwordSet` | Loading/error riêng; ảnh mặc định là chữ viết tắt; avatar nạp lại sau reload |
| Đổi/xóa avatar | `PUT /api/user/avatar`, `DELETE /api/user/avatar` (API có sẵn) | Client chặn ngoài PNG/JPG/WEBP hoặc >2MB; lỗi không thay ảnh đang có |
| 2FA | `GET /api/v1/auth/2fa`, `POST /setup`, `/enable`, `/disable` (có sẵn) | QR từ `otpauthUri`, mã dự phòng chỉ hiện sau khi bật; lỗi có thông báo |
| Phiên đăng nhập | `GET/DELETE /api/user/sessions/{id}` (có sẵn) | Thu hồi phiên theo API; không bịa thành phố thiết bị |
| Điểm và gợi ý | Tính client từ profile, trạng thái 2FA, OAuth links, preferences | Chờ tải để không hiện nhầm 0/100; không có các tỷ lệ thống kê giả |
| Kênh nhận | Email trong profile, `Notification.permission` | Trình duyệt không hỗ trợ/bị chặn thì hiện trạng thái tương ứng |
| 3 công tắc thông báo | `GET/PUT /api/user/notification-preferences` | Default server `true/false/true`; chỉ lưu khi có thay đổi, giữ trạng thái chưa lưu khi lỗi |
| Kết nối OAuth | `GET /api/user/oauth-links`, `POST /api/user/oauth-links/google` `{idToken}`, `POST /api/user/oauth-links/github` `{code,redirectUri}`, `DELETE /api/user/oauth-links/{provider}` | Google mở modal GSI; GitHub OAuth callback `/account?code=...&state=...`, đối chiếu state trong `sessionStorage` rồi dọn URL; loading/error/rỗng |
| Danger Zone | `POST /api/user/deactivate` `{password}`, `POST /api/user/account/delete` `{password,confirmText:"XOA"}` | Sai mật khẩu/chuỗi: 400 giữ modal và phiên; thành công skip logout server vì phiên đã bị thu hồi, đưa notice tới `/login` |

## API / lưu trữ

- Flyway `V29__account_self_service.sql`: `users.deactivated_at`, `password_set`, `google_unlinked`, `github_unlinked`; `user_oauth_links` (unique user/provider và provider/provider_user_id, native MySQL `ENUM`); `user_notification_preferences`.
- `GET /api/user/profile` yêu cầu xác thực; token bị thu hồi không được gọi controller với `authentication=null`.
- `GET /api/user/oauth-links` trả đúng hai provider Google/GitHub với `connected`, `providerEmail`, `providerUsername`, `linkedAt`.
- `GET/PUT /api/user/notification-preferences`: PUT bắt buộc đủ ba boolean, thiếu field trả 400.
- Email từ GitHub phải lấy từ `/user/emails` có `verified=true` (ưu tiên `primary`), không tin `/user.email` công khai để auto-link.

## Luồng và trạng thái UI

1. Vào `/account`: các khối tải song song, từng khối hiển thị trạng thái riêng; sau khi tải, điểm/nhãn và tips mới xuất hiện. Ví dụ email xác minh + SĐT + chưa 2FA = 50, “Khá”.
2. Đổi một hoặc nhiều toggle → hiện “Có thay đổi chưa lưu” → lưu → đọc lại vẫn giữ nguyên; lỗi lưu không xóa lựa chọn đang sửa.
3. Chọn ảnh hợp lệ → ảnh mới hiện ngay và đọc từ profile sau reload; xóa ảnh về chữ viết tắt.
4. Google: mở modal chọn tài khoản; GitHub: chuyển tới trang ủy quyền, callback hợp lệ liên kết và trả về màn. Hủy liên kết yêu cầu modal xác nhận; khi chưa có mật khẩu thì giữ provider cuối.
5. Tạm khóa/xóa: modal nhập mật khẩu (xóa thêm `XOA`); lỗi xác nhận giữ modal, thành công đưa về `/login` cùng thông báo chính xác. Đăng nhập sau tạm khóa sẽ tự mở.

Thiết kế: giữ cấu trúc card của mockup ứng viên và các primitive/tokens đã dùng trong trang; modal có nút Hủy/Đóng, disabled khi đang gửi, trạng thái lỗi ngay tại khối liên quan. Không thêm số liệu giả/khối LinkedIn. Kiểm tra responsive tại viewport browser và ảnh chụp toàn trang trong báo cáo BE.

## Kiểm thử và giới hạn

- FE: `npx tsc --noEmit`, `CI=true npm test -- --watchAll=false`, `npm run build`.
- BE: targeted 7 test classes; API E2E 28 tình huống (bao gồm lỗi xác nhận, thu hồi token, soft delete) và browser verify UI.
- OAuth Google/GitHub thực tế chưa thể hoàn tất ở local nếu origin/redirect chưa khai báo đúng trên Google/GitHub console; Google GSI tại localhost bị chặn origin. API lỗi, modal và logic callback vẫn được kiểm thử; không tuyên bố đăng nhập OAuth end-to-end đã xác minh.
- Integration tests Testcontainers không chạy trong container dev khi thiếu Docker socket; thay bằng unit + API E2E trên stack local.
