import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import PaymentService from '../../services/payment.service';
import OrderService from '../../services/order.service';
import { Order, ORDER_STATUS_LABELS, formatVnd, ServicePackage } from '../../models/Order.model';
import { parseServerTimestamp } from '../../utils/date';

const CARD = 'rounded-2xl border border-slate-200 bg-white shadow-sm';
const PRIMARY = 'inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-3 text-sm font-semibold text-white no-underline transition-colors hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60';
const SECONDARY = 'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-semibold text-slate-700 no-underline transition-colors hover:border-indigo-300 hover:text-indigo-700 disabled:cursor-not-allowed disabled:opacity-60';
const STATUS_TONE: Record<Order['status'], string> = {
  PENDING: 'bg-amber-50 text-amber-700',
  PAID: 'bg-emerald-50 text-emerald-700',
  CANCELLED: 'bg-slate-100 text-slate-600',
};

const Icon: React.FC<{ name: string; className?: string }> = ({ name, className = '' }) => (
  <span aria-hidden="true" className={`material-symbols-outlined ${className}`}>{name}</span>
);

const PaymentsPage: React.FC = () => {
  const { user } = useAuth();
  const isCandidate = user?.role === 'ROLE_USER';
  const [packages, setPackages] = useState<ServicePackage[]>([]);
  const [currentPackage, setCurrentPackage] = useState<ServicePackage | null>(null);
  const [orders, setOrders] = useState<Order[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');
  const [busyOrder, setBusyOrder] = useState<number | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      if (isCandidate) {
        const [packagesResult, currentResult] = await Promise.all([
          OrderService.getPackages(),
          OrderService.getCurrentPackage(),
        ]);
        setPackages(packagesResult.data?.data ?? []);
        setCurrentPackage(currentResult.data?.data ?? null);
      } else {
        const ordersResult = await OrderService.getMyOrders();
        setOrders(ordersResult.data?.data ?? []);
      }
    } catch {
      setError('Không thể tải thông tin thanh toán. Vui lòng thử lại sau.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isCandidate]);

  const redirectToPayos = async (orderId: number) => {
    const res = await PaymentService.createPayosPayment({ purpose: 'ORDER', orderId });
    const checkoutUrl = res.data?.data?.checkoutUrl;
    if (!checkoutUrl) throw new Error('Không tạo được link thanh toán payOS.');
    window.location.assign(checkoutUrl);
  };

  const payOrder = async (order: Order) => {
    setBusyOrder(order.id);
    setError('');
    setNotice('');
    try {
      await redirectToPayos(order.id);
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || 'Thanh toán đơn hàng thất bại.');
      setBusyOrder(null);
    }
  };

  const cancelOrder = async (order: Order) => {
    setBusyOrder(order.id);
    setError('');
    setNotice('');
    try {
      await OrderService.cancelOrder(order.id);
      setNotice(`Đã huỷ đơn ${order.orderCode}.`);
      await load();
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Huỷ đơn hàng thất bại.');
    } finally {
      setBusyOrder(null);
    }
  };

  const pendingOrders = useMemo(() => orders.filter((order) => order.status === 'PENDING'), [orders]);
  const paidTotal = useMemo(() => orders.filter((order) => order.status === 'PAID').reduce((sum, order) => sum + order.amount, 0), [orders]);
  const recentOrders = useMemo(() => [...orders].sort((a, b) => b.id - a.id).slice(0, 6), [orders]);
  const activePlan = currentPackage ?? packages[0] ?? null;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 pb-6 sm:gap-8">
      <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="m-0 text-sm font-semibold text-indigo-600">TÀI KHOẢN / THANH TOÁN</p>
          <h1 className="mb-0 mt-2 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">Thanh toán & gói dịch vụ</h1>
          <p className="mb-0 mt-2 max-w-2xl text-sm leading-relaxed text-slate-500 sm:text-base">
            {isCandidate ? 'Quản lý gói của bạn và lựa chọn thêm quyền lợi cho hành trình ứng tuyển.' : 'Quản lý đơn hàng và thanh toán của bạn tại một nơi.'}
          </p>
        </div>
        <Link to="/bug-reports" className={`${SECONDARY} self-start sm:self-auto`}><Icon name="support_agent" className="text-xl" /> Cần hỗ trợ?</Link>
      </header>

      {notice && <div role="status" className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800"><Icon name="check_circle" className="text-xl" />{notice}</div>}
      {error && <div role="alert" className="flex items-start gap-2 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700"><Icon name="error" className="text-xl" />{error}</div>}

      <section aria-label="Tổng quan thanh toán" className="grid gap-4 lg:grid-cols-3">
        <div className="flex flex-col justify-between gap-6 rounded-2xl bg-indigo-700 p-6 text-white sm:p-7 lg:col-span-2">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="m-0 text-sm font-medium text-indigo-100">{isCandidate ? 'Gói tài khoản hiện tại' : 'Trung tâm thanh toán'}</p>
              <h2 className="mb-0 mt-2 text-2xl font-bold sm:text-3xl">{isCandidate ? activePlan?.name ?? 'Chưa có gói' : 'Mọi giao dịch, một nơi'}</h2>
              <p className="mb-0 mt-2 max-w-lg text-sm leading-relaxed text-indigo-100">{isCandidate ? activePlan?.description || 'Gói dịch vụ ứng viên' : 'Theo dõi đơn hàng và thanh toán của bạn.'}</p>
            </div>
            <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white/15"><Icon name={isCandidate ? 'workspace_premium' : 'account_balance_wallet'} className="text-2xl" /></span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-4 border-t border-white/20 pt-5">
            <p className="m-0 text-sm text-indigo-100">{isCandidate ? 'Khám phá thêm quyền lợi phù hợp với bạn' : `${pendingOrders.length} đơn hàng đang chờ thanh toán`}</p>
            {isCandidate && <Link to="/packages" className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-indigo-700 no-underline hover:bg-indigo-50">Xem các gói <Icon name="arrow_forward" className="text-lg" /></Link>}
          </div>
        </div>
        <div className={`${CARD} flex flex-col justify-between gap-5 p-6 sm:p-7`}>
          <div className="flex items-center gap-3"><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600"><Icon name="credit_card" className="text-2xl" /></span><div><p className="m-0 text-sm text-slate-500">Phương thức thanh toán</p><p className="m-0 mt-1 text-lg font-bold text-slate-900">payOS</p></div></div>
          <p className="m-0 text-sm leading-relaxed text-slate-600">Thanh toán trực tiếp qua chuyển khoản hoặc VietQR. Bạn sẽ được chuyển đến payOS để hoàn tất giao dịch.</p>
          <div className="flex items-center gap-2 border-t border-slate-100 pt-4 text-sm font-medium text-slate-600"><Icon name="verified_user" className="text-xl text-indigo-600" /> Không cần nạp ví</div>
        </div>
      </section>

      {isCandidate ? (
        <section aria-labelledby="plans-heading" className="flex flex-col gap-5">
          <div className="flex flex-wrap items-end justify-between gap-3"><div><h2 id="plans-heading" className="m-0 text-xl font-bold text-slate-900">Chọn gói phù hợp với bạn</h2><p className="mb-0 mt-1 text-sm text-slate-500">So sánh các lựa chọn trước khi nâng cấp.</p></div><div className="flex flex-wrap items-center gap-4"><Link to="/my-orders" className="text-sm font-semibold text-indigo-600 no-underline hover:underline">Đơn hàng của tôi →</Link><Link to="/packages" className="text-sm font-semibold text-indigo-600 no-underline hover:underline">Xem chi tiết tất cả gói →</Link></div></div>
          {loading ? (
            <div className={`${CARD} flex items-center justify-center gap-3 p-10 text-sm text-slate-500`}><Icon name="progress_activity" className="animate-spin text-[22px] text-indigo-500" />Đang tải gói dịch vụ...</div>
          ) : packages.length === 0 ? (
            <div className={`${CARD} p-10 text-center text-sm text-slate-500`}>Chưa có gói dịch vụ nào đang mở bán.</div>
          ) : (
            <div className="grid gap-4 md:grid-cols-3">
              {packages.map((plan) => {
                const isCurrent = plan.id === currentPackage?.id;
                const isHighlight = plan.price > 0 && plan.id === packages.find((pkg) => pkg.price > 0)?.id;
                return (
                  <article key={plan.id} className={`${CARD} flex flex-col p-6 ${isCurrent ? 'border-indigo-300 ring-1 ring-indigo-200' : ''}`}>
                    <div className="flex items-center justify-between gap-3"><h3 className="m-0 text-lg font-bold text-slate-900">{plan.name}</h3>{isCurrent && <span className="rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold text-indigo-700">Gói hiện tại</span>}</div>
                    <p className="mb-0 mt-2 min-h-[40px] text-sm leading-relaxed text-slate-500">{plan.description || 'Gói dịch vụ ứng viên'}</p>
                    <div className="mt-5"><span className="text-2xl font-bold tracking-tight text-slate-900">{plan.price ? formatVnd(plan.price) : 'Miễn phí'}</span><p className="mb-0 mt-1 text-sm text-slate-500">{plan.durationDays} ngày sử dụng</p></div>
                    <ul className="mb-6 mt-5 flex flex-1 list-none flex-col gap-3 border-t border-slate-100 p-0 pt-5">{plan.features.map((feature) => <li key={feature} className="flex items-start gap-2 text-sm text-slate-600"><Icon name="check_circle" className="text-lg text-indigo-600" />{feature}</li>)}</ul>
                    {isCurrent ? <span className="rounded-xl bg-slate-100 px-4 py-3 text-center text-sm font-semibold text-slate-600">Đang sử dụng</span> : <Link to="/packages" className={isHighlight ? PRIMARY : SECONDARY}>Xem chi tiết <Icon name="arrow_forward" className="text-lg" /></Link>}
                  </article>
                );
              })}
            </div>
          )}
        </section>
      ) : (
        <>
          <section className={`${CARD} overflow-hidden`} aria-labelledby="orders-heading">
            <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 p-5 sm:p-6"><div><h2 id="orders-heading" className="m-0 text-xl font-bold text-slate-900">Đơn hàng gần đây</h2><p className="mb-0 mt-1 text-sm text-slate-500">Tổng đã thanh toán: <strong className="text-slate-900">{formatVnd(paidTotal)}</strong></p></div><Link to="/my-orders" className="text-sm font-semibold text-indigo-600 no-underline hover:underline">Xem tất cả →</Link></div>
            <div className="overflow-x-auto"><table className="w-full min-w-[720px] border-collapse text-left text-sm"><thead><tr className="bg-slate-50 text-xs uppercase tracking-wide text-slate-500"><th className="px-5 py-3 font-semibold">Mã đơn</th><th className="px-5 py-3 font-semibold">Gói dịch vụ</th><th className="px-5 py-3 font-semibold">Số tiền</th><th className="px-5 py-3 font-semibold">Trạng thái</th><th className="px-5 py-3 font-semibold">Ngày tạo</th><th className="px-5 py-3 text-right font-semibold">Thao tác</th></tr></thead><tbody>{recentOrders.map((order) => { const date = parseServerTimestamp(order.createdAt); return <tr key={order.id} className="border-t border-slate-100"><td className="px-5 py-4 font-mono text-xs font-semibold text-slate-700">{order.orderCode}</td><td className="px-5 py-4 font-medium text-slate-900">{order.packageName}</td><td className="px-5 py-4 font-semibold text-slate-900">{formatVnd(order.amount)}</td><td className="px-5 py-4"><span className={`rounded-full px-3 py-1 text-xs font-semibold ${STATUS_TONE[order.status]}`}>{ORDER_STATUS_LABELS[order.status]}</span></td><td className="px-5 py-4 text-slate-500">{date ? date.toLocaleDateString('vi-VN') : '—'}</td><td className="px-5 py-4 text-right">{order.status === 'PENDING' ? <div className="inline-flex gap-2"><button type="button" onClick={() => payOrder(order)} disabled={busyOrder === order.id} className="rounded-lg bg-indigo-600 px-3 py-2 text-xs font-semibold text-white hover:bg-indigo-700 disabled:opacity-60">{busyOrder === order.id ? 'Đang xử lý...' : 'Thanh toán'}</button><button type="button" onClick={() => cancelOrder(order)} disabled={busyOrder === order.id} className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60">Huỷ</button></div> : <span className="text-slate-400">—</span>}</td></tr>; })}{recentOrders.length === 0 && <tr><td colSpan={6} className="px-5 py-10 text-center text-sm text-slate-500">{loading ? 'Đang tải đơn hàng...' : 'Chưa có đơn hàng nào.'}</td></tr>}</tbody></table></div>
          </section>
        </>
      )}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-5 py-4"><div className="flex items-start gap-3"><Icon name="help" className="text-xl text-indigo-600" /><div><p className="m-0 text-sm font-semibold text-slate-900">Bạn cần hỗ trợ về thanh toán?</p><p className="mb-0 mt-1 text-sm text-slate-500">Liên hệ với chúng tôi nếu bạn cần hỗ trợ đối soát giao dịch.</p></div></div><div className="flex flex-wrap items-center gap-4">{!isCandidate && <Link to="/withdrawals" className="text-sm font-semibold text-indigo-600 no-underline hover:underline">Yêu cầu rút tiền →</Link>}<Link to="/bug-reports" className="text-sm font-semibold text-indigo-600 no-underline hover:underline">Liên hệ hỗ trợ →</Link></div></div>
    </div>
  );
};

export default PaymentsPage;
