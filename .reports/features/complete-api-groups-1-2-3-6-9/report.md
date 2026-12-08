# Hoàn thiện nối FE cho API groups 1, 2, 3, 6, 9

- Type: feature
- Scope: FE
- Repo: AI-Interview-Platform-FE
- Branch: `feature/complete-api-groups-1-2-3-6-9`
- Slug: `complete-api-groups-1-2-3-6-9`
- Date: 2026-12-08
- Status: Partial

## 1. Requirement

Nối FE các API còn thiếu theo `D:\api-inventory-excluding-study-program.md` cho nhóm 1, 2, 3, 6, 9 (FE-only, không đổi contract BE). Mở lại các route đã tạm tắt `/my-slots`, `/my-slots/calendar`, `/my-bookings`, `/my-interviews`, `/mentor-pricing`, `/mentors`. Tuân thủ `spec/conventions/frontend-ui.md`.

## 2. Acceptance Criteria

| # | Acceptance Criterion | Status | Notes |
|---|---|---|---|
| AC1 | Group 1: bổ sung UI đăng nhập GitHub (lấy client-id + gọi login GitHub) | Done | Thêm nút GitHub + luồng OAuth redirect/callback trên `LoginPage`; nút GitHub trên `RegisterPage` (callback trả về `/login`). Dùng endpoint có sẵn `GET /api/v1/auth/github/client-id`, `POST /api/v1/auth/github`. Không thêm UI riêng cho `GET /auth/me` (optional). |
| AC2 | Group 2: nối các API CV/Cover Letter còn thiếu | Done | `CvAnalyzerPage`: thêm phân tích CV bằng văn bản dán (`POST /api/v1/cv/parse-text`). `CvBuilderPage`: tạo CV bằng AI (`POST /api/v1/generated-cvs/generate`), mở chi tiết CV đã lưu (`GET /api/v1/generated-cvs/{id}`), sửa nội dung CV AI (`PATCH /api/v1/generated-cvs/{id}`). `CoverLettersPage`: mở chi tiết thư (`GET /api/v1/cover-letters/{id}`). |
| AC3 | Group 3: nối API job/application/slot còn thiếu | Done | Service/controller: withdraw job, unschedule/reschedule application, admin applications, application detail, job funnel, update slot. UI: `JobDetailPage` chuyển từ mock sang dữ liệu thật + apply (`GET /jobs/{id}`, `POST /applications/jobs/{jobId}`); `MyJobsPage` thêm rút tin PENDING_APPROVAL + phễu ứng tuyển; `MyInterviewsPage` thêm đổi lịch/huỷ lịch; `MySlotsPage` + `InterviewCalendarPage` thêm sửa khung giờ (`PUT /slots/{id}`). |
| AC4 | Group 6: nối API admin commerce/positions/import còn thiếu | Done | Thêm trang admin: `AdminOrdersPage` (`GET /orders/admin/all`, `GET /orders/{id}`), `AdminWithdrawalsPage` (`GET/approve/reject /withdrawals/admin/*`), `AdminPositionsPage` (CRUD `/admin/positions`, extract-skills, đổi trạng thái). `JobApprovalPage` thêm panel cào/import TopCV/ITviec (single/batch/auto). |
| AC5 | Group 9: bật lại route đã tạm tắt | Done | Mở lại route `/mentors`, `/my-slots`, `/my-slots/calendar`, `/my-bookings`, `/my-interviews`, `/mentor-pricing` trong `App.tsx`; bật lại nav tương ứng ở `EmployerLayout`/`CandidateLayout`. |
| AC6 | Điều hướng admin cho màn mới | Done | Thêm nav `Đơn hàng` (ADMIN+STAFF), `Yêu cầu rút tiền` (ADMIN), `Danh mục vị trí` (ADMIN) trong `AdminLayout`; thêm route admin tương ứng. |
| AC7 | Kiểm tra type/build và rebuild Docker dev | Done (có lưu ý) | `npx tsc --noEmit` pass. Docker dev rebuild (`docker compose -f docker-compose.dev.yml up -d --build --force-recreate`) thành công, containers up. Tại thời điểm kiểm tra ngay sau rebuild, FE dev server đang khởi động và BE đang compile/run (chưa trả HTTP sẵn sàng), không phải lỗi compile FE. |

## 3. Implementation Summary

- **Models/services/controllers**: mở rộng `Program.model.ts` (ApplicationDetail/Timeline/Funnel) và `AdminConsole.model.ts` (AdminPosition/PositionRequest); bổ sung method ở `program.service.ts`, `cv.service.ts`, `admin.service.ts`; cập nhật `useEmployerJobController`, `useCandidateController`, `useSlotController`, `useCvController`.
- **Candidate/Employer UI**: `JobDetailPage` dùng dữ liệu thật + form ứng tuyển; `MyJobsPage` có withdraw + funnel; `MyInterviewsPage` có reschedule/unschedule; `MySlotsPage`/`InterviewCalendarPage` có edit slot.
- **CV/Cover Letter**: thêm parse-text, generate AI CV, load/edit AI CV content, load cover letter detail.
- **Admin UI**: thêm trang Orders/Withdrawals/Positions theo `adminKit`; bổ sung import TopCV/ITviec ở màn kiểm duyệt JD.
- **Routing/nav**: mở lại route booking/mentor/slot đã tắt; thêm route + nav admin mới.

## 4. File Changes

| Status | File | Description |
|--------|------|-------------|
| M | `src/App.tsx` | Mở lại routes mentor/slots/bookings/interviews; thêm routes admin orders/withdrawals/positions. |
| M | `src/controllers/useCandidateController.ts` | Thêm `unscheduleApplication`, `rescheduleApplication`. |
| M | `src/controllers/useCvController.ts` | Thêm parse-text, load generated CV, generate AI CV, update AI content, fetch letter detail. |
| M | `src/controllers/useEmployerJobController.ts` | Thêm withdraw, funnel, application detail. |
| M | `src/controllers/useSlotController.ts` | Thêm `updateSlot`. |
| M | `src/models/AdminConsole.model.ts` | Thêm `AdminPosition`, `PositionRequest`. |
| M | `src/models/Program.model.ts` | Thêm application detail/timeline/funnel types. |
| M | `src/services/admin.service.ts` | Thêm import TopCV/ITviec auto + positions CRUD/extract/change status. |
| M | `src/services/cv.service.ts` | Thêm parse-text, generate CV, patch content, get letter detail. |
| M | `src/services/program.service.ts` | Thêm withdraw/unschedule/reschedule/admin list/detail/funnel. |
| M | `src/views/layout/AdminLayout.tsx` | Thêm nav Đơn hàng / Rút tiền / Danh mục vị trí. |
| M | `src/views/layout/CandidateLayout.tsx` | Bật lại nav lịch phỏng vấn. |
| M | `src/views/layout/EmployerLayout.tsx` | Bật lại nav slot/lịch/booking/mentor pricing. |
| M | `src/views/pages/CvAnalyzerPage.tsx` | Thêm phân tích CV từ text dán. |
| M | `src/views/pages/CvBuilderPage.tsx` | Thêm tạo CV AI, mở/sửa nội dung CV AI. |
| M | `src/views/pages/InterviewCalendarPage.tsx` | Thêm sửa khung giờ. |
| M | `src/views/pages/JobApprovalPage.tsx` | Thêm panel import/cào JD TopCV/ITviec. |
| M | `src/views/pages/JobDetailPage.tsx` | Viết lại từ mock sang trang chi tiết thật + ứng tuyển. |
| M | `src/views/pages/LoginPage.tsx` | Thêm đăng nhập GitHub (client-id + OAuth callback). |
| M | `src/views/pages/MyInterviewsPage.tsx` | Thêm đổi lịch/huỷ lịch phỏng vấn. |
| M | `src/views/pages/MyJobsPage.tsx` | Thêm rút tin PENDING_APPROVAL + phễu ứng tuyển. |
| M | `src/views/pages/MySlotsPage.tsx` | Thêm sửa khung giờ. |
| M | `src/views/pages/RegisterPage.tsx` | Thêm nút GitHub OAuth (callback qua `/login`). |
| A | `src/views/pages/AdminOrdersPage.tsx` | Trang admin đơn hàng. |
| A | `src/views/pages/AdminPositionsPage.tsx` | Trang admin danh mục vị trí. |
| A | `src/views/pages/AdminWithdrawalsPage.tsx` | Trang admin duyệt rút tiền. |

## 5. Review Results

- Verdict: Request changes (minor, non-blocking cho compile)
- Findings:
  - **Medium** (`src/views/pages/CvBuilderPage.tsx`): CV AI đang hiển thị/sửa `content` dạng text thuần (`whitespace-pre-wrap` + textarea). Nếu BE trả HTML/markdown rich content thì preview sẽ không render như HTML. Cần xác nhận format `content` thực tế từ BE khi chạy end-to-end.
  - **Medium** (`src/views/layout/AdminLayout.tsx`): mục `Đơn hàng` dùng icon `receipt_long` trùng với `Nhật ký kiểm toán`; chỉ là cosmetic, không ảnh hưởng chức năng.
  - **Low** (`src/views/pages/LoginPage.tsx`, `RegisterPage.tsx`): GitHub OAuth dùng `sessionStorage` state + redirect về `/login`; phụ thuộc cấu hình GitHub OAuth app redirect URI đúng `${origin}/login`.
  - **Low** (`src/views/pages/JobApprovalPage.tsx`, `InterviewCalendarPage.tsx`): file có mojibake text sẵn có; đã tránh rewrite hàng loạt, chỉ chèn nhãn ngắn ASCII/tiếng Việt cần thiết.
  - **Low**: chưa có test tự động FE cho các luồng mới (project hiện không có test UI cho các màn này).

## 6. Testing Results

### Unit/Build Tests

- Command: `npx tsc --noEmit` (workdir: `AI-Interview-Platform-FE`)
- Result: PASS (exit code 0, no TS errors)

### Docker rebuild

- Command: `docker compose -f docker-compose.dev.yml up -d --build --force-recreate` (workdir: `D:\AI-Interview-Platform`)
- Result: PASS (images built, containers recreated/started: `aiinterview-db-dev` healthy, `aiinterview-backend-dev` started, `aiinterview-frontend-dev` started)

### Runtime smoke (post-rebuild)

- FE `http://localhost:3000`: chưa sẵn sàng ngay sau recreate (dev server đang khởi động / timeout khi kiểm tra sớm).
- BE `http://localhost:8080/actuator/health`: chưa sẵn sàng ngay sau recreate (backend đang compile `spring-boot:run`).
- Ghi chú: cần đợi BE/FE boot xong rồi smoke các màn mới bằng tài khoản seed.

### API Tests (if applicable)

- Không chạy API test mới trong phiên này (FE-only). Các endpoint liên quan đã được smoke GET trước đó trong phiên (theo checkpoint) và wiring UI bám đúng path/shape đã kiểm tra từ BE source.

## 7. Open Issues / Follow-ups

- Cần smoke thủ công trên trình duyệt sau khi BE/FE boot xong: GitHub login redirect/callback, parse-text CV, generate/edit AI CV, cover letter detail, withdraw/funnel, reschedule/unschedule, slot edit, admin orders/withdrawals/positions/import.
- Xác nhận format `GeneratedCv.content` từ BE (plain text/markdown/HTML) để chỉnh preview AI CV cho đúng.
- Xem xét thêm UI cho `GET /auth/me` nếu cần đồng bộ hồ sơ đăng nhập (hiện optional, chưa có màn hình riêng).
- Chưa chạy Step 6 (commit/push/MR/merge) vì user chưa yêu cầu "gộp nhánh".
