import PaymentService from './payment.service';
import { Order } from '../models/Order.model';

const PENDING_ORDERS_KEY = 'payment:pending-orders';

type PendingOrderMap = Record<string, number>;

const readPendingOrders = (): PendingOrderMap => {
  try {
    const raw = sessionStorage.getItem(PENDING_ORDERS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as PendingOrderMap) : {};
  } catch {
    return {};
  }
};

const writePendingOrders = (map: PendingOrderMap) => {
  try {
    sessionStorage.setItem(PENDING_ORDERS_KEY, JSON.stringify(map));
  } catch {
    /* sessionStorage có thể bị chặn */
  }
};

/** Ghi nhớ payOS orderCode -> orderId để trang kết quả đánh dấu đơn đã thanh toán. */
export const savePendingOrder = (payosOrderCode: number, orderId: number) => {
  const map = readPendingOrders();
  map[String(payosOrderCode)] = orderId;
  writePendingOrders(map);
};

export const getPendingOrderId = (payosOrderCode: number): number | null => {
  const orderId = readPendingOrders()[String(payosOrderCode)];
  return typeof orderId === 'number' ? orderId : null;
};

export const clearPendingOrder = (payosOrderCode: number) => {
  const map = readPendingOrders();
  delete map[String(payosOrderCode)];
  writePendingOrders(map);
};

export interface CheckoutResult {
  ok: boolean;
  error?: string;
}

/**
 * Tạo link payOS cho một đơn hàng rồi chuyển trình duyệt sang cổng thanh toán.
 * Không trừ ví; đơn được đánh dấu PAID sau khi payOS xác nhận ở trang kết quả.
 */
export const startPayosCheckout = async (order: Order): Promise<CheckoutResult> => {
  try {
    const res = await PaymentService.createPayosPayment({
      amount: order.amount,
      description: `DH${order.id}`.slice(0, 9),
    });
    const checkout = res.data?.data;
    if (!checkout?.checkoutUrl) {
      return { ok: false, error: 'Không lấy được liên kết thanh toán.' };
    }
    savePendingOrder(checkout.orderCode, order.id);
    window.location.href = checkout.checkoutUrl;
    return { ok: true };
  } catch (e: any) {
    return {
      ok: false,
      error: e?.response?.data?.message || 'Không lấy được liên kết thanh toán.',
    };
  }
};
