import React, { useCallback, useEffect, useMemo, useState } from 'react';
import PaymentService from '../../services/payment.service';
import { AiCreditBalance, AiCreditPackage } from '../../models/Payment.model';
import { CARD, CandidatePageHeader, ICON, SOFT } from '../components/candidateKit';

const money = (value: number) => new Intl.NumberFormat('vi-VN', {
  style: 'currency', currency: 'VND', maximumFractionDigits: 0,
}).format(value);

const AiCreditsPage: React.FC = () => {
  const [balance, setBalance] = useState<AiCreditBalance | null>(null);
  const [packages, setPackages] = useState<AiCreditPackage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busyPackage, setBusyPackage] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const [balanceResponse, packageResponse] = await Promise.all([
        PaymentService.getAiCreditBalance(),
        PaymentService.getAiCreditPackages(),
      ]);
      setBalance(balanceResponse.data?.data ?? null);
      setPackages(packageResponse.data?.data ?? []);
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || 'Không tải được thông tin AI Credit.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const activePackages = useMemo(() => packages.filter((item) => item.active), [packages]);

  const purchase = async (item: AiCreditPackage) => {
    if (!window.confirm(`Xác nhận mua ${item.name} với giá ${money(item.price)}?`)) return;
    setBusyPackage(item.id);
    setError('');
    setNotice('');
    try {
      const response = await PaymentService.purchaseAiCreditPackage(item.id);
      setNotice(response.data?.message || 'Mua credit thành công. Số dư đã được cập nhật.');
      const balanceResponse = await PaymentService.getAiCreditBalance();
      setBalance(balanceResponse.data?.data ?? null);
    } catch (e: any) {
      setError(e?.response?.data?.message || e?.message || 'Không thể mua gói AI Credit.');
    } finally {
      setBusyPackage(null);
    }
  };

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-space-lg px-space-md py-space-xl sm:px-space-lg lg:px-space-xl">
      <CandidatePageHeader
        crumbs={[{ label: 'Tổng quan', to: '/dashboard' }, { label: 'AI Credit' }]}
        title="AI Credit"
        subtitle="Theo dõi số dư và mua thêm lượt sử dụng các tính năng AI khi cần."
        actions={<button type="button" className="h-11 rounded-xl border border-outline-variant bg-surface-container-lowest px-4 text-ds-label-md font-semibold text-on-surface transition-colors hover:bg-surface-container-high" onClick={() => void load()} disabled={loading}><span className={`${ICON} mr-1 align-middle text-[18px]`}>refresh</span>Làm mới</button>}
      />

      {error && <div role="alert" className="rounded-xl border border-error/30 bg-error-container px-space-md py-3 text-ds-body-md text-on-error-container">{error}</div>}
      {notice && <div role="status" className="rounded-xl border border-secondary-teal/30 bg-secondary-container px-space-md py-3 text-ds-body-md text-on-secondary-container">{notice}</div>}

      {loading ? (
        <div className="grid gap-space-md md:grid-cols-2">
          {[1, 2].map((item) => <div key={item} className={`${CARD} h-36 animate-pulse bg-surface-container-low`} />)}
        </div>
      ) : (
        <div className="grid gap-space-md md:grid-cols-2">
          <div className={`${CARD} border border-primary/20 p-space-lg`}>
            <div className="flex items-start justify-between gap-4"><div><p className="m-0 text-ds-label-md text-on-surface-variant">Số dư hiện tại</p><p className="mt-2 text-ds-display-sm font-bold tabular-nums text-on-surface">{balance?.balance ?? 0}<span className="ml-2 text-ds-label-md font-semibold text-primary">credit</span></p></div><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-primary-fixed text-primary"><span className={`${ICON} text-[24px]`}>bolt</span></span></div>
            <p className="mt-3 mb-0 text-ds-body-sm text-on-surface-variant">Credit được meter tự động khi bạn sử dụng tính năng AI.</p>
          </div>
          <div className={`${SOFT} p-space-lg`}>
            <div className="flex items-start justify-between gap-4"><div><p className="m-0 text-ds-label-md text-on-surface-variant">Đã dùng hôm nay</p><p className="mt-2 text-ds-display-sm font-bold tabular-nums text-on-surface">{balance?.todayUsage ?? 0}<span className="ml-2 text-ds-label-md font-semibold text-on-surface-variant">credit</span></p></div><span className="flex h-11 w-11 items-center justify-center rounded-xl bg-surface-container-high text-on-surface-variant"><span className={`${ICON} text-[24px]`}>analytics</span></span></div>
            <p className="mt-3 mb-0 text-ds-body-sm text-on-surface-variant">Theo dõi mức sử dụng để chủ động nạp thêm.</p>
          </div>
        </div>
      )}

      <section>
        <div className="mb-space-md flex items-end justify-between gap-space-md"><div><h2 className="m-0 text-ds-headline-md font-bold text-on-surface">Gói AI Credit</h2><p className="mt-1 mb-0 text-ds-body-sm text-on-surface-variant">Chọn gói phù hợp với nhu cầu luyện tập và phân tích của bạn.</p></div></div>
        {!loading && activePackages.length === 0 ? <div className={`${CARD} p-space-lg text-ds-body-md text-on-surface-variant`}>Hiện chưa có gói credit đang bán.</div> : <div className="grid gap-space-md md:grid-cols-2 xl:grid-cols-3">{activePackages.map((item) => <article key={item.id} className={`${CARD} flex flex-col gap-space-md border border-outline-variant/50 p-space-lg transition-shadow hover:shadow-md`}><div className="flex items-start justify-between gap-3"><div><h3 className="m-0 text-ds-headline-sm font-bold text-on-surface">{item.name}</h3><p className="mt-1 mb-0 text-ds-body-sm text-on-surface-variant">{item.description || 'Gói credit dùng cho các tính năng AI.'}</p></div>{item.discountPercent > 0 && <span className="rounded-full bg-secondary-container px-2.5 py-1 text-ds-label-sm font-bold text-on-secondary-container">-{item.discountPercent}%</span>}</div><div className="flex items-baseline gap-2"><span className="text-ds-display-sm font-bold tabular-nums text-on-surface">{item.credits}</span><span className="text-ds-label-md text-on-surface-variant">credit</span></div><div className="flex items-center justify-between text-ds-body-sm text-on-surface-variant"><span>{money(item.price)}</span><span>{item.validityDays} ngày</span></div><button type="button" className="mt-auto h-11 w-full rounded-xl bg-primary-container px-4 text-ds-label-md font-bold text-on-primary transition-colors hover:bg-primary disabled:cursor-not-allowed disabled:opacity-60" onClick={() => void purchase(item)} disabled={busyPackage !== null}>{busyPackage === item.id ? 'Đang xử lý...' : 'Mua gói này'}</button></article>)}</div>}
      </section>
    </div>
  );
};

export default AiCreditsPage;
