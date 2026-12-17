# Google login không mở bước chọn tài khoản

- Type: bug
- Scope: frontend (Login/Register)
- Branch: `fix/google-login`
- Date: 2026-12-17
- Status: ready for review; not deployed or merged

## Requirement and evidence

Người dùng báo bấm Google trên staging và localhost không mở bước chọn tài khoản. Trên staging, `GET /api/v1/auth/google/client-id` trả HTTP 200 và Google Identity Services (GSI) đã tạo iframe; mã FE cũ phủ nút giả lên iframe được đặt `opacity-0`. Đây là nguyên nhân nghi ngờ, **chưa được xác nhận bằng kiểm thử đăng nhập end-to-end**. Local backend không sẵn sàng do database dev có failed Flyway migration V23; lỗi local 502/CORS không chứng minh backend OAuth bị lỗi.

## Acceptance criteria

Xem `acceptance-criteria.md`. Giữ nguyên chính sách tài khoản, xác minh ID token và các luồng email/password, GitHub. Không sửa database/migration V23 trong task này.

## Implementation

- `src/views/components/GoogleSignInButton.tsx`: dùng chung cho Login/Register; render nút GSI hiển thị trực tiếp, không còn iframe trong suốt hoặc nút giả chồng lên. Chuyển sang trạng thái sẵn sàng khi iframe xuất hiện; nếu SDK không tải hoặc không tạo iframe trong 8 giây, giữ nút fallback để người dùng nhận thông báo không khả dụng khi bấm.
- `src/views/pages/LoginPage.tsx`, `src/views/pages/RegisterPage.tsx`: dùng component chung và giữ callback `loginWithGoogle` cũ; Login tiếp tục dùng lựa chọn “Ghi nhớ đăng nhập”, Register tiếp tục bật ghi nhớ.
- `src/views/components/GoogleSignInButton.test.tsx`: kiểm tra callback, thiếu client ID, SDK tải lỗi, iframe không xuất hiện và SDK treo.
- `spec/features/google-login-fix.md`, `spec/INDEX.md`: mô tả phạm vi và điểm kiểm thử còn thiếu.
- Không thay đổi mã nguồn BE, API hoặc dữ liệu.

## Review

Reviewer không phát hiện Critical/High. Góp ý Medium: `renderButton` có thể không tạo iframe nhưng UI vẫn bỏ fallback; đã sửa bằng việc chờ iframe và timeout 8 giây. Unit test không thể chứng minh popup thật mở trong trình duyệt; cần kiểm chứng sau triển khai.

## Verification

- `npx tsc --noEmit`: pass.
- `npm run build`: pass; cảnh báo ESLint đã tồn tại ở các file khác/đoạn không thuộc bản sửa.
- `CI=true npm test -- --watch=false --runInBand --silent`: 8 suites, **43/43 tests pass**.
- `git diff --check`: pass (chỉ có cảnh báo Git về LF/CRLF của working copy).
- Chưa kiểm chứng Google account chooser, `POST /auth/google` hoặc đăng nhập thành công trên staging với mã mới vì chưa deploy. Không lưu/log ID token.
- Local end-to-end bị chặn vì backend Spring Boot không khởi động do Flyway V23; container chạy không đồng nghĩa ứng dụng sẵn sàng.

## Follow-up

Sau khi người dùng review và cho phép merge/triển khai, kiểm tra nút thực tế trên staging ở `/login` và `/register`, mở account flow và đăng nhập với tài khoản thử được phép; nếu thất bại, thu thập lỗi đã lược token để xác định có cần sửa cấu hình OAuth hay backend. **Không merge task này khi chưa được yêu cầu.**
