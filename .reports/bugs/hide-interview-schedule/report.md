# Ẩn lịch phỏng vấn khỏi giao diện

- Type: bug
- Scope: FE
- Repo: AI-Interview-Platform-FE
- Branch: fix/hide-interview-schedule
- Slug: hide-interview-schedule
- Date: 2026-12-17
- Status: Partial (chưa merge/triển khai tại thời điểm viết)

## 1. Requirement
Ẩn tính năng lịch phỏng vấn khỏi giao diện ứng viên và nhà tuyển dụng; giữ API và dữ liệu lịch cũ. Không ẩn tính năng luyện phỏng vấn AI.

## 2. Acceptance Criteria
| # | Acceptance Criterion | Status | Notes |
|---|---|---|---|
| 1 | Không còn liên kết menu/footer tới lịch đã tắt | Done | CandidateLayout, EmployerLayout |
| 2 | Dashboard, đơn ứng tuyển và cài đặt tài khoản không hiển thị khối lịch | Done | Giữ trạng thái đơn trong tiến trình tuyển dụng |
| 3 | Không còn toggle nhắc lịch trong cài đặt admin | Done | Không thay đổi cấu hình lưu ở backend |
| 4 | Không xóa API/dữ liệu; luyện phỏng vấn AI vẫn hiện | Done | Chỉ thay đổi FE |

## 3. Design
- UX/UI: not needed; loại bỏ các lối vào và khối lịch đang dẫn tới route đã tắt.
- Visual design: not needed; lưới chỉ số tự co từ bốn xuống ba cột.
- Key decisions: Không xóa trạng thái SCHEDULED hoặc nội dung luyện phỏng vấn AI.

## 4. Implementation Summary
Ẩn menu, footer, lối tắt, khối lịch và tùy chọn nhắc lịch; trang lịch đã không đăng ký route trước thay đổi này.

## 5. File Changes
| Status | File | Description |
|---|---|---|
| Modified | src/views/layout/CandidateLayout.tsx; src/views/layout/EmployerLayout.tsx | Bỏ đường dẫn tới lịch |
| Modified | src/views/pages/DashboardPage.tsx; src/views/pages/MyApplicationsPage.tsx | Bỏ khối lịch, giữ tiến trình đơn |
| Modified | src/views/pages/CandidateAccountPage.tsx; src/views/pages/AdminSystemSettingsPage.tsx | Ẩn nhắc lịch |
| Modified | src/views/pages/NotificationsPage.tsx; src/views/pages/AdminUserDetailPage.tsx | Chỉnh nội dung không còn quảng bá lịch |

## 6. Review Results
- Verdict: Approve for FE-only change.
- Critical/High: Không phát hiện. Route lịch đã tắt từ trước; không còn liên kết điều hướng đang hoạt động tới chúng.
- Risk: Lịch đã lưu vẫn tồn tại ở backend nhưng không được hiển thị trong portal sau khi triển khai.

## 7. Testing Results
### Unit/Build Tests
- `npx tsc --noEmit`: pass.
- `npm run build`: pass, có cảnh báo lint đã tồn tại ở nhiều file.
- `CI=true npm test -- --watch=false --runInBand`: 7 suites, 38 tests pass; một số cảnh báo React Testing Library.
- `git diff --check`: pass.

### API Tests
- Not applicable: không sửa API.

### Docker Rebuild
- `.\dev.ps1 restart -Build`: pass; build lại ảnh FE/BE, DB healthy và các container đã khởi động. Volume DB được giữ.

## 8. Open Issues / Follow-ups
- Merge PR vào `dev` và kiểm tra CI. Chưa kiểm tra giao diện trên staging sau triển khai.
