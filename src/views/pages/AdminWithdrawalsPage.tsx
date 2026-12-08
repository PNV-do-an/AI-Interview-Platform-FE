import React, { useEffect, useState } from 'react';
import PaymentService from '../../services/payment.service';
import { Withdrawal } from '../../models/Payment.model';
import { formatVnd } from '../../models/Order.model';
import {
  AdminCard, AdminPageHeader, EmptyBlock, ErrorBlock, LoadingBlock, Pill,
  adminButton, adminInputClass, fmtServer, timeAgo,
} from '../components/adminKit';

/**
 * Duyệt yêu cầu rút tiền (ADMIN-only):
 * GET /withdrawals/admin/pending, POST /withdrawals/admin/{id}/approve|reject.
 */
const AdminWithdrawalsPage: React.FC = () => {
  const [items, setItems] = useState<Withdrawal[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [busyId, setBusyId] = useState<number | null>(null);
  const [noteById, setNoteById] = useState<Record<number, string>>({});

  const load = async () => {
    setLoading(true);
    setError('');
    try {
      const res = await PaymentService.getPendingWithdrawals();
      setItems(res.data.data ?? []);
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Không tải được yêu cầu rút tiền.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { void load(); }, []);

  const process = async (item: Withdrawal, action: 'approve' | 'reject') => {
    setBusyId(item.id);
    setError('');
    setSuccess('');
    try {
      const note = noteById[item.id]?.trim() || undefined;
      if (action === 'approve') {
        await PaymentService.approveWithdrawal(item.id, note);
        setSuccess(`Đã duyệt yêu cầu rút ${formatVnd(item.amount)}.`);
      } else {
        await PaymentService.rejectWithdrawal(item.id, note);
        setSuccess(`Đã từ chối yêu cầu rút ${formatVnd(item.amount)}.`);
      }
      await load();
    } catch (e: any) {
      setError(e?.response?.data?.message || 'Không xử lý được yêu cầu rút tiền.');
    } finally {
      setBusyId(null);
    }
  };

  const totalAmount = items.reduce((sum, item) => sum + item.amount, 0);

  return (
    <div className="flex flex-col gap-space-lg">
      <AdminPageHeader
        crumbs={[{ label: 'Quản trị', to: '/admin/dashboard' }, { label: 'Rút tiền' }]}
        title="Duyệt yêu cầu rút tiền"
        subtitle="Xử lý các yêu cầu rút tiền đang chờ của nhà tuyển dụng / mentor."
        actions={(
          <button type="button" onClick={() => void load()} className={adminButton('ghost')}>
            <span className="material-symbols-outlined text-[18px]">refresh</span>
            Làm mới
          </button>
        )}
      />

      {success && (
        <div className="rounded-xl bg-secondary-container px-4 py-3 text-ds-body-md text-on-secondary-container">
          {success}
        </div>
      )}
      {error && <ErrorBlock message={error} onRetry={load} />}

      <div className="grid grid-cols-1 gap-space-md sm:grid-cols-3">
        <AdminCard>
          <p className="m-0 text-ds-label-md uppercase tracking-wider text-on-surface-variant">Yêu cầu chờ</p>
          <p className="m-0 mt-2 text-ds-headline-xl font-bold text-on-surface">{items.length}</p>
        </AdminCard>
        <AdminCard>
          <p className="m-0 text-ds-label-md uppercase tracking-wider text-on-surface-variant">Tổng tiền chờ duyệt</p>
          <p className="m-0 mt-2 text-ds-headline-lg font-bold text-on-surface">{formatVnd(totalAmount)}</p>
        </AdminCard>
        <AdminCard>
          <p className="m-0 text-ds-label-md uppercase tracking-wider text-on-surface-variant">Ghi chú</p>
          <p className="m-0 mt-2 text-ds-body-sm text-on-surface-variant">
            Ghi chú khi duyệt/từ chối sẽ được lưu vào yêu cầu.
          </p>
        </AdminCard>
      </div>

      {loading ? (
        <AdminCard><LoadingBlock label="Đang tải yêu cầu..." /></AdminCard>
      ) : items.length === 0 ? (
        <AdminCard>
          <EmptyBlock icon="payments" title="Không có yêu cầu nào" description="Mọi yêu cầu rút tiền đã được xử lý." />
        </AdminCard>
      ) : (
        <div className="flex flex-col gap-space-md">
          {items.map((item) => (
            <AdminCard key={item.id} title={`Yêu cầu #${item.id}`} description={`Tạo ${timeAgo(item.createdAt)}`}>
              <div className="grid grid-cols-1 gap-space-md lg:grid-cols-3">
                <div className="flex flex-col gap-1 text-ds-body-md">
                  <p className="m-0">
                    <span className="text-on-surface-variant">Số tiền: </span>
                    <span className="font-semibold text-on-surface">{formatVnd(item.amount)}</span>
                  </p>
                  <p className="m-0">
                    <span className="text-on-surface-variant">Ngân hàng: </span>{item.bankName}
                  </p>
                  <p className="m-0">
                    <span className="text-on-surface-variant">Số tài khoản: </span>
                    <span className="font-mono">{item.accountNumber}</span>
                  </p>
                  <p className="m-0">
                    <span className="text-on-surface-variant">Chủ tài khoản: </span>{item.accountHolder}
                  </p>
                  <p className="m-0 text-ds-body-sm text-on-surface-variant">Mentor #{item.mentorId} · {fmtServer(item.createdAt)}</p>
                </div>
                <div className="lg:col-span-2 flex flex-col gap-space-sm">
                  <input
                    className={adminInputClass}
                    placeholder="Ghi chú xử lý (tuỳ chọn)"
                    value={noteById[item.id] ?? ''}
                    onChange={(e) => setNoteById((prev) => ({ ...prev, [item.id]: e.target.value }))}
                  />
                  <div className="flex flex-wrap items-center gap-space-sm">
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void process(item, 'approve')}
                      className={adminButton('primary', 'disabled:opacity-50')}
                    >
                      <span className="material-symbols-outlined text-[18px]">check_circle</span>
                      Duyệt
                    </button>
                    <button
                      type="button"
                      disabled={busyId === item.id}
                      onClick={() => void process(item, 'reject')}
                      className={adminButton('danger', 'disabled:opacity-50')}
                    >
                      <span className="material-symbols-outlined text-[18px]">cancel</span>
                      Từ chối
                    </button>
                    <Pill tone="warning">Đang chờ</Pill>
                  </div>
                </div>
              </div>
            </AdminCard>
          ))}
        </div>
      )}
    </div>
  );
};

export default AdminWithdrawalsPage;
