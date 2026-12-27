import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import OrderService from '../../services/order.service';
import PaymentService from '../../services/payment.service';
import { PaymentCreateRequest } from '../../models/Payment.model';
import { formatVnd, ServicePackage } from '../../models/Order.model';

const BTN_PRIMARY =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-indigo-600 px-4 py-2.5 text-sm font-semibold text-white no-underline shadow-sm transition-all hover:bg-indigo-700 hover:shadow-md disabled:cursor-not-allowed disabled:opacity-60';
const BTN_SECONDARY =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 no-underline transition-colors hover:border-indigo-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60';

const PACKAGE_ICONS = ['rocket_launch', 'psychology', 'workspace_premium'];

const PackagesPage: React.FC = () => {
  const { user } = useAuth();

  const [packages, setPackages] = useState<ServicePackage[]>([]);
  const [currentPackage, setCurrentPackage] = useState<ServicePackage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [selectedPlan, setSelectedPlan] = useState<ServicePackage | null>(null);
  const [requestBusy, setRequestBusy] = useState(false);

  useEffect(() => {
    let active = true;
    const load = async () => {
      setLoading(true);
      try {
        const [packagesRes, currentRes] = await Promise.all([
          OrderService.getPackages(),
          OrderService.getCurrentPackage(),
        ]);
        if (!active) return;
        setPackages(packagesRes.data?.data ?? []);
        setCurrentPackage(currentRes.data?.data ?? null);
      } catch (e: any) {
        if (!active) return;
        setError(e?.response?.data?.message || e?.message || 'Không tải được danh sách gói dịch vụ.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void load();
    return () => { active = false; };
  }, []);

  const highlightId = useMemo(
    () => packages.find((pkg) => pkg.price > 0)?.id ?? null,
    [packages],
  );

  const redirectToPayos = async (body: PaymentCreateRequest) => {
    const res = await PaymentService.createPayosPayment(body);
    const checkoutUrl = res.data?.data?.checkoutUrl;
    if (!checkoutUrl) throw new Error('Không tạo được link thanh toán payOS.');
    window.location.assign(checkoutUrl);
  };

  const confirmUpgrade = async () => {
    if (!selectedPlan || selectedPlan.price <= 0) return;
    setRequestBusy(true);
    setError('');
    try {
      const orderRes = await OrderService.createOrder({
        packageId: selectedPlan.id,
        paymentMethod: 'PAYOS',
      });
      const orderId = orderRes.data?.data?.id;
      if (!orderId) throw new Error('Không tạo được đơn hàng cho gói này.');
      await redirectToPayos({ purpose: 'ORDER', orderId });
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || 'Không thể tạo giao dịch thanh toán. Vui lòng thử lại.');
      setRequestBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      {/* Hero */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-indigo-600 via-indigo-600 to-violet-600 px-6 py-8 text-white shadow-xl sm:px-10 sm:py-10">
        <div className="absolute -right-16 -top-16 h-52 w-52 rounded-full bg-white/10 blur-2xl" />
        <div className="absolute -bottom-20 right-24 h-44 w-44 rounded-full bg-teal-300/20 blur-2xl" />
        <div className="relative flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold backdrop-blur">
              <span className="material-symbols-outlined text-[15px]">workspace_premium</span>
              Gói dịch vụ ứng viên
            </span>
            <h1 className="mt-3 text-2xl font-bold tracking-tight sm:text-3xl">
              Đầu tư cho sự nghiệp với gói luyện phỏng vấn phù hợp
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-indigo-100">
              Mở khoá thêm lượt luyện AI, báo cáo chuyên sâu và đồng hành cùng mentor giàu kinh nghiệm.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <div className="rounded-2xl border border-white/20 bg-white/10 px-4 py-2.5 backdrop-blur">
              <p className="m-0 text-[10px] font-medium uppercase tracking-wide text-indigo-200">Phương thức thanh toán</p>
              <p className="m-0 text-lg font-bold">payOS · trực tiếp</p>
            </div>
            <Link
              to="/payments"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-semibold text-indigo-700 no-underline shadow-sm transition-transform hover:-translate-y-0.5"
            >
              <span className="material-symbols-outlined text-[18px]">receipt_long</span>
              Trung tâm thanh toán
            </Link>
          </div>
        </div>
      </section>

      {error && (
        <div className="flex items-start gap-2 rounded-2xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <span className="material-symbols-outlined text-[20px]">error</span>
          <span>{error}</span>
        </div>
      )}

      <div className="flex flex-col items-center gap-3">
        <p className="m-0 text-xs text-slate-500">
          Gói hiện tại: <strong className="text-slate-900">{currentPackage?.name ?? 'Chưa có gói'}</strong>
        </p>
        {currentPackage?.expiresAt && (
          <p className="m-0 text-xs text-slate-500">
            Hết hạn: {new Date(currentPackage.expiresAt).toLocaleDateString('vi-VN')}
          </p>
        )}
      </div>

      {loading ? (
        <div className="flex items-center justify-center gap-3 rounded-2xl border border-slate-200 bg-white p-10 text-sm text-slate-500 shadow-sm">
          <span className="material-symbols-outlined animate-spin text-[22px] text-indigo-500">progress_activity</span>
          Đang tải gói dịch vụ...
        </div>
      ) : packages.length === 0 ? (
        <div className="rounded-2xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 shadow-sm">
          Chưa có gói dịch vụ nào đang mở bán.
        </div>
      ) : (
        <div className="grid grid-cols-1 items-stretch gap-5 lg:grid-cols-3">
          {packages.map((plan, index) => {
            const isCurrent = plan.id === currentPackage?.id;
            const isHighlight = plan.id === highlightId;
            const isFree = plan.price <= 0;
            const badge = isFree ? 'Miễn phí' : `Gói ${index + 1}`;
            const badgeTone = isFree
              ? 'bg-slate-100 text-slate-700'
              : isHighlight
                ? 'bg-indigo-50 text-indigo-700'
                : 'bg-teal-50 text-teal-700';
            const iconTone = isFree
              ? 'bg-slate-100 text-slate-500'
              : isHighlight
                ? 'bg-indigo-50 text-indigo-600'
                : 'bg-teal-50 text-teal-600';
            return (
              <div
                key={plan.id}
                className={`relative flex flex-col rounded-2xl border bg-white p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:shadow-md ${
                  isHighlight ? 'border-indigo-300 ring-2 ring-indigo-100' : 'border-slate-200'
                }`}
              >
                {isHighlight && (
                  <span className="absolute -top-3 left-1/2 -translate-x-1/2 whitespace-nowrap rounded-full bg-gradient-to-r from-indigo-600 to-violet-600 px-4 py-1 text-[11px] font-bold uppercase tracking-wide text-white shadow-md">
                    {badge}
                  </span>
                )}
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-bold ${badgeTone}`}>
                      {badge}
                    </span>
                    <h3 className="m-0 mt-3 text-xl font-bold text-slate-900">{plan.name}</h3>
                    <p className="m-0 mt-1 text-sm leading-relaxed text-slate-500">{plan.description || 'Gói dịch vụ ứng viên'}</p>
                  </div>
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl ${iconTone}`}>
                    <span className="material-symbols-outlined text-[24px]">{PACKAGE_ICONS[index % PACKAGE_ICONS.length]}</span>
                  </span>
                </div>

                <div className="mt-5 border-y border-slate-100 py-4">
                  <div className="flex items-baseline gap-1">
                    <span className={`text-3xl font-extrabold tracking-tight ${isHighlight ? 'text-indigo-600' : 'text-slate-900'}`}>
                      {isFree ? '0' : plan.price.toLocaleString('vi-VN')}
                    </span>
                    <span className="text-sm font-semibold text-slate-900">VND</span>
                    <span className="text-xs text-slate-400">/ {plan.durationDays} ngày</span>
                  </div>
                  <p className="m-0 mt-1 text-xs text-slate-500">
                    {isFree
                      ? 'Không cần thanh toán'
                      : 'Thanh toán một lần qua payOS, sử dụng theo hạn mức'}
                  </p>
                </div>

                <ul className="mt-4 flex flex-1 flex-col gap-2.5 text-sm text-slate-600">
                  {plan.features.map((feature) => (
                    <li key={feature} className="flex items-start gap-2">
                      <span className={`material-symbols-outlined mt-0.5 text-[17px] ${isHighlight ? 'text-indigo-500' : 'text-teal-600'}`}>check_circle</span>
                      <span>{feature}</span>
                    </li>
                  ))}
                </ul>

                <div className="mt-5">
                  {isCurrent ? (
                    <button type="button" disabled className={`${BTN_SECONDARY} w-full opacity-70`}>
                      <span className="material-symbols-outlined text-[18px]">verified</span>
                      Gói hiện tại
                    </button>
                  ) : isFree ? (
                    <button type="button" disabled className={`${BTN_SECONDARY} w-full opacity-70`}>
                      Gói mặc định
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPlan(plan);
                        setError('');
                      }}
                      className={`${BTN_PRIMARY} w-full`}
                    >
                      <span className="material-symbols-outlined text-[18px]">star</span>
                      Nâng cấp ngay
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="rounded-2xl border border-indigo-100 bg-indigo-50/60 px-5 py-4 text-sm text-indigo-900">
        <div className="flex items-start gap-2">
          <span className="material-symbols-outlined text-[20px] text-indigo-600">info</span>
          <p className="m-0 leading-relaxed">
            Gói nâng cấp áp dụng cho tài khoản ứng viên. Sau khi payOS xác nhận thanh toán, gói sẽ được kích hoạt ngay và bạn có thể sử dụng đầy đủ quyền lợi.
          </p>
        </div>
      </div>

      {/* Footer links */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
        <div className="flex items-center gap-2 text-sm text-slate-600">
          <span className="material-symbols-outlined text-[20px] text-indigo-500">receipt_long</span>
          Cần xem lại giao dịch?
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Link to="/payments" className={BTN_SECONDARY}>
            <span className="material-symbols-outlined text-[18px]">payments</span>
            Trung tâm thanh toán
          </Link>
        </div>
      </section>

      {/* Upgrade confirmation modal */}
      {selectedPlan && (
        <div
          className="fixed inset-0 z-[100] flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-sm"
          onClick={() => setSelectedPlan(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="m-0 text-xs font-semibold uppercase tracking-wide text-indigo-600">Xác nhận nâng cấp</p>
                <h3 className="m-0 mt-1 text-xl font-bold text-slate-900">{selectedPlan.name}</h3>
                <p className="m-0 mt-1 text-sm text-slate-500">{selectedPlan.description || 'Gói dịch vụ ứng viên'}</p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedPlan(null)}
                className="flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
                aria-label="Đóng"
              >
                <span className="material-symbols-outlined text-[20px]">close</span>
              </button>
            </div>

            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-600">Số tiền thanh toán</span>
                <span className="text-lg font-bold text-indigo-600">
                  {formatVnd(selectedPlan.price)}
                </span>
              </div>
              <div className="mt-2 flex items-center justify-between text-sm">
                <span className="text-slate-600">Thời hạn sử dụng</span>
                <span className="font-medium text-slate-900">{selectedPlan.durationDays} ngày</span>
              </div>
              <div className="mt-2 flex items-center justify-between text-sm">
                <span className="text-slate-600">Email liên hệ</span>
                <span className="font-medium text-slate-900">{user?.email}</span>
              </div>
            </div>

            <ul className="mt-4 flex flex-col gap-2 text-sm text-slate-600">
              {selectedPlan.features.slice(0, 4).map((feature) => (
                <li key={feature} className="flex items-start gap-2">
                  <span className="material-symbols-outlined mt-0.5 text-[17px] text-teal-600">check_circle</span>
                  <span>{feature}</span>
                </li>
              ))}
            </ul>

            <p className="mt-4 text-xs leading-relaxed text-slate-500">
              Bạn sẽ được chuyển đến payOS để thanh toán trực tiếp. Gói được kích hoạt ngay sau khi payOS xác nhận thành công.
            </p>

            <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={() => setSelectedPlan(null)} className={BTN_SECONDARY}>
                Để sau
              </button>
              <button type="button" onClick={confirmUpgrade} disabled={requestBusy} className={BTN_PRIMARY}>
                <span className="material-symbols-outlined text-[18px]">lock</span>
                {requestBusy ? 'Đang mở payOS...' : 'Thanh toán & nâng cấp'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default PackagesPage;
