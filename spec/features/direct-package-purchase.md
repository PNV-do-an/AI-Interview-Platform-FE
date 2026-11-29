# direct-package-purchase — Mua gói trực tiếp (không qua nạp tiền)

Trạng thái: `implemented` (FE xong; còn 1 open item phía BE — xem §6.1 và report)
Người/phiên tạo: 2026-11-29, branch `feature/direct-package-purchase`
Mockup nguồn: không có màn mockup mới. Tái dùng các màn/route hiện có `/packages`, `/my-orders`, `/payments`, `/payment/payos/result` (bộ mockup employer `organization_billing_settings` + payOS redirect). Token design system: `ai_interview_career_nexus/DESIGN.md` (chung với admin/candidate).
Slug: `direct-package-purchase`. Report type: `feature`.

## 1. Mục tiêu

Người dùng (ứng viên nâng cấp tài khoản AI và nhà tuyển dụng mua gói dịch vụ tuyển dụng) mua một gói bằng cách thanh toán trực tiếp qua payOS, không còn bước nạp tiền vào ví rồi dùng số dư ví để `payOrder`. Toàn bộ code chỉ phục vụ tính năng nạp tiền (top-up) bị gỡ khỏi frontend. Kết quả mong đợi: bấm "Mua gói" → tạo đơn hàng → chuyển sang cổng payOS → sau khi payOS xác nhận, đơn chuyển `PAID` và gói được kích hoạt; không còn màn `/wallet`, không còn số dư ví, không còn nút "Nạp tiền".

## 2. Phạm vi / Không làm

- Làm:
  - Gỡ màn hình và luồng nạp tiền: `WalletPage`, route `/wallet`, nav "Nạp tiền vào ví", wallet balance card trên `DashboardPage`/`PackagesPage`/`PaymentsPage`/`PaymentResultPage`.
  - Gỡ model/service/controller chỉ dùng cho top-up: `Wallet`, `TopupRequest`, `TopupWebhookRequest`, `PaymentService.getWallet/topup/topupWebhook/upgradeAccount` (nếu không còn người dùng), `PAYOS_TOPUP` label.
  - Đổi `PackagesPage` (cả candidate upgrade plans và employer service packages) và `MyOrdersPage` từ "tạo đơn `WALLET` + `payOrder` ví" sang tạo đơn `PAYOS` + redirect payOS.
  - Giữ `PaymentResultPage` để đối soát payOS, nhưng đổi từ "nạp tiền thành công" sang "thanh toán gói thành công", bỏ `sessionStorage` key `payment:pending-topup`.
  - Cập nhật `PaymentsPage` thành trung tâm theo dõi đơn/gói, bỏ quick action nạp tiền và số dư ví.
- Không làm:
  - Không đụng `WithdrawalsPage` / rút tiền (vẫn theo hợp đồng BE hiện có; nếu BE rút tiền phụ thuộc ví, xem rủi ro).
  - Không thay đổi quản trị gói (`PackageManagementPage`, `/admin/packages`).
  - Không thêm aggregate/analytics mới.
  - Không tự chế endpoint BE; nếu thiếu hợp đồng direct checkout thì dừng ở bước gỡ top-up và đánh dấu `BLOCKED`.

## 3. API thật dùng được (hiện có)

| Endpoint | Method | Response liên quan | Ghi chú |
|---|---|---|---|
| `/api/v1/packages` | GET | `ServicePackage[]` (`id,name,description,price,durationDays,jobPostLimit,features,active,createdAt`) | Đã dùng |
| `/api/v1/packages/all` | GET | `ServicePackage[]` | Admin |
| `/api/v1/orders` | POST | `Order` (`id,orderCode,packageId,packageName,amount,status,paymentMethod,createdAt,paidAt`) | Body `{packageId, paymentMethod}`; FE gửi `paymentMethod='PAYOS'` |
| `/api/v1/orders/my` | GET | `Order[]` | Đã dùng |
| `/api/v1/orders/{id}` | GET | `Order` | Đã dùng |
| `/api/v1/orders/{id}/pay` | POST | `Order` | BE đã bỏ trừ ví, chỉ đánh dấu `PAID` (xem BE report `payment-direct-purchase`) |
| `/api/v1/orders/{id}/cancel` | POST | `Order` | Đã dùng |
| `/api/v1/payment/payos/create` | POST | `PaymentCreateResponse` (`checkoutUrl, orderCode, qrCode`) | Body `{amount, description}`; FE gửi `DH{orderId}` (BE chuẩn hoá 9 ký tự) |
| `/api/v1/payment/payos/status` | GET | `PayosPaymentStatus` (`orderCode,status,amount,paymentLinkId`) | Đối soát payOS |
| `/api/v1/wallet/me` | GET | `Wallet` | **Đã gỡ khỏi FE** (chỉ top-up/display) |
| `/api/v1/wallet/topup` | POST | `Wallet` | **Đã gỡ khỏi FE + BE** |
| `/api/v1/wallet/upgrade` | POST | `{wallet?}` | **Đã gỡ khỏi FE** (không còn caller) |
| `/api/v1/wallet/webhook/topup` | POST | `string` | **Đã gỡ khỏi FE + BE** |

## 4. Ánh xạ field thật → UI (sau thay đổi)

| Thành phần UI | Nguồn dữ liệu | Xử lý khi trống |
|---|---|---|
| Card gói dịch vụ (`PackagesPage` employer) | `ServicePackage.price`, `durationDays`, `jobPostLimit`, `features`, `description`, `active` | `description` trống → `Gói sử dụng trong {durationDays} ngày` |
| Card nâng cấp ứng viên (`PackagesPage` candidate) | Hằng số FE `UPGRADE_PLANS` (`monthlyPrice`, features) — **không có endpoint gói AI** | Nếu bỏ nâng cấp ví, cần BE direct upgrade hoặc bỏ khối |
| Bảng đơn hàng (`MyOrdersPage`, `PaymentsPage`) | `Order.orderCode`, `packageName`, `amount`, `status`, `paymentMethod`, `createdAt`, `paidAt` | `paymentMethod` trống → `—` |
| Trạng thái đơn | `Order.status` ∈ `PENDING/PAID/CANCELLED` qua `ORDER_STATUS_LABELS` | — |
| Modal xác nhận thanh toán | `Order.orderCode`, `packageName`, `amount` | — |
| Kết quả thanh toán (`PaymentResultPage`) | `PayosPaymentStatus.status`, `amount`, `orderCode` | pending → polling `getPayosStatus` |
| Badge phương thức | `PAYMENT_METHOD_LABELS[Order.paymentMethod]` | fallback raw value / `—` |

## 5. Khối mockup / code BỎ + lý do

- Màn `/wallet` (`WalletPage.tsx`) toàn bộ — tính năng nạp tiền bị xoá theo yêu cầu.
- Card "Số dư khả dụng" / "Số dư ví" trên `DashboardPage`, `PackagesPage`, `PaymentsPage`, `PaymentResultPage` — không còn ví sau khi mua trực tiếp; `Wallet.availableBalance` không còn được FE đọc.
- Nút/link "Nạp tiền", "Nạp tiền vào ví", "Nạp thêm tiền" — không còn màn nạp tiền.
- `PaymentResultPage` phần "Số dư khả dụng" và copy "Nạp tiền thành công" — đổi sang kết quả thanh toán gói; bỏ `sessionStorage` `payment:pending-topup`.
- `TopupRequest`, `TopupWebhookRequest`, `Wallet` interface trong `Payment.model.ts` — không còn caller sau khi gỡ trên.
- `PaymentService.getWallet`, `topup`, `topupWebhook`, `upgradeAccount` — endpoint chỉ phục vụ nạp tiền/nâng cấp qua ví.
- `PAYOS_TOPUP` trong `PAYMENT_METHOD_LABELS` — không còn phương thức top-up.
- Candidate upgrade plans dùng `upgradeAccount` + ví — nếu BE chưa có direct upgrade, khối này phải bị gỡ hoặc đánh dấu `BLOCKED` (không được giữ số dư ví giả).

## 6. Việc backend cần làm (BE gaps)

Trạng thái sau khi BE `payment-direct-purchase` merge:

1. **Direct checkout cho đơn hàng:** ✅ BE giữ `POST /api/v1/payment/payos/create` nhận `{amount, description}`; FE tạo đơn `PAYOS` rồi tạo link payOS với `description = DH{orderId}`, redirect `checkoutUrl`. `OrderServiceImpl.pay()` không còn trừ ví.
   - ⚠️ **Open item (Critical):** `pay()` hiện chỉ đánh dấu `PAID` mà **không kiểm tra** `orderCode`/`amount` payOS có khớp đơn hàng. FE đang là nguồn tin cậy (mapping `sessionStorage`). Cần BE validate trước khi coi là an toàn.
2. **Mô tả payOS 9 ký tự:** ✅ FE gửi `DH{orderId}` và tự cắt còn 9 ký tự (`checkout.service.ts`); BE vẫn chuẩn hoá thêm.
3. **Candidate upgrade plans:** ⚠️ Chưa có endpoint direct upgrade. FE đã **tạm khoá** nút nâng cấp ("Liên hệ hỗ trợ") và sửa copy; chưa nối được luồng mua thật.
4. **Rút tiền:** Không đổi ở FE; `WithdrawalsPage` không đọc ví. Cần BE xác nhận withdrawals không phụ thuộc ví.
5. **Webhook/return:** ✅ BE verify signature + đối soát `orderCode`/`amount`; FE gọi `getPayosStatus` để xác nhận rồi `payOrder`.

## 7. Test cases / Acceptance Criteria

### Acceptance Criteria (testable)

1. **AC-1 — Không còn màn nạp tiền:** Route `/wallet` không còn trong `App.tsx`; truy cập `/wallet` trả 404/redirect đã định (không render `WalletPage`). `WalletPage.tsx` bị xoá; `grep -rn "WalletPage" src/` không còn kết quả.
2. **AC-2 — Không còn top-up service/model:** `grep -rn "TopupRequest\|TopupWebhookRequest\|getWallet\|topupWebhook\|/wallet/topup\|/wallet/webhook/topup" src/` không còn kết quả; `Payment.model.ts` không còn `interface Wallet` (nếu đã gỡ hoàn toàn) và `payment.service.ts` không còn method top-up.
3. **AC-3 — Không còn số dư ví trên UI:** `DashboardPage`, `PackagesPage`, `PaymentsPage`, `PaymentResultPage` không gọi `PaymentService.getWallet()` và không render `wallet.availableBalance` (grep không còn `availableBalance`).
4. **AC-4 — Navigation sạch:** `EmployerLayout`, `CandidateLayout`, `DashboardPage` (role workspace) không còn link "Nạp tiền vào ví"/`/wallet`; quick action trung tâm thanh toán không có nút nạp tiền.
5. **AC-5 — Mua gói employer trực tiếp:** Trên `/packages` (employer), bấm "Mua gói" cho một `ServicePackage` active → FE gọi tạo đơn với `paymentMethod='PAYOS'` (hoặc endpoint direct checkout mới) → redirect sang `checkoutUrl` từ `PaymentCreateResponse`; không còn modal "Thanh toán từ ví" và không gọi `OrderService.payOrder`.
6. **AC-6 — Thanh toán đơn đang chờ trực tiếp:** Trên `/my-orders` và `/payments`, bấm "Thanh toán" cho đơn `PENDING` → redirect sang payOS checkout cho đơn đó; không gọi `payOrder` trừ ví.
7. **AC-7 — Kết quả thanh toán gói:** Sau payOS redirect về `/payment/payos/result?orderCode=...`, trang gọi `getPayosStatus(orderCode)` và hiển thị `SUCCESS/FAILED/PENDING` đúng; khi `SUCCESS`, hiển thị số tiền `PayosPaymentStatus.amount` và mã giao dịch; không hiển thị "Số dư khả dụng" ví.
8. **AC-8 — Hủy đơn vẫn hoạt động:** Đơn `PENDING` có thể `cancelOrder`; sau huỷ không còn nút thanh toán và trạng thái `CANCELLED` render qua `ORDER_STATUS_LABELS`.
9. **AC-9 — Không còn copy top-up:** Không còn chuỗi "Nạp tiền thành công", "Nạp tiền vào ví", "Wallet Checkout", "payment:pending-topup" trong `src/`.
10. **AC-10 — Candidate upgrade không dùng ví:** Khối nâng cấp ứng viên hoặc được chuyển sang direct checkout, hoặc bị gỡ; không gọi `PaymentService.upgradeAccount` nếu endpoint ví đã gỡ (grep không còn `upgradeAccount` trừ khi BE direct).
11. **AC-11 — Build xanh:** `cd frontend && npx tsc --noEmit` pass; `grep -rn "style={{" src/views/pages/PackagesPage.tsx src/views/pages/PaymentsPage.tsx src/views/pages/MyOrdersPage.tsx` không có inline style mới.
12. **AC-12 — Role/guard không đổi:** `/packages`, `/my-orders`, `/payments` vẫn guard đúng role hiện có; không tạo 403 mới.

## 8. Cách đã verify (kế hoạch)

- Chạy `npx tsc --noEmit` sau khi gỡ.
- Grep các từ khóa top-up (AC-2, AC-3, AC-9).
- Mở route với tài khoản employer/user: `/packages`, `/my-orders`, `/payments`, `/payment/payos/result?orderCode=...`; kiểm tra không còn wallet card và nút "Mua gói" gọi đúng endpoint (Network tab).
- Nếu chưa có BE direct checkout: chỉ verify gỡ top-up + tsc; đánh dấu direct checkout `BLOCKED`.

## 9. Câu hỏi mở cho anh Huy / BE (đã chốt)

1. ✅ Hợp đồng direct checkout: giữ `POST /api/v1/payment/payos/create` + `POST /orders/{id}/pay` (không trừ ví). FE map `payOS orderCode → orderId` ở `sessionStorage`.
2. ⏳ Candidate upgrade plans: tạm khoá, chưa có endpoint direct upgrade. Cần quyết định nối vào `/packages` hay gỡ hẳn.
3. ✅ `/wallet` trả 404 (không thêm redirect).
4. ✅ `WithdrawalsPage` không đọc ví ở FE; BE cần xác nhận không phụ thuộc số dư ví.
5. ✅ Copy dùng "Thanh toán" / "Trung tâm thanh toán".

## 10. Thứ tự triển khai khuyến nghị

1. Chốt hợp đồng BE direct checkout (mục 9.1) — blocker.
2. Gỡ top-up code an toàn: `WalletPage`, route `/wallet`, wallet state/cards/nav/copy; giữ `PaymentResultPage` khung verify.
3. Gỡ model/service top-up (`Wallet`, `Topup*`, `getWallet/topup/topupWebhook/upgradeAccount`) nếu BE xác nhận không còn caller (mục 9.4).
4. Chuyển `PackagesPage` + `MyOrdersPage` + `PaymentsPage` sang direct checkout theo hợp đồng BE.
5. Adapt `PaymentResultPage` copy + bỏ `pending-topup`.
6. Xử lý candidate upgrade plans (chuyển hoặc gỡ).
7. `tsc --noEmit`, grep, smoke DOM các route trên.

## Kết quả verify

Verify ngày 2026-11-29 trên branch `feature/direct-package-purchase`:

- `npx tsc --noEmit` → pass (không lỗi).
- `npx eslint` trên 10 file thay đổi → 0 error; còn 1 warning **có sẵn** `MySlotsPage.tsx:9 'BTN_SECONDARY' is assigned a value but never used` (file chỉ đổi icon/label).
- Grep `WalletPage|Topup|topup|getWallet|availableBalance|payment:pending-topup|Wallet Checkout|upgradeAccount|/wallet|Nạp tiền|Số dư|account_balance_wallet` trong `src/`:
  - 0 hit cho toàn bộ từ khoá top-up/wallet.
  - Chỉ còn `payment:pending-orders` (key mới, hợp lệ) trong `src/services/checkout.service.ts` và 1 hit `account_balance_wallet` trong chuỗi HTML mock của `MentorsPage.tsx` (không liên quan thanh toán).
- `npm run build` (CI=true) vẫn fail vì các warning **có sẵn** ở `MyJobsPage.tsx` (BOM), `PublicPricingPage`, `RegisterPage`, `RubricStudioPage`, `StudyProgramDetailPage`, `TwoFactorPage` — không phát sinh từ feature này.
- Reviewer subagent verdict: **Request changes** → đã xử lý toàn bộ finding FE trừ Critical #1 (phụ thuộc BE).

| AC | Kết quả | Ghi chú |
|---|---|---|
| AC-1 | ✅ | `/wallet` route + `WalletPage.tsx` đã xoá, không còn tham chiếu |
| AC-2 | ✅ | Không còn model/service top-up |
| AC-3 | ✅ | Không còn `availableBalance`/`getWallet` trên UI |
| AC-4 | ✅ | Nav đổi sang "Thanh toán", không còn link nạp tiền |
| AC-5 | ✅ | Mua gói employer → `createOrder(PAYOS)` → payOS redirect |
| AC-6 | ✅ | Thanh toán đơn `PENDING` ở `/my-orders`, `/payments` → payOS |
| AC-7 | ✅ | `getPayosStatus` + hiển thị SUCCESS/FAILED/PENDING + amount; có retry khi đồng bộ đơn lỗi |
| AC-8 | ✅ | Huỷ đơn hoạt động, có `ConfirmDialog` ở cả `/my-orders` và `/payments` |
| AC-9 | ✅ | Không còn copy top-up |
| AC-10 | ✅ | `upgradeAccount` đã gỡ; nâng cấp ứng viên tạm khoá |
| AC-11 | ✅ | `tsc` pass, không thêm inline style |
| AC-12 | ✅ | Route guard không đổi |

**Open item (chặn "Done"):** BE `OrderServiceImpl.pay()` cần validate payOS `orderCode`/`amount` với đơn hàng; nếu không, người dùng có thể sửa mapping `sessionStorage` để đánh dấu `PAID` đơn đắt hơn. Xem `.reports/features/direct-package-purchase/report.md`.