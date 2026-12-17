import React, { useEffect, useMemo, useState } from 'react';
import OrderService from '../../services/order.service';
import { formatVnd, Order, ORDER_STATUS_LABELS, PAYMENT_METHOD_LABELS } from '../../models/Order.model';
import {
  AdminCard, AdminPageHeader, EmptyBlock, ErrorBlock, LoadingBlock, Pagination, Pill,
  adminButton, adminInputClass, adminTableClass, adminTdClass, adminThClass, fmtServer,
} from '../components/adminKit';

const PAGE_SIZE = 10;

const STATUS_TONE: Record<string, 'success' | 'warning' | 'neutral'> = {
  PAID: 'success',
  PENDING: 'warning',
  CANCELLED: 'neutral',
};

/**
 * Quản trị đơn hàng (GET /api/v1/orders/admin/all + GET /api/v1/orders/{id}).
 * BE trả toàn bộ danh sách nên tìm kiếm/lọc/phân trang chạy ở client.
 */
const AdminOrdersPage: React.FC = () => {
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(0);
  const [detail, setDetail] = useState<Order | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await OrderService.getAllOrders({ page: 0, size: 100 });
      setOrders(res.data.data?.content ?? []);
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Không tải được danh sách đơn hàng.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return orders.filter((o) => {
      if (statusFilter && o.status !== statusFilter) return false;
      if (!q) return true;
      return [o.orderCode, o.packageName, o.paymentMethod]
        .some((part) => (part ?? '').toLowerCase().includes(q));
    });
  }, [orders, search, statusFilter]);

  const pageItems = filtered.slice(page * PAGE_SIZE, (page + 1) * PAGE_SIZE);

  const openDetail = async (order: Order) => {
    setDetail(order);
    setDetailLoading(true);
    try {
      const res = await OrderService.getOrder(order.id);
      if (res.data.data) setDetail(res.data.data);
    } catch {
      // Giữ dữ liệu từ danh sách nếu chi tiết lỗi.
    } finally {
      setDetailLoading(false);
    }
  };

  return (
    <div className="flex flex-col gap-space-lg">
      <AdminPageHeader
        crumbs={[{ label: 'Quản trị', to: '/admin/dashboard' }, { label: 'Đơn hàng' }]}
        title="Quản lý đơn hàng"
        subtitle="Theo dõi toàn bộ đơn mua gói dịch vụ của nhà tuyển dụng."
        actions={(
          <button type="button" onClick={() => void load()} className={adminButton('ghost')}>
            <span className="material-symbols-outlined text-[18px]">refresh</span>
            Làm mới
          </button>
        )}
      />

      <AdminCard bodyClass="flex flex-col gap-space-md">
        <div className="grid grid-cols-1 gap-space-sm sm:grid-cols-3">
          <input
            className={adminInputClass}
            placeholder="Tìm theo mã đơn, gói, phương thức..."
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(0); }}
          />
          <select
            className={adminInputClass}
            value={statusFilter}
            onChange={(e) => { setStatusFilter(e.target.value); setPage(0); }}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="PENDING">Chờ thanh toán</option>
            <option value="PAID">Đã thanh toán</option>
            <option value="CANCELLED">Đã huỷ</option>
          </select>
          <div className="flex items-center justify-end text-ds-body-sm text-on-surface-variant">
            {filtered.length} đơn
          </div>
        </div>

        {loading ? (
          <LoadingBlock label="Đang tải đơn hàng..." />
        ) : error ? (
          <ErrorBlock message={error} onRetry={load} />
        ) : filtered.length === 0 ? (
          <EmptyBlock icon="receipt_long" title="Chưa có đơn hàng" description="Chưa có đơn nào khớp bộ lọc." />
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className={adminTableClass}>
                <thead>
                  <tr>
                    <th className={adminThClass}>Mã đơn</th>
                    <th className={adminThClass}>Gói dịch vụ</th>
                    <th className={adminThClass}>Số tiền</th>
                    <th className={adminThClass}>Phương thức</th>
                    <th className={adminThClass}>Trạng thái</th>
                    <th className={adminThClass}>Ngày tạo</th>
                    <th className={adminThClass} />
                  </tr>
                </thead>
                <tbody>
                  {pageItems.map((o) => (
                    <tr key={o.id} className="hover:bg-surface-container-low/60">
                      <td className={adminTdClass}>
                        <span className="font-mono text-ds-body-sm">{o.orderCode}</span>
                      </td>
                      <td className={adminTdClass}>{o.packageName}</td>
                      <td className={adminTdClass}>{formatVnd(o.amount)}</td>
                      <td className={adminTdClass}>
                        {o.paymentMethod ? (PAYMENT_METHOD_LABELS[o.paymentMethod] ?? o.paymentMethod) : '—'}
                      </td>
                      <td className={adminTdClass}>
                        <Pill tone={STATUS_TONE[o.status] ?? 'neutral'}>{ORDER_STATUS_LABELS[o.status]}</Pill>
                      </td>
                      <td className={adminTdClass}>{fmtServer(o.createdAt)}</td>
                      <td className={adminTdClass}>
                        <button type="button" className={adminButton('ghost', 'h-8 px-2 text-ds-label-sm')} onClick={() => void openDetail(o)}>
                          Chi tiết
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination page={page} pageSize={PAGE_SIZE} total={filtered.length} onPage={setPage} />
          </>
        )}
      </AdminCard>

      {detail && (
        <AdminCard
          title={`Đơn hàng ${detail.orderCode}`}
          description={detail.packageName}
          actions={(
            <button type="button" className={adminButton('ghost', 'h-8 px-2')} onClick={() => setDetail(null)}>
              Đóng
            </button>
          )}
        >
          {detailLoading ? (
            <LoadingBlock label="Đang tải chi tiết..." />
          ) : (
            <dl className="m-0 grid grid-cols-1 gap-3 text-ds-body-md sm:grid-cols-2">
              <div>
                <dt className="text-ds-label-sm text-on-surface-variant">Trạng thái</dt>
                <dd className="m-0 mt-0.5">
                  <Pill tone={STATUS_TONE[detail.status] ?? 'neutral'}>{ORDER_STATUS_LABELS[detail.status]}</Pill>
                </dd>
              </div>
              <div>
                <dt className="text-ds-label-sm text-on-surface-variant">Số tiền</dt>
                <dd className="m-0 mt-0.5 font-semibold">{formatVnd(detail.amount)}</dd>
              </div>
              <div>
                <dt className="text-ds-label-sm text-on-surface-variant">Phương thức</dt>
                <dd className="m-0 mt-0.5">{detail.paymentMethod ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-ds-label-sm text-on-surface-variant">Ngày tạo</dt>
                <dd className="m-0 mt-0.5">{fmtServer(detail.createdAt)}</dd>
              </div>
              <div>
                <dt className="text-ds-label-sm text-on-surface-variant">Thanh toán lúc</dt>
                <dd className="m-0 mt-0.5">{detail.paidAt ? fmtServer(detail.paidAt) : '—'}</dd>
              </div>
              <div>
                <dt className="text-ds-label-sm text-on-surface-variant">Mã gói</dt>
                <dd className="m-0 mt-0.5">#{detail.packageId}</dd>
              </div>
            </dl>
          )}
        </AdminCard>
      )}
    </div>
  );
};

export default AdminOrdersPage;
