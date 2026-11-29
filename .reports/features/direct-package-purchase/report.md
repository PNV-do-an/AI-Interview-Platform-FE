# Report: direct-package-purchase — Mua gói trực tiếp qua payOS (bỏ nạp ví)

- **Branch:** `feature/direct-package-purchase`
- **Type:** Feature
- **Slug:** `direct-package-purchase`
- **Date:** 2026-11-29
- **Status:** Blocked (FE hoàn tất; chặn bởi 1 lỗ hổng phía BE — xem Open items)
- **Spec:** `spec/features/direct-package-purchase.md`
- **Report path:** `.reports/features/direct-package-purchase/report.md`
- **BE tham chiếu:** `D:\AI-Interview-Platform-BE` — `.reports/features/payment-direct-purchase/report.md`

## Summary

Đổi luồng thanh toán từ "nạp tiền vào ví → dùng số dư ví mua gói" sang **mua gói trực tiếp qua payOS**: tạo đơn `paymentMethod='PAYOS'` → `POST /api/v1/payment/payos/create` → redirect `checkoutUrl` → `PaymentResultPage` đối soát `getPayosStatus` → khi `SUCCESS` gọi `OrderService.payOrder(orderId)` để đánh dấu đơn `PAID` (BE không còn trừ ví).

Toàn bộ code chỉ phục vụ nạp tiền đã bị gỡ: `WalletPage`, route `/wallet`, số dư ví trên dashboard/thanh toán, model `Wallet`/`TopupRequest`/`TopupWebhookRequest`, service `getWallet`/`topup`/`topupWebhook`/`upgradeAccount`, nhãn `PAYOS_TOPUP`, và mọi copy "Nạp tiền"/"Số dư". Logic checkout được gom về một helper mới `src/services/checkout.service.ts`.

12/12 AC của FE đạt. Reviewer yêu cầu thay đổi; toàn bộ finding FE đã xử lý, còn **1 Critical phía BE**: `OrderServiceImpl.pay()` chưa kiểm tra `orderCode`/`amount` payOS khớp đơn hàng nên FE đang là nguồn tin cậy — cần BE sửa trước khi coi là an toàn để lên production.

## Acceptance Criteria

| # | Acceptance Criterion | Status | Notes |
|---|---|---|---|
| AC-1 | Không còn màn nạp tiền: route `/wallet` bị gỡ, `WalletPage.tsx` xoá, không còn tham chiếu | ✅ Done | `App.tsx` bỏ import + route; file đã xoá |
| AC-2 | Không còn top-up service/model (`TopupRequest`, `TopupWebhookRequest`, `getWallet`, `topupWebhook`, `/wallet/topup`, `/wallet/webhook/topup`) | ✅ Done | Grep `src/` = 0 hit |
| AC-3 | Không còn số dư ví trên UI (`availableBalance`, `getWallet`) | ✅ Done | Bỏ state/card ở Dashboard/Packages/Payments/PaymentResult |
| AC-4 | Navigation sạch: không còn link "Nạp tiền vào ví"/`/wallet` | ✅ Done | `CandidateLayout`/`EmployerLayout` đổi sang "Thanh toán" |
| AC-5 | Mua gói employer trực tiếp: tạo đơn `PAYOS` → redirect payOS, không modal ví, không `payOrder` ngay | ✅ Done | `PackagesPage.buyPackage` |
| AC-6 | Thanh toán đơn `PENDING` ở `/my-orders` và `/payments` → redirect payOS | ✅ Done | Dùng chung `startPayosCheckout` |
| AC-7 | `/payment/payos/result` đối soát `getPayosStatus`, hiển thị SUCCESS/FAILED/PENDING + amount, không có số dư ví | ✅ Done | Có retry + banner khi đồng bộ đơn lỗi |
| AC-8 | Huỷ đơn `PENDING` hoạt động, render `CANCELLED` | ✅ Done | `ConfirmDialog` ở cả `/my-orders` và `/payments` |
| AC-9 | Không còn copy top-up ("Nạp tiền thành công", "Wallet Checkout", `payment:pending-topup`) | ✅ Done | Grep `src/` = 0 hit |
| AC-10 | Candidate upgrade không dùng ví/`upgradeAccount` | ✅ Done | Đã gỡ service; nút nâng cấp tạm khoá + sửa copy trung thực |
| AC-11 | `tsc --noEmit` pass, không thêm inline style | ✅ Done | Pass; không thêm `style={{}}` mới |
| AC-12 | Role/guard không đổi, không tạo 403 mới | ✅ Done | Chỉ bỏ route `/wallet` |

## Implementation status

- **Overall:** Blocked — FE Done, chờ BE fix Critical #1.
- **TypeScript (`npx tsc --noEmit`):** Pass.
- **ESLint (10 file thay đổi):** 0 error; 1 warning **có sẵn** `MySlotsPage.tsx:9 'BTN_SECONDARY' is assigned a value but never used` (file chỉ đổi icon/label).
- **Grep checks:** `WalletPage|Topup|topup|getWallet|availableBalance|payment:pending-topup|Wallet Checkout|upgradeAccount|/wallet|Nạp tiền|Số dư` trong `src/` = 0 hit. Chỉ còn `payment:pending-orders` (key mới hợp lệ) và 1 `account_balance_wallet` trong chuỗi HTML mock `MentorsPage.tsx` (không liên quan).
- **`npm run build` (CI=true):** Fail do warning **có sẵn** (`MyJobsPage.tsx` BOM, `PublicPricingPage`, `RegisterPage`, `RubricStudioPage`, `StudyProgramDetailPage`, `TwoFactorPage`) — không phát sinh từ feature này. Build với `CI=false` (như `vercel.json`) không bị chặn bởi các warning này.
- **Unimplemented / partial ACs:** Không có ở phía FE.
- **Deviations from plan:**
  - Checkout được tách ra `src/services/checkout.service.ts` (reviewer #5) thay vì lặp ở 3 page.
  - Mapping `sessionStorage` đổi từ 1 slot `payment:pending-order` sang map `payment:pending-orders` keyed by payOS `orderCode` (reviewer #4).
  - Candidate upgrade: không nối được luồng mua thật (BE chưa có endpoint) nên tạm khoá nút + sửa copy thay vì gỡ cả khối UI.

## File changes

| Path | Type | Description |
|---|---|---|
| `src/services/checkout.service.ts` | created | Helper `startPayosCheckout` + map `payment:pending-orders` (`savePendingOrder`/`getPendingOrderId`/`clearPendingOrder`) |
| `src/views/pages/PaymentResultPage.tsx` | modified | Bỏ số dư/copy nạp tiền; `await payOrder` với retry + banner lỗi; clear mapping khi FAILED; typed status guard |
| `src/views/pages/PackagesPage.tsx` | modified | Mua gói trực tiếp qua payOS; bỏ modal ví/notice chết; sửa copy nâng cấp ứng viên |
| `src/views/pages/PaymentsPage.tsx` | modified | Thanh toán/mua gói qua payOS; thêm `ConfirmDialog` khi huỷ; bỏ `payOrder` wrapper |
| `src/views/pages/MyOrdersPage.tsx` | modified | Thanh toán qua payOS; `busyOrder` chặn double-submit |
| `src/views/pages/WalletPage.tsx` | deleted | Xoá toàn bộ màn nạp ví (544 dòng) |
| `src/views/pages/DashboardPage.tsx` | modified | Bỏ wallet state/card/số dư |
| `src/views/pages/MyBookingsPage.tsx` | modified | Đổi icon + label "Ví & thanh toán" → "Thanh toán" |
| `src/views/pages/MySlotsPage.tsx` | modified | Đổi icon + label |
| `src/views/pages/WithdrawalsPage.tsx` | modified | Đổi icon + label; bỏ import `formatVnd` không dùng |
| `src/views/pages/MentorPricingPage.tsx` | modified | Đổi icon + label |
| `src/views/layout/CandidateLayout.tsx` | modified | Bỏ quick link nạp ví, đổi nhãn "Thanh toán" |
| `src/views/layout/EmployerLayout.tsx` | modified | Bỏ quick link nạp ví, đổi nhãn "Thanh toán" |
| `src/controllers/useOrderController.ts` | modified | Gỡ `payOrder` (dead code + copy "email xác nhận" bịa) |
| `src/models/Payment.model.ts` | modified | Gỡ `Wallet`, `TopupRequest`, `TopupWebhookRequest` |
| `src/models/Order.model.ts` | modified | Gỡ nhãn `PAYOS_TOPUP` |
| `src/services/payment.service.ts` | modified | Gỡ `getWallet`, `topup`, `topupWebhook`, `upgradeAccount`; sửa comment |
| `src/App.tsx` | modified | Bỏ route + import `/wallet` |
| `spec/features/direct-package-purchase.md` | created | Spec BA + AC + kết quả verify |
| `spec/INDEX.md` | modified | Cập nhật dòng `organization_billing_settings` sang direct payOS |
| `VERCEL_DEPLOYMENT.md` | modified | Bỏ mô tả `/wallet`/nạp tiền, cập nhật luồng thanh toán gói |

## Review results

- **Verdict:** Request changes (vòng 1) → đã xử lý toàn bộ finding FE; còn Critical #1 thuộc BE.
- **AC satisfaction:** AC-1 ✅, AC-2 ✅, AC-3 ✅, AC-4 ✅, AC-5 ✅, AC-6 ✅, AC-7 ✅, AC-8 ✅, AC-9 ✅, AC-10 ✅, AC-11 ✅, AC-12 ✅.

### Findings

**Critical**
- `PaymentResultPage.tsx` (trước sửa) — FE là nguồn tin cậy cho "đơn đã thanh toán": mapping `sessionStorage` do client ghi, có thể sửa `orderId` sang đơn đắt hơn. **Chưa fix được ở FE.** → **BE**: `OrderServiceImpl.pay()` phải verify payOS `orderCode`/`amount` với đơn hàng và từ chối nếu lệch. Đã ghi nhận là open item.

**High**
- `PaymentResultPage.tsx:97-112` — `payOrder` fire-and-forget, lỗi bị nuốt, trang báo thành công dù đơn còn `PENDING`. ✅ Fixed: `await`, giữ mapping khi lỗi, banner + nút "Thử lại", chỉ clear mapping khi thành công.
- `MyOrdersPage.tsx:31` — nút thanh toán không có guard in-flight. ✅ Fixed: `busyOrder` + `disabled` + nhãn "Đang chuyển...".

**Medium**
- Mapping `sessionStorage` 1 slot ghi đè giữa nhiều tab. ✅ Fixed: map `payment:pending-orders` theo `orderCode`.
- Checkout lặp 3 nơi. ✅ Fixed: `checkout.service.ts`.
- Candidate upgrade là dead-end nhưng copy hứa "kích hoạt ngay". ✅ Fixed copy: "đang tạm khoá — liên hệ hỗ trợ". ⚠️ Còn phụ thuộc quyết định BE (nối `/packages` hay gỡ khối).
- Giá gói ứng viên + "Gói hiện tại" hardcode/`localStorage` (có sẵn từ trước). ⚠️ Chưa xử lý — ngoài phạm vi, ghi nhận follow-up.
- Huỷ đơn ở `/payments` không có xác nhận. ✅ Fixed: `ConfirmDialog`.

**Low**
- `useOrderController.payOrder` dead code + copy email bịa. ✅ Removed.
- `FAILED` không clear mapping. ✅ Fixed.
- `rawStatus as any`. ✅ Fixed: `isResultStatus` guard.
- `PackagesPage.notice` không bao giờ set. ✅ Removed.
- `spec/INDEX.md` thiếu dòng `/payments`, `/payment/payos/result`. ✅ Đã mở rộng mô tả trong dòng hiện có.
- `VERCEL_DEPLOYMENT.md` còn `/wallet`/nạp tiền. ✅ Fixed.

**Nitpicks**
- `payOrder` wrapper no-op ở `PaymentsPage`. ✅ Removed.
- Icon `account_balance_wallet` ở link thanh toán. ✅ Đổi sang `payments` (trừ mock `MentorsPage`).
- `description 'DH'+id` vượt 9 ký tự. ✅ Fixed: `.slice(0, 9)` trong `checkout.service.ts`.

## Open items / follow-ups

1. **[BLOCKER — BE] Validate payOS ↔ order:** `OrderServiceImpl.pay()` phải kiểm tra `orderCode`/`amount` payOS khớp đơn trước khi set `PAID` (và/hoặc BE tự map `Order` từ payOS `description`/`orderCode`). Hiện tại FE là trust boundary → có thể gian lận đánh dấu đơn đắt hơn. Đây là lý do status = **Blocked**.
2. **[BE/product] Candidate upgrade:** chưa có endpoint direct upgrade. Hiện nút bị khoá ("Liên hệ hỗ trợ"). Cần quyết định: đưa gói AI vào `/packages` để mua trực tiếp, hay gỡ hẳn khối nâng cấp + các CTA "Nâng cấp tài khoản" ở `/payments`.
3. **[Data integrity, có sẵn] Giá gói ứng viên** trong `PackagesPage`/`PaymentsPage` vẫn là hằng số FE và "Gói hiện tại" đọc `localStorage` (`ai-interview:plan:*` không được ghi ở đâu) → nên chuyển sang API thật hoặc gắn nhãn demo.
4. **[BE] Withdrawals:** cần xác nhận luồng rút tiền không phụ thuộc số dư ví sau khi bỏ top-up.
5. **[Ops] Build CI:** `CI=true npm run build` vẫn fail vì warning có sẵn ở các trang khác; không liên quan feature này nhưng nên dọn để CI xanh.
6. Chưa commit/push (theo yêu cầu workflow). Working tree đang có thay đổi trên `feature/direct-package-purchase`.
