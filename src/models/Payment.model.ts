/** payOS là cổng thanh toán duy nhất (BE: POST /api/v1/payment/payos/create). */
export type PaymentProvider = 'PAYOS';

/** Mục đích thanh toán trực tiếp: mua gói dịch vụ hoặc nâng cấp tài khoản. */
export type PayosPurpose = 'ORDER' | 'PLAN';

export interface PaymentCreateRequest {
  purpose: PayosPurpose;
  /** Bắt buộc khi purpose = ORDER. */
  orderId?: number;
  /** NORMAL | ADVANCED — bắt buộc khi purpose = PLAN. */
  plan?: 'NORMAL' | 'ADVANCED';
  /** MONTHLY | YEARLY — bắt buộc khi purpose = PLAN. */
  billingCycle?: 'MONTHLY' | 'YEARLY';
}

export interface PaymentCreateResponse {
  /** Trang checkout payOS để redirect người dùng. */
  checkoutUrl: string;
  /** Mã đơn payOS (integer), dùng để đối soát. */
  orderCode: number;
  /** Nội dung VietQR payOS trả về; FE render thành mã QR. */
  qrCode?: string;
}

/** GET /api/v1/payment/payos/status — backend đối soát trực tiếp với payOS. */
export interface PayosPaymentStatus {
  orderCode: number;
  status: 'PENDING' | 'SUCCESS' | 'FAILED';
  amount: number;
  paymentLinkId?: string;
  /** ORDER | PLAN | TOPUP (TOPUP là giao dịch nạp ví cũ). */
  purpose?: PayosPurpose | 'TOPUP';
  /** ID đơn hàng khi purpose = ORDER. */
  orderId?: number;
  /** NORMAL | ADVANCED khi purpose = PLAN. */
  plan?: string;
  billingCycle?: string;
}

export interface Withdrawal {
  id: number;
  mentorId: number;
  amount: number;
  status: string;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
  adminNote?: string;
  createdAt: string;
  processedAt?: string;
}

export interface WithdrawalRequest {
  amount: number;
  bankName: string;
  accountNumber: string;
  accountHolder: string;
}

export interface MentorPricing {
  mentorId: number;
  minPrice: number;
  maxPrice: number;
  hourlyRate: number;
  level?: string;
  featured?: boolean;
}

export interface MentorPricingRequest {
  minPrice: number;
  maxPrice: number;
  hourlyRate: number;
  level?: string;
  featured?: boolean;
}

export interface Booking {
  id: number;
  candidateId: number;
  mentorId: number;
  slotId?: number;
  amount: number;
  mentorAmount: number;
  commissionAmount: number;
  commissionRate: number;
  status: string;
  heldAt?: string;
  releasedAt?: string;
  complaintDeadline?: string;
}

export interface BookingRequest {
  slotId: number;
  amount: number;
  idempotencyKey?: string;
}

export interface AiCreditPackage {
  id: number;
  name: string;
  description?: string;
  price: number;
  credits: number;
  discountPercent: number;
  validityDays: number;
  active: boolean;
  createdAt?: string;
}

export interface AiCreditBalance {
  balance: number;
  balanceMicro?: number;
  todayUsage: number;
}

export interface AiPrice {
  id: number;
  provider: string;
  model: string;
  unit: 'TEXT_INPUT' | 'TEXT_OUTPUT' | 'AUDIO_SECOND' | 'FIXED_REQUEST' | string;
  priceMicroPerUnit: number;
  providerPriceUsdPerMillion?: number | null;
  currency?: string;
  pricingSource?: string;
  pricingNotes?: string;
  effectiveFrom: string;
  createdAt?: string;
}

export interface PaymentMetrics {
  [key: string]: any;
}
