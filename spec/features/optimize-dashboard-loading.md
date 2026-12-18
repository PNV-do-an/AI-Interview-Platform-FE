# Tối ưu cảm nhận tải dashboard — đặc tả FE

- Nhánh: `feature/optimize-dashboard-loading`; ngày đặc tả: 2026-12-18.
- Phạm vi triển khai đợt này: `/dashboard` ứng viên, khử GET dashboard admin trùng đồng thời ở shell/trang, và tải bundle theo route. Admin progressive rendering và cache dữ liệu riêng tư không thuộc đợt này.

## Mục tiêu và đường cơ sở

Giảm request GET trùng lặp/không cần thiết và thời gian người dùng phải nhìn trạng thái chờ toàn trang; cho phép khối nào có dữ liệu thì hiển thị ngay, đồng thời không tải mã trang khác ở route hiện tại. Giữ đúng quyền, số liệu thật và hành vi hiện có.

Các quan sát đầu vào **do yêu cầu cung cấp**, không phải số đo lại hay cam kết đầu ra: HTML Vercel ~0,31 giây; GET công khai BE khi ấm ~0,34 giây; một batch API dashboard đồng thời ~3–4 giây; Render Free có thể ngủ sau ~15 phút rảnh và khởi động lạnh ~1 phút. Ghi riêng lần warm/cold khi nghiệm thu; tối ưu FE không giải quyết hay bảo đảm loại bỏ cold start, cũng không lấy 0,31 giây HTML làm thời gian dashboard đã có dữ liệu.

## Hiện trạng và hợp đồng đang dùng

| Vùng | Nguồn dữ liệu / hiện trạng | Yêu cầu bảo toàn |
|---|---|---|
| `/dashboard` ứng viên | `GET /api/v1/applications/my?page=0&size=10`, `GET /api/v1/candidate-profile`, `GET /api/v1/cv`, `GET /api/v1/mock-interviews/my?page=0&size=10`, `GET /api/v1/jobs?page=0&size=5` từ `DashboardPage.tsx`; mỗi khối đọc dữ liệu tương ứng. | `data` trong `ApiResponse`; trang chỉ có 10 đơn/phiên đầu tiên và `totalElements` riêng. Không biến số đếm theo trạng thái của trang đầu thành số đếm toàn bộ; không đổi nghĩa các số hiện tại hoặc bịa aggregate mới. Hai khối năng lực/mẹo vẫn ghi rõ demo. |
| `/dashboard` workspace | `GET /api/v1/orders/my` cho thống kê đơn, các lối tắt lấy từ role. | Không chặn phần chào/lối tắt bằng request đơn hàng; không dùng cache chéo người dùng. |
| `/admin/dashboard` | `GET /api/v1/admin/dashboard?days=7\|30\|90` (ADMIN-only), `GET /api/v1/admin/audit-logs?page=0&size=12`, `GET /api/v1/admin/jobs/moderation?page=0&size=3&status=PENDING_APPROVAL`, rồi tối đa 3 request chi tiết `GET /api/v1/admin/jobs/moderation/{id}`. `AdminDashboardPage.tsx` hiện gom 3 request đầu bằng `Promise.all`, dùng một `loading`/`error`. | Dashboard/biểu đồ theo `days`, audit log, hàng chờ và chi tiết an toàn là các nguồn độc lập; chỉ render dữ liệu đã thực sự tải. Đổi khoảng 7/30/90 phải thay số đúng khoảng; chi tiết chỉ đọc các id của hàng chờ hiện tại. |
| Admin shell / public settings | `AdminLayout.tsx` gọi thêm `getDashboard(30)` lấy badge chờ duyệt, trùng với trang admin lúc `days=30`; cũng lấy `getUserStats({})`. `usePublicSettings.ts` đã có cache + single-flight trong một phiên trang cho `/api/v1/settings/public`. | Tái sử dụng kết quả admin 30 ngày ở cùng user nếu còn hợp lệ thay vì tạo 2 GET đồng thời; giữ fallback của badge khi lỗi. Không làm lại cơ chế settings đang có; không gửi thêm GET khi nhiều component cùng đọc. |
| Routing | `App.tsx` hiện import tĩnh nhiều trang public, candidate, employer, admin; `index.tsx` bật React StrictMode. | Route-level lazy loading cho các trang nặng/không ở route hiện tại với Suspense fallback hữu ích; quyền truy cập và redirect của `ProtectedRoute` không đổi; tách bundle thực tế, không chỉ đổi cú pháp import. |

## Phạm vi / không làm

- Làm: single-flight **chỉ khi request admin dashboard còn đang chờ**, khóa theo token và khoảng ngày, không cache response sau khi hoàn tất. Giữ nguyên `usePublicSettings` hiện có. Ứng viên đọc từng nguồn theo khối với loading/empty/error/retry riêng, refetch trên mount/retry; không lưu response private vào cache chung. Chia bundle theo route và đo kết quả cùng điều kiện.
- Dữ liệu biến động (đơn ứng tuyển, phiên luyện, CV, hồ sơ, chỉ số admin) được đọc lại khi vào trang hoặc retry; logout/đổi user không dùng lại response cũ. Giữ luồng refresh token/401 hiện có.
- Không làm: mua Render/Vercel/database/cache dịch vụ, tăng gói, ping định kỳ/keepalive để đánh thức server, fake data, đổi số demo thành số thật, thay đổi hợp đồng API không cần thiết, thêm endpoint thống kê mới để suy diễn số toàn cục, cam kết tốc độ cố định hay giải quyết cold start bằng thủ thuật.

## Acceptance criteria FE (Given / When / Then)

 1. **Không nhân request:** Given ADMIN đăng nhập và mở `/admin/dashboard` mặc định, When shell và trang cùng cần `getDashboard(30)` *đồng thời*, Then chỉ có một GET đang chờ cho cùng phiên/query; sau khi request hoàn tất, lần đọc sau vẫn refetch. Thay `days` tạo request đúng query khác. `usePublicSettings` đã có single-flight; không thay đổi cơ chế này.
2. **Hiển thị từng khối:** Given API ứng viên `/mock-interviews/my` bị trì hoãn/lỗi trong khi `/applications/my` đã trả về, When mở `/dashboard`, Then phần đơn hiển thị giá trị thật/empty tương ứng mà không chờ lịch sử luyện; khối luyện thể hiện loading/error và có retry đúng nguồn; CV, hồ sơ, jobs, chào và lối tắt vẫn dùng được. Given jobs không có dữ liệu hoặc lỗi, Then không có tin tuyển dụng giả.
3. **Phạm vi admin:** Đợt này chỉ khử request dashboard trùng đồng thời, chưa tách `Promise.all`/loading/error của `AdminDashboardPage`. Đây là bước tiếp theo nếu đo admin cho thấy chậm; không tuyên bố admin đã render từng khối độc lập.
4. **Tính mới & bảo mật:** Given user cập nhật CV/đơn/phiên, When quay lại dashboard/tải lại nguồn lỗi, Then nguồn liên quan được GET lại; không cache dữ liệu riêng tư sau request hoàn tất. Given logout rồi login bằng account khác, When vào dashboard, Then không xuất hiện dữ liệu hoặc response account trước; lỗi 401/403 không bị biến thành empty hợp lệ.
5. **Code splitting thật:** Given build production, When load `/` hoặc `/login`, Then JS riêng cho trang dashboard/admin và các route nặng không thuộc đường đi hiện tại không nằm trong initial route bundle; When điều hướng vào các trang đó, Then tải chunk đúng, có fallback trong lúc chờ, không mất guard, redirect, deep-link hay 404. Kiểm tra asset network/build output trước–sau, không giả định tổng bytes hay thời gian luôn giảm trên mọi mạng.
6. **Nghiệm thu đo được:** Given cùng tài khoản/dữ liệu, thiết bị/mạng và trạng thái BE warm, When so sánh trước–sau bằng Network + mốc render từng khối (ít nhất một lần warm và một lần idle/cold riêng), Then ghi request count theo URL/query, request trùng, JS initial/chunks, thời điểm khối đầu có dữ liệu và lúc các khối xong, lỗi/timeout; nêu sự khác biệt quan sát được và giới hạn. Không đặt ngưỡng tốc độ tuyệt đối từ các con số baseline.

## Ghi chú quyết định

- Ưu tiên khử duplicate ở FE và progressive rendering ứng viên trước; BE chỉ tối ưu truy vấn có bằng chứng (xem AC BE). Không thêm cache response private hay sửa cache public settings trong đợt này.
- Một response `/applications/my`/`mock-interviews/my` phân trang không đủ để tính số theo trạng thái trên toàn hệ thống; phạm vi này không bổ sung endpoint aggregate. Kiểm tra không gắn nhãn “toàn bộ” cho số tính từ 10 dòng đầu.
