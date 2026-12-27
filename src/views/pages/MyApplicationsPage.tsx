/**
 * Màn "Đơn ứng tuyển của tôi" (mockup Stitch `screen_7`) — route /my-applications, shell CandidateLayout.
 *
 * Giữ nguyên luồng cũ: GET đơn của ứng viên (`fetchMyApplications(page)`), rút đơn
 * (`cancelApplication` + ConfirmDialog), tab lọc trạng thái + tìm kiếm chạy ở client, phân trang,
 * chuyển kiểu xem thẻ/bảng.
 * TẠM TẮT (24/11/2026): đặt lịch phỏng vấn (`openBooking`/`confirmBooking`) — giữ code, comment lại.
 *
 * Số thật trên màn: tổng đơn, trạng thái, điểm sàng lọc, thời gian, phản hồi
 * và CV đính kèm từng đơn. Timeline chi tiết tải từ API, không dựng dữ liệu demo.
 *
 * Sao đổi so với mockup:
 * - "Mã đơn: #APP-2025-089" -> dùng id thật của đơn; "HR Lead: ...", địa chỉ trụ sở, tech stack,
 *   mức lương: BỎ — đơn ứng tuyển không lưu những thông tin đó.
 * - Lịch phỏng vấn: ẩn khỏi giao diện; trạng thái đơn và dữ liệu lịch cũ vẫn giữ nguyên.
 * - Dropdown "Vòng tuyển dụng / Thời gian nộp / Sắp xếp": BỎ — BE không nhận bộ lọc/sắp xếp,
 *   tab trạng thái + ô tìm kiếm (client-side, chỉ áp dụng trên trang đang xem) đã đủ.
 * - Không hiển thị các chỉ số và lời khuyên AI demo khi không có dữ liệu thật.
 */
import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { useCandidateController } from '../../controllers/useCandidateController';
// TẠM TẮT (24/11/2026): đặt lịch phỏng vấn
// import { useSlotController } from '../../controllers/useSlotController';
import { useAuth } from '../../context/AuthContext';
import ProgramService, { saveApplicationCv } from '../../services/program.service';
import {
  APPLICATION_STATUS_LABELS, Application, ApplicationDetail, ApplicationStatus,
} from '../../models/Program.model';
import { parseServerTimestamp } from '../../utils/date';
import ConfirmDialog from '../components/ConfirmDialog';
import ApplicationProgress from '../components/ApplicationProgress';
import {
  EmptyBlock, ErrorBlock, ICON, LoadingBlock, Pill, adminButton, adminInputClass,
  adminTableClass, adminTdClass, adminThClass, fmtServer, timeAgo,
} from '../components/adminKit';
import {
  CARD, CandidatePageHeader, CandidateStat, SOFT, StatusChip, Stepper, type Step,
} from '../components/candidateKit';

interface TabDef {
  key: string;
  label: string;
  statuses: ApplicationStatus[] | null;
}

// Tab phân đoạn của mockup, ánh xạ lên Application.status thật.
const TAB_DEFS: TabDef[] = [
  { key: 'all', label: 'Tất cả', statuses: null },
  { key: 'review', label: 'Đang xét hồ sơ', statuses: ['PENDING', 'SHORTLISTED'] },
  { key: 'interviewed', label: 'Phỏng vấn', statuses: ['SCHEDULED', 'INTERVIEWED'] },
  { key: 'offers', label: 'Đạt yêu cầu & Offer', statuses: ['ACCEPTED'] },
  { key: 'closed', label: 'Đã đóng', statuses: ['REJECTED', 'CANCELLED'] },
];

const STATUS_TONE: Record<ApplicationStatus, 'neutral' | 'primary' | 'success' | 'danger' | 'warning' | 'info'> = {
  PENDING: 'info',
  SHORTLISTED: 'primary',
  SCHEDULED: 'primary',
  INTERVIEWED: 'warning',
  ACCEPTED: 'success',
  REJECTED: 'danger',
  CANCELLED: 'neutral',
};

const STATUS_ICON: Record<ApplicationStatus, string> = {
  PENDING: 'hourglass_empty',
  SHORTLISTED: 'fact_check',
  SCHEDULED: 'calendar_today',
  INTERVIEWED: 'task_alt',
  ACCEPTED: 'verified',
  REJECTED: 'do_not_disturb_on',
  CANCELLED: 'cancel',
};

  const isClosed = (status: ApplicationStatus) => status === 'REJECTED' || status === 'CANCELLED';
/** Tiến trình 4 chặng dẫn xuất từ status + điểm sàng lọc (toàn bộ là số thật). */
const stepsOf = (app: Application): Step[] => {
  const reachedInterview = app.status === 'INTERVIEWED' || app.status === 'ACCEPTED';
  return [
    {
      label: '1. Nộp hồ sơ',
      meta: fmtServer(app.createdAt, 'date'),
      state: 'done',
    },
    {
      label: '2. Xét hồ sơ',
      meta: app.score != null ? `${app.score}/100 điểm sàng lọc` : 'Chưa có điểm sàng lọc',
      state: app.status === 'PENDING' ? 'current' : 'done',
    },
    {
      label: '3. Phỏng vấn',
      state: app.status === 'SCHEDULED' ? 'current' : reachedInterview ? 'done' : 'todo',
    },
    {
      label: '4. Kết quả',
      meta: app.feedback ? 'Đã có phản hồi' : 'Chờ kết luận từ doanh nghiệp',
      state: app.status === 'ACCEPTED'
        ? 'done'
        : isClosed(app.status)
          ? 'failed'
          : 'todo',
    },
  ];
};

const MyApplicationsPage: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedId = Number(searchParams.get('application')) || null;
  const [detail, setDetail] = useState<ApplicationDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [detailReload, setDetailReload] = useState(0);
  const {
    applications, loading, error, successMsg,
    fetchMyApplications, cancelApplication,
    // TẠM TẮT (24/11/2026): bookSlot, clearMessages chỉ dùng cho luồng đặt lịch
    // bookSlot,
    // clearMessages,
  } = useCandidateController();
  // TẠM TẮT (24/11/2026): đặt lịch phỏng vấn
  // const { availableSlots, fetchAvailableSlots } = useSlotController();

  const [page, setPage] = useState(0);
  // TẠM TẮT (24/11/2026): đặt lịch phỏng vấn
  // const [bookingApp, setBookingApp] = useState<Application | null>(null);
  // const [selectedSlot, setSelectedSlot] = useState<number | null>(null);
  const [tab, setTab] = useState('all');
  const [query, setQuery] = useState('');
  const [view, setView] = useState<'cards' | 'table'>('cards');
  const [pendingWithdraw, setPendingWithdraw] = useState<Application | null>(null);

  useEffect(() => {
    if (user?.role === 'ROLE_USER') {
      fetchMyApplications(0);
    }
  }, [user?.role, fetchMyApplications]);

  useEffect(() => {
    if (!selectedId || user?.role !== 'ROLE_USER') {
      setDetail(null);
      setDetailError('');
      return undefined;
    }
    let active = true;
    setDetail(null);
    setDetailError('');
    setDetailLoading(true);
    ProgramService.getApplicationDetail(selectedId)
      .then((response) => {
        if (active) setDetail(response.data.data ?? null);
      })
      .catch(() => {
        if (active) setDetailError('Không tải được tiến độ đơn ứng tuyển này.');
      })
      .finally(() => {
        if (active) setDetailLoading(false);
      });
    return () => { active = false; };
  }, [selectedId, user?.role, detailReload]);

  const openProgress = (id: number) => {
    setSearchParams({ application: String(id) });
    window.setTimeout(() => document.getElementById('application-progress')?.scrollIntoView?.({ behavior: 'smooth' }), 0);
  };

  // TẠM TẮT (24/11/2026): đặt lịch phỏng vấn
  // const openBooking = async (app: Application) => {
  //   clearMessages();
  //   setSelectedSlot(null);
  //   setBookingApp(app);
  //   await fetchAvailableSlots(app.employerId);
  // };
  //
  // const confirmBooking = async () => {
  //   if (!bookingApp || !selectedSlot) return;
  //   const ok = await bookSlot(selectedSlot, bookingApp.id);
  //   if (ok) {
  //     setBookingApp(null);
  //     fetchMyApplications(page);
  //   }
  // };

  const withdraw = (app: Application) => setPendingWithdraw(app);

  const runWithdraw = async () => {
    if (!pendingWithdraw) return;
    const id = pendingWithdraw.id;
    setPendingWithdraw(null);
    const ok = await cancelApplication(id);
    if (ok) {
      await fetchMyApplications(content.length === 1 && page > 0 ? page - 1 : page);
      if (content.length === 1 && page > 0) setPage(page - 1);
      if (selectedId === id) setDetailReload((value) => value + 1);
    }
  };

  const content = useMemo(() => applications?.content ?? [], [applications]);

  const tabCounts = useMemo(
    () =>
      TAB_DEFS.map((t) => ({
        ...t,
        count: content.filter((a) => !t.statuses || t.statuses.includes(a.status)).length,
      })),
    [content]
  );

  const visible = useMemo(() => {
    const def = TAB_DEFS.find((t) => t.key === tab) ?? TAB_DEFS[0];
    const q = query.trim().toLowerCase();
    return content.filter((a) => {
      const inTab = !def.statuses || def.statuses.includes(a.status);
      const inQuery =
        !q ||
        a.companyName.toLowerCase().includes(q) ||
        a.jobTitle.toLowerCase().includes(q);
      return inTab && inQuery;
    });
  }, [content, tab, query]);

  // Đơn nổi bật: ưu tiên đơn đang mở, rồi đơn đầu trang.
  const spotlight = useMemo(() => {
    const open = content.find((a) => !isClosed(a.status) && a.status !== 'ACCEPTED');
    return open ?? content[0] ?? null;
  }, [content]);

  const pageCounts = useMemo(() => {
    const pending = content.filter((a) => a.status === 'PENDING' || a.status === 'SHORTLISTED').length;
    const accepted = content.filter((a) => a.status === 'ACCEPTED').length;
    const interviewing = content.filter((a) => a.status === 'SCHEDULED' || a.status === 'INTERVIEWED').length;
    return { pending, accepted, interviewing };
  }, [content]);

  const lastSync = useMemo(() => {
    const stamps = content
      .map((a) => a.updatedAt)
      .filter((v): v is string => Boolean(v))
      .sort((a, b) => (parseServerTimestamp(b)?.getTime() ?? 0) - (parseServerTimestamp(a)?.getTime() ?? 0));
    return stamps[0] ?? null;
  }, [content]);

  if (!user || user.role !== 'ROLE_USER') {
    return (
      <div className={CARD}>
        <div className="flex flex-col items-center gap-space-sm p-space-lg text-ds-body-md text-slate-600">
          <span className={`${ICON} text-[28px] text-slate-400`}>account_box</span>
          Vui lòng đăng nhập bằng tài khoản ứng viên.
        </div>
      </div>
    );
  }
  if (loading && !applications) return <LoadingBlock label="Đang tải đơn ứng tuyển..." />;

  const total = applications?.totalElements ?? 0;
  const size = applications?.size ?? 10;
  const showingFrom = total === 0 ? 0 : page * size + 1;
  const showingTo = Math.min((page + 1) * size, total);
  const totalPages = applications?.totalPages ?? 1;

  const renderActions = (app: Application, compact = false) => (
    <div className="flex flex-wrap items-center justify-end gap-space-xs">
      <button type="button" onClick={() => openProgress(app.id)} className={adminButton('soft', compact ? 'h-9 px-3' : 'h-10')}>
        <span className={`${ICON} text-[18px]`}>timeline</span>
        Xem tiến độ
      </button>
      {/* TẠM TẮT (24/11/2026): đặt lịch phỏng vấn
      {app.status === 'PENDING' && (
        <button
          type="button"
          className={adminButton('primary', compact ? 'h-9 px-3' : 'h-10')}
          onClick={() => void openBooking(app)}
        >
          <span className={`${ICON} text-[18px]`}>event_available</span>
          Đặt lịch phỏng vấn
        </button>
      )} */}
      {(app.status === 'PENDING' || app.status === 'SHORTLISTED' || app.status === 'SCHEDULED') && (
        <button
          type="button"
          onClick={() => withdraw(app)}
          className={`inline-flex items-center gap-1.5 rounded-lg text-ds-label-md font-semibold text-error transition-colors hover:bg-red-100 ${
            compact ? 'h-9 px-3' : 'h-10 px-4'
          }`}
        >
           <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" className="h-[18px] w-[18px] shrink-0" stroke="currentColor" strokeWidth="1.8">
             <circle cx="12" cy="12" r="9" />
             <path strokeLinecap="round" d="m9 9 6 6m0-6-6 6" />
           </svg>
          Rút đơn ứng tuyển
        </button>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-space-xl">
      <CandidatePageHeader
        crumbs={[{ label: 'Trang chủ', to: '/dashboard' }, { label: 'Đơn ứng tuyển' }]}
        title="Đơn ứng tuyển của tôi"
        subtitle="Xem trạng thái và lịch sử xử lý từng đơn ứng tuyển từ hệ thống."
        status={
          spotlight ? (
            <StatusChip
              label="Đang theo dõi"
              tone="teal"
            />
          ) : undefined
        }
        actions={
          <>
            <Link to="/jobs" className={adminButton('primary', 'h-10 no-underline')}>
              <span className={`${ICON} text-[20px]`}>add_circle</span>
              Tìm việc làm mới
            </Link>
            <button
              type="button"
              onClick={() => fetchMyApplications(page)}
              className={adminButton('ghost', 'h-10')}
            >
              <span className={`${ICON} text-[18px] text-slate-400`}>autorenew</span>
              Làm mới
            </button>
          </>
        }
      />

       {/* Tổng đơn từ API; các số trạng thái chỉ tính trong trang đang xem. */}
       {applications && total > 0 && <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2 lg:grid-cols-3">
        <CandidateStat
          label="Tổng số đơn nộp"
          value={total}
          unit="đơn hồ sơ"
          icon="send"
          tone="primary"
          sub={
            <span className="text-slate-600">
               Đang hiển thị {content.length} đơn ở trang {page + 1}
            </span>
          }
        />
        <CandidateStat
           label="Đang xét hồ sơ"
          value={pageCounts.pending}
          unit="vị trí"
          icon="pending_actions"
          tone="neutral"
          sub={
            <span className="text-slate-600">
              Đếm trong trang đang xem (trang {page + 1})
            </span>
          }
        />
        <CandidateStat
           label="Đang / đã phỏng vấn"
           value={pageCounts.interviewing}
           unit="đơn"
           icon="event_available"
           tone="teal"
           sub={<span className="text-slate-600">Trang này có {pageCounts.accepted} đơn trúng tuyển</span>}
        />
       </div>}

      {error && <ErrorBlock message={error} onRetry={() => fetchMyApplications(page)} />}

      {selectedId && (
        <section id="application-progress" className={`${CARD} scroll-mt-24 p-space-lg`}>
          <div className="mb-4 flex justify-end">
            <button type="button" className={adminButton('ghost', 'h-9')} onClick={() => setSearchParams({})}>Đóng chi tiết</button>
          </div>
          {detailLoading && <LoadingBlock label="Đang tải tiến độ đơn..." />}
          {detailError && (
            <ErrorBlock message={detailError} onRetry={() => setDetailReload((value) => value + 1)} />
          )}
          {detail && <ApplicationProgress detail={detail} />}
        </section>
      )}

      {successMsg && (
        <div className="flex items-start gap-2 rounded-xl bg-teal-100 px-4 py-3 text-ds-body-md text-teal-700" role="status">
          <span className={`${ICON} shrink-0 text-[18px]`}>check_circle</span>
          <span>{successMsg}</span>
        </div>
      )}

      {/* Khối nổi bật: đơn cần chú ý + tiến trình xét duyệt dẫn xuất từ trạng thái thật. */}
      {spotlight && (
        <section className={`relative flex flex-col gap-space-md overflow-hidden rounded-xl p-space-lg ${CARD} shadow-md`}>
          <div className="pointer-events-none absolute -right-20 -top-20 h-80 w-80 rounded-full bg-primary/5 blur-3xl" />
          <div className={`relative flex flex-col gap-space-md rounded-xl bg-slate-50/60 p-space-md lg:flex-row lg:items-center lg:justify-between`}>
            <div className="flex min-w-0 items-start gap-space-md">
              <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-xl bg-indigo-600 text-ds-headline-md font-bold text-on-primary">
                {(spotlight.companyName || '?').slice(0, 3).toUpperCase()}
              </span>
              <div className="flex min-w-0 flex-col gap-1">
                <div className="flex flex-wrap items-center gap-space-xs">
                  <Pill tone={STATUS_TONE[spotlight.status]} icon={STATUS_ICON[spotlight.status]}>
                    {APPLICATION_STATUS_LABELS[spotlight.status]}
                  </Pill>
                  <span className="text-ds-label-sm text-slate-400">Mã đơn #{spotlight.id}</span>
                </div>
                <h2 className="m-0 text-ds-headline-md text-slate-900">{spotlight.jobTitle}</h2>
                <div className="flex flex-wrap items-center gap-x-space-md gap-y-1 text-ds-body-sm text-slate-600">
                  <span className="flex items-center gap-1">
                    <span className={`${ICON} text-[16px] text-slate-400`}>apartment</span>
                    {spotlight.companyName}
                  </span>
                  <span className="flex items-center gap-1">
                    <span className={`${ICON} text-[16px] text-slate-400`}>calendar_today</span>
                    Ngày nộp: {fmtServer(spotlight.createdAt, 'date')} ({timeAgo(spotlight.createdAt)})
                  </span>
                   {spotlight.cvFileName && (
                    <span className="flex items-center gap-1">
                      <span className={`${ICON} text-[16px] text-slate-400`}>description</span>
                       {spotlight.cvFileName}
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-space-sm self-end lg:self-center">
              {renderActions(spotlight)}
            </div>
          </div>

          <div className="relative flex flex-col gap-space-sm">
            <div className="flex flex-wrap items-center justify-between gap-space-xs">
              <span className="text-ds-label-md uppercase tracking-wider text-slate-900">
                 Tóm tắt theo trạng thái hiện tại
              </span>
              <span className="text-ds-body-sm font-semibold text-primary">
                {APPLICATION_STATUS_LABELS[spotlight.status]}
              </span>
            </div>
            <Stepper steps={stepsOf(spotlight)} />
          </div>

          {spotlight.feedback && (
            <div className={`relative flex items-start gap-space-sm p-space-md text-ds-body-md text-slate-600 ${SOFT}`}>
              <span className={`${ICON} text-[20px] text-slate-400`}>chat</span>
              <span>{spotlight.feedback}</span>
            </div>
          )}

           <div className={`relative flex flex-wrap items-center justify-between gap-3 p-space-md ${SOFT}`}>
             <div>
               <p className="m-0 text-ds-label-md font-bold text-slate-900">Lịch sử xử lý đơn</p>
               <p className="m-0 mt-1 text-ds-body-sm text-slate-600">
                 Xem từng lần cập nhật trạng thái do hệ thống ghi nhận cho đơn #{spotlight.id}.
               </p>
             </div>
             <button type="button" className={adminButton('soft', 'h-10')} onClick={() => openProgress(spotlight.id)}>
               <span className={`${ICON} text-[16px]`}>timeline</span>
               Xem tiến độ thực tế
             </button>
           </div>
        </section>
      )}

       {/* Thanh tab + tìm kiếm + chuyển kiểu xem. */}
       {applications && total > 0 && <section className={`${CARD} flex flex-col gap-space-md p-space-lg`}>
        <div className="flex flex-wrap items-center justify-between gap-space-sm">
          <div className="flex max-w-full items-center gap-space-xs overflow-x-auto pb-1">
            {tabCounts.map((t) => {
              const active = t.key === tab;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setTab(t.key)}
                  className={`whitespace-nowrap rounded-full px-space-md py-2 text-ds-label-md font-semibold transition-colors ${
                    active
                      ? 'bg-primary text-on-primary shadow-sm'
                      : 'bg-slate-50 text-slate-600 hover:bg-slate-200 hover:text-slate-900'
                  }`}
                >
                  {t.label}
                  <span className="ml-1.5 tabular-nums opacity-80">{t.count}</span>
                </button>
              );
            })}
          </div>
          <span className="flex items-center gap-1 text-ds-body-sm text-slate-400">
            <span className={`${ICON} text-[18px]`}>sync</span>
            {lastSync ? `Cập nhật ${timeAgo(lastSync)} trước` : 'Chưa có mốc cập nhật'}
          </span>
        </div>

        <div className="flex flex-col gap-space-sm md:flex-row md:items-center">
          <div className="relative flex-1">
            <span className={`${ICON} pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[20px] text-slate-400`}>
              search
            </span>
            <input
              className={`${adminInputClass} pl-11`}
              placeholder="Tìm theo vị trí hoặc tên doanh nghiệp..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Tìm theo vị trí hoặc tên doanh nghiệp"
            />
          </div>
          <div className="flex items-center gap-1 rounded-lg bg-slate-50 p-1">
            {(['cards', 'table'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                title={mode === 'cards' ? 'Xem dạng thẻ' : 'Xem dạng bảng'}
                aria-label={mode === 'cards' ? 'Xem dạng thẻ' : 'Xem dạng bảng'}
                onClick={() => setView(mode)}
                className={`flex h-8 w-8 items-center justify-center rounded transition-all ${
                  view === mode
                    ? 'bg-white text-primary shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                <span className={`${ICON} text-[18px]`}>{mode === 'cards' ? 'view_agenda' : 'table_rows'}</span>
              </button>
            ))}
          </div>
        </div>

        <p className="text-ds-body-sm text-slate-400">
          Tab và ô tìm kiếm lọc trên trang đang xem (trang {page + 1}/{totalPages}); đơn ở trang khác
          vẫn tính trong card "Tổng số đơn nộp".
        </p>
       </section>}

      {!applications && error ? null : !applications || total === 0 ? (
        <section className={`${CARD} p-space-lg`}>
          <EmptyBlock
            icon="description"
            title="Chưa có đơn ứng tuyển nào"
             description="Ứng tuyển một tin tuyển dụng để theo dõi tiến trình xét duyệt tại đây."
            action={
              <button type="button" className={adminButton('primary')} onClick={() => navigate('/jobs')}>
                Xem tin tuyển dụng
              </button>
            }
          />
        </section>
      ) : visible.length === 0 ? (
        <section className={`${CARD} p-space-lg`}>
          <EmptyBlock icon="filter_list_off" title="Không có đơn ứng tuyển khớp bộ lọc." />
        </section>
      ) : view === 'cards' ? (
        <div className="flex flex-col gap-space-md">
          {visible.map((app) => (
            <article key={app.id} className={`${CARD} flex flex-col gap-space-md p-space-lg transition-shadow hover:shadow-md`}>
              <div className="flex flex-col gap-space-sm md:flex-row md:items-start md:justify-between">
                <div className="flex min-w-0 items-start gap-space-sm">
                  <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-slate-200 text-ds-headline-md font-bold text-primary">
                    {(app.companyName || '?').slice(0, 2).toUpperCase()}
                  </span>
                  <div className="flex min-w-0 flex-col gap-1">
                    <div className="flex flex-wrap items-center gap-space-xs">
                      <h2 className="m-0 text-ds-headline-sm font-semibold text-slate-900">{app.jobTitle}</h2>
                      <Pill tone={STATUS_TONE[app.status]} icon={STATUS_ICON[app.status]}>
                        {APPLICATION_STATUS_LABELS[app.status]}
                      </Pill>
                    </div>
                    <div className="flex flex-wrap items-center gap-x-space-md gap-y-1 text-ds-body-sm text-slate-600">
                      <span className="flex items-center gap-1">
                        <span className={`${ICON} text-[16px] text-slate-400`}>apartment</span>
                        {app.companyName}
                      </span>
                      <span className="flex items-center gap-1">
                        <span className={`${ICON} text-[16px] text-slate-400`}>schedule</span>
                        Đã nộp {fmtServer(app.createdAt, 'date')} • {timeAgo(app.createdAt)}
                      </span>
                      {app.score != null && (
                        <span className="flex items-center gap-1">
                          <span className={`${ICON} text-[16px] text-slate-400`}>auto_awesome</span>
                          Điểm sàng lọc {app.score}/100
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <span className="shrink-0 text-ds-label-sm text-slate-400">#{app.id}</span>
              </div>

              <div className="flex flex-col gap-space-sm rounded-xl bg-slate-50 p-space-md">
                <Stepper steps={stepsOf(app)} />
                {app.feedback && (
                  <p className="m-0 text-ds-body-sm text-slate-600">{app.feedback}</p>
                )}
              </div>

              <div className="flex flex-col items-stretch justify-between gap-space-sm sm:flex-row sm:items-center">
                {app.cvFileName ? (
                  <button
                    type="button"
                    className="flex items-center gap-1 text-ds-body-sm text-primary hover:underline"
                    onClick={() => void saveApplicationCv(app.id, app.cvFileName!).catch(() => window.alert('Không tải được CV đính kèm.'))}
                  >
                    <span className={`${ICON} text-[16px]`}>download</span>
                    CV đã nộp: {app.cvFileName}
                  </button>
                ) : (
                  <span className="text-ds-body-sm text-slate-400">Đơn này không đính kèm CV</span>
                )}
                {renderActions(app)}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <section className={`${CARD} overflow-hidden`}>
          <div className="overflow-x-auto">
            <table className={adminTableClass}>
              <thead>
                <tr>
                  <th className={adminThClass}>Vị trí</th>
                  <th className={adminThClass}>Doanh nghiệp</th>
                  <th className={adminThClass}>Ngày nộp</th>
                  <th className={adminThClass}>Trạng thái</th>
                  <th className={`${adminThClass} text-center`}>Điểm sàng lọc</th>
                  <th className={`${adminThClass} text-right`}>Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((app) => (
                  <tr key={app.id} className="transition-colors hover:bg-slate-50/60">
                    <td className={adminTdClass}>
                      <div className="flex flex-col gap-0.5">
                        <span className="font-semibold text-slate-900">{app.jobTitle}</span>
                        {app.feedback && (
                          <span className="text-ds-body-sm text-slate-600">{app.feedback}</span>
                        )}
                      </div>
                    </td>
                    <td className={adminTdClass}>
                      <div className="flex items-center gap-space-sm">
                        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-200 text-ds-label-md font-bold text-primary">
                          {(app.companyName || '?').slice(0, 2).toUpperCase()}
                        </span>
                        <span className="text-ds-label-md text-slate-900">{app.companyName}</span>
                      </div>
                    </td>
                    <td className={adminTdClass}>
                      <div className="flex flex-col whitespace-nowrap">
                        <span className="text-ds-label-md text-slate-900">{fmtServer(app.createdAt, 'date')}</span>
                        <span className="text-ds-body-sm text-slate-400">{timeAgo(app.createdAt)}</span>
                      </div>
                    </td>
                    <td className={adminTdClass}>
                      <Pill tone={STATUS_TONE[app.status]} icon={STATUS_ICON[app.status]}>
                        {APPLICATION_STATUS_LABELS[app.status]}
                      </Pill>
                    </td>
                    <td className={`${adminTdClass} text-center`}>
                      {app.score != null ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2.5 py-0.5 text-ds-label-md font-bold tabular-nums text-slate-900">
                          {app.score}/100
                        </span>
                      ) : (
                        <span className="text-slate-400">—</span>
                      )}
                    </td>
                    <td className={`${adminTdClass} text-right`}>{renderActions(app, true)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {content.length > 0 && totalPages > 1 && (
        <div className={`${CARD} flex flex-col items-center justify-between gap-space-md p-space-md sm:flex-row`}>
          <span className="text-ds-body-sm text-slate-400">
            Hiển thị <span className="font-semibold text-slate-900">{showingFrom}–{showingTo}</span> trong tổng số{' '}
            <span className="font-semibold text-slate-900">{total}</span> đơn ứng tuyển
          </span>
          <div className="flex items-center gap-space-xs">
            <button
              type="button"
              disabled={page <= 0}
              onClick={() => {
                setPage(page - 1);
                fetchMyApplications(page - 1);
              }}
              className={adminButton('ghost', 'h-9 px-3 disabled:opacity-40')}
            >
              <span className={`${ICON} text-[18px]`}>chevron_left</span>
              Trước
            </button>
            {Array.from(
              { length: Math.min(5, totalPages) },
              (_, i) => Math.max(0, Math.min(page - 2, totalPages - 5)) + i,
            ).map((i) => (
              <button
                key={i}
                type="button"
                onClick={() => {
                  setPage(i);
                  fetchMyApplications(i);
                }}
                className={`h-8 w-8 rounded-lg text-ds-label-md font-semibold transition-colors ${
                  i === page
                    ? 'bg-primary text-on-primary shadow-sm'
                    : 'bg-white text-slate-600 hover:bg-slate-200'
                }`}
              >
                {i + 1}
              </button>
            ))}
            <button
              type="button"
              disabled={page + 1 >= totalPages}
              onClick={() => {
                setPage(page + 1);
                fetchMyApplications(page + 1);
              }}
              className={adminButton('ghost', 'h-9 px-3 disabled:opacity-40')}
            >
              Sau
              <span className={`${ICON} text-[18px]`}>chevron_right</span>
            </button>
          </div>
        </div>
      )}

       {content.some((app) => app.status === 'SCHEDULED' || app.status === 'SHORTLISTED') && (
       <div className="flex flex-col items-center justify-between gap-space-lg rounded-xl bg-gradient-to-r from-primary to-primary-container p-space-lg text-on-primary md:flex-row">
        <div className="flex items-center gap-space-md">
          <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-white/10 backdrop-blur-md">
            <span className={`${ICON} text-[30px] text-secondary-fixed`}>auto_awesome</span>
          </span>
          <div className="flex flex-col gap-1">
            <h3 className="m-0 text-ds-headline-md font-bold text-on-primary">
               Chuẩn bị cho vòng phỏng vấn
            </h3>
            <p className="m-0 max-w-xl text-ds-body-md text-on-primary-container">
               Bạn có đơn đang trong quy trình tuyển dụng. Có thể luyện một phiên phỏng vấn thử trước khi trao đổi với nhà tuyển dụng.
            </p>
          </div>
        </div>
        <Link
          to="/mock-interviews"
          className="inline-flex h-12 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-secondary-fixed px-space-lg text-ds-label-lg font-bold text-on-secondary-fixed shadow-sm no-underline transition-all hover:brightness-105 md:w-auto"
        >
          <span className={`${ICON} text-[20px]`}>play_circle</span>
           Luyện phỏng vấn AI
         </Link>
       </div>
       )}

      {/* TẠM TẮT (24/11/2026): modal đặt lịch phỏng vấn
      {bookingApp && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-black/40 p-4">
          <div className={`flex max-h-[80vh] w-full max-w-[520px] flex-col gap-space-md overflow-y-auto p-space-lg ${CARD}`}>
            <div className="flex items-start justify-between gap-space-sm">
              <div>
                <h3 className="m-0 text-ds-headline-sm font-bold text-slate-900">
                  Chọn giờ phỏng vấn — {bookingApp.jobTitle}
                </h3>
                <p className="mt-0.5 text-ds-body-sm text-slate-600">{bookingApp.companyName}</p>
              </div>
              <button
                type="button"
                aria-label="Đóng"
                onClick={() => setBookingApp(null)}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-200 hover:text-slate-900"
              >
                <span className={`${ICON} text-[20px]`}>close</span>
              </button>
            </div>

            {availableSlots.length === 0 ? (
              <EmptyBlock
                icon="event_busy"
                title="Chưa có khung giờ trống"
                description="Doanh nghiệp chưa mở lịch cho đơn này. Vui lòng quay lại sau."
              />
            ) : (
              <div className="flex flex-col gap-2">
                {availableSlots.map((s) => {
                  const active = selectedSlot === s.id;
                  return (
                    <label
                      key={s.id}
                      className={`flex cursor-pointer items-center gap-space-sm rounded-lg border px-space-md py-space-sm text-ds-body-md transition-colors ${
                        active
                          ? 'border-primary bg-primary-fixed text-indigo-700'
                          : 'border-slate-200/60 bg-white text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="radio"
                        name="slot"
                        checked={active}
                        onChange={() => setSelectedSlot(s.id)}
                        className="mr-1 accent-[#4f46e5]"
                      />
                      <span className={`${ICON} text-[18px] text-slate-400`}>schedule</span>
                      <span>
                        {fmtServer(s.startTime, 'datetime')} — {fmtServer(s.endTime, 'time')}
                      </span>
                    </label>
                  );
                })}
              </div>
            )}

            <div className="flex justify-end gap-space-sm">
              <button type="button" className={adminButton('ghost')} onClick={() => setBookingApp(null)}>
                Đóng
              </button>
              {availableSlots.length > 0 && (
                <button
                  type="button"
                  className={adminButton('primary', 'disabled:opacity-40')}
                  onClick={() => void confirmBooking()}
                  disabled={!selectedSlot}
                >
                  <span className={`${ICON} text-[18px]`}>check</span>
                  Xác nhận và đặt lịch
                </button>
              )}
            </div>
          </div>
        </div>
      )} */}

      <ConfirmDialog
        open={pendingWithdraw !== null}
        title="Rút đơn ứng tuyển này?"
        message={
          pendingWithdraw
            ? `Đơn ứng tuyển cho "${pendingWithdraw.jobTitle}" sẽ bị huỷ. Không thể hoàn tác.`
            : ''
        }
        confirmLabel="Rút đơn"
        cancelLabel="Giữ lại"
        danger
        onConfirm={() => void runWithdraw()}
        onCancel={() => setPendingWithdraw(null)}
      />
    </div>
  );
};

export default MyApplicationsPage;
