import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import ProgramService from '../../services/program.service';
import CvService from '../../services/cv.service';
import InterviewService from '../../services/interview.service';
import { useDashboardResource } from '../../hooks/useDashboardResource';
import OrderService from '../../services/order.service';
import { APPLICATION_STATUS_LABELS, Application } from '../../models/Program.model';
import { Order, formatVnd } from '../../models/Order.model';
import { InterviewCompetencyScores, InterviewSession } from '../../models/Interview.model';
import { parseServerTimestamp } from '../../utils/date';
import {
  CARD,
  CandidatePageHeader,
  CandidateStat,
  ICON,
  SOFT,
  StatusChip,
  Stepper,
  Step,
} from '../components/candidateKit';
import { LoadingBlock, Pill, ErrorBlock } from '../components/adminKit';

/**
 * Tổng quan ứng viên — mockup `t_ng_quan_ng_vi_n_ai_interview_platform` (2026-10-26).
 *
 * Số thật: đơn ứng tuyển (`GET /applications/my`), phiên luyện
 * AI (`GET /interviews/my`), điểm AI (`overallScore`), tin tuyển dụng (`GET /jobs`).
 * Khối demo có dán nhãn: gợi ý trọng tâm của "AI Copilot" cho vòng kế tiếp và "Mẹo vàng".
 * Năng lực cốt lõi lấy trung bình rubric báo cáo đã lưu cho ứng viên hiện tại.
 * Bỏ hẳn so với mockup: "Lượt NTD xem hồ sơ" (không có column đếm view), nút "Vào phòng Google
 * Meet" (không có meeting URL), "Chỉ số sẵn sàng tuyển dụng + Top 5% Frontend" (percentile).
 */

const fmtTime = new Intl.DateTimeFormat('vi-VN', { hour: '2-digit', minute: '2-digit' });
const fmtShort = new Intl.DateTimeFormat('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });

const greeting = () => {
  const h = new Date().getHours();
  if (h < 12) return 'Chào buổi sáng';
  if (h < 18) return 'Chào buổi chiều';
  return 'Chào buổi tối';
};

/** Nhãn dải điểm — dẫn xuất từ điểm thật, cùng thang với màn Báo cáo. */
const scoreBand = (score: number) =>
  score >= 90 ? 'Xuất sắc' : score >= 80 ? 'Tốt' : score >= 70 ? 'Khá tốt' : score >= 50 ? 'Cần cải thiện' : 'Cần cố gắng';

/**
 * Ánh xạ `Application.status` thành 5 chặng tuyển dụng của mockup. Đây là cách trình bày
 * lại đúng trạng thái thật từ BE, không phải dữ liệu mới.
 */
const stagesOf = (app: Application): Step[] => {
  const order: Record<Application['status'], number> = {
    PENDING: 1, SCHEDULED: 2, INTERVIEWED: 3, ACCEPTED: 4, REJECTED: 3, CANCELLED: 3,
  };
  const at = order[app.status];
  const failed = app.status === 'REJECTED' || app.status === 'CANCELLED';
  const state = (i: number): Step['state'] => {
    if (failed && i >= at) return i === at ? 'failed' : 'todo';
    if (i < at) return 'done';
    if (i === at) return 'current';
    return 'todo';
  };
  return [
    { label: 'Nộp CV', state: 'done' },
    { label: 'Sơ loại HR', state: state(1) },
    { label: 'Phỏng vấn', state: state(2) },
    { label: 'Đánh giá', state: state(3) },
    { label: app.status === 'ACCEPTED' ? 'Trúng tuyển' : 'Kết quả', state: state(4) },
  ];
};

const monogram = (name?: string) =>
  (name || '-')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('') || '-';

const loadApplications = () => ProgramService.getMyApplications({ page: 0, size: 10 }).then((r) => r.data.data!);
const loadProfile = () => ProgramService.getMyProfile().then((r) => r.data.data!);
const loadCv = () => CvService.getMyCv().then((r) => r.data.data!);
const loadSessions = () => InterviewService.getMySessions({ page: 0, size: 10 }).then((r) => r.data.data!);
const loadCompetencies = () => InterviewService.getMyCompetencyScores().then((r) => r.data.data!);
const loadJobs = () => ProgramService.searchJobs({ page: 0, size: 5 }).then((r) => r.data.data!.content);

const CandidateDashboard: React.FC = () => {
  const { user } = useAuth();
  const applications = useDashboardResource(loadApplications, 'Không tải được đơn ứng tuyển');
  const profile = useDashboardResource(loadProfile, 'Không tải được hồ sơ');
  const cv = useDashboardResource(loadCv, 'Không tải được CV');
  const interviews = useDashboardResource(loadSessions, 'Không tải được phiên luyện tập');
  const competencies = useDashboardResource<InterviewCompetencyScores>(loadCompetencies, 'Không tải được điểm năng lực');
  const jobsResource = useDashboardResource(loadJobs, 'Không tải được việc làm');
  const jobs = jobsResource.data ?? [];
  const apps = useMemo(() => applications.data?.content ?? [], [applications.data]);

  const counts = useMemo(() => {
    const by = (s: Application['status']) => apps.filter((a) => a.status === s).length;
    return {
      total: applications.data?.totalElements ?? apps.length,
      pending: by('PENDING'),
      scheduled: by('SCHEDULED'),
      interviewed: by('INTERVIEWED'),
      accepted: by('ACCEPTED'),
    };
  }, [apps, applications.data]);

  const sessions = useMemo(() => interviews.data?.content ?? [], [interviews.data]);
  const recentSessions = useMemo(() => {
    const unfinished = sessions.filter((session) => session.status !== 'COMPLETED');
    const completed = sessions.filter((session) => session.status === 'COMPLETED');
    return [...unfinished, ...completed].slice(0, 4);
  }, [sessions]);
  const unfinishedCount = sessions.filter((session) => session.status !== 'COMPLETED').length;

  const scored = useMemo(
    () => sessions.filter((s: InterviewSession) => s.status === 'COMPLETED' && s.overallScore != null),
    [sessions],
  );
  const avgScore = scored.length
    ? Math.round(scored.reduce((sum, s) => sum + (s.overallScore ?? 0), 0) / scored.length)
    : null;

  const cvFileName = cv.data?.fileName || profile.data?.cvFileName;
  const resourceState = (resource: { loading: boolean; error: string; retry: () => void }) =>
    resource.loading ? <LoadingBlock /> : resource.error ? (
      <div><ErrorBlock message={resource.error} /><button type="button" onClick={resource.retry} className="mt-2 text-primary underline">Thử lại</button></div>
    ) : null;

  return (
    <div className="flex flex-col gap-space-lg">
      <CandidatePageHeader
        crumbs={[{ label: 'Trang chủ', to: '/dashboard' }, { label: 'Tổng quan' }]}
        status={<StatusChip label="AI Copilot: Đang theo dõi tiến trình tuyển dụng" />}
        title={`${greeting()}, ${user?.fullName ?? 'bạn'}! 👋`}
        subtitle={applications.loading || applications.error ? 'Đang cập nhật tiến trình ứng tuyển.' : `Bạn có ${counts.pending + counts.scheduled + counts.interviewed} hồ sơ đang trong quy trình tuyển dụng.`}
        actions={
          <div className="grid w-full grid-cols-1 gap-2 sm:flex sm:w-auto">
            <Link to="/mock-interviews" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl bg-primary px-5 text-base font-bold text-on-primary shadow-[0_5px_0_rgb(40_33_46_/_0.16)] transition-all hover:-translate-y-0.5 hover:bg-primary-hover hover:shadow-[0_7px_0_rgb(40_33_46_/_0.16)] active:translate-y-0 active:shadow-sm no-underline">
              <span className={`${ICON} text-[18px] text-secondary-container`}>smart_toy</span>
              Luyện phỏng vấn AI ngay
            </Link>
            <Link to="/my-profile" className="inline-flex min-h-12 items-center justify-center gap-2 rounded-xl border border-outline-variant bg-surface-container-high px-5 text-base font-bold text-on-surface transition-all hover:-translate-y-0.5 hover:border-primary/30 hover:bg-surface-container-highest no-underline">
              <span className={`${ICON} text-[18px] text-slate-600`}>edit_document</span>
              Cập nhật CV &amp; Hồ sơ
            </Link>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2 lg:grid-cols-3">
        <CandidateStat
          label="Điểm AI trung bình"
          value={interviews.loading || interviews.error ? '—' : avgScore ?? '—'}
          unit={!interviews.loading && !interviews.error && avgScore != null ? '/100' : undefined}
          icon="analytics"
          tone="primary"
          barPct={!interviews.loading && !interviews.error ? avgScore ?? 0 : 0}
          sub={
            avgScore != null ? (
              <>
                <span className="font-semibold text-teal-600">{scoreBand(avgScore)}</span>
                <span className="text-slate-400">•</span>
                <span className="text-slate-600">{scored.length} phiên đã chấm</span>
              </>
            ) : (
              <span className="text-slate-600">{interviews.loading ? 'Đang tải phiên luyện tập' : interviews.error ? 'Chưa tải được phiên luyện tập' : 'Chưa có phiên nào được chấm'}</span>
            )
          }
        />
        <CandidateStat
          label="Đơn theo dõi"
          value={applications.loading || applications.error ? '—' : counts.total}
          unit="hồ sơ"
          icon="send"
          tone="teal"
          barPct={counts.total ? Math.round(((counts.scheduled + counts.interviewed + counts.accepted) / counts.total) * 100) : 0}
          sub={
            <>
              <span className="font-semibold text-on-tertiary-fixed-variant">{applications.loading || applications.error ? '—' : counts.pending} chờ phỏng vấn</span>
              <span className="text-slate-400">•</span>
              <span className="font-semibold text-teal-600">{applications.loading || applications.error ? '—' : counts.accepted} có Offer</span>
            </>
          }
        />
        <CandidateStat
          label="Hồ sơ & CV"
          value={cv.loading || profile.loading || cv.error || profile.error ? '—' : cvFileName ? 'Đã có CV' : 'Chưa tải lên'}
          icon="description"
          tone="neutral"
          barPct={cv.loading || profile.loading || cv.error || profile.error ? 0 : cvFileName ? 100 : 30}
          sub={<span className="truncate font-mono text-slate-600">{cv.loading || profile.loading ? 'Đang tải hồ sơ & CV' : cv.error || profile.error ? 'Chưa tải được hồ sơ & CV' : cvFileName ?? 'Cập nhật CV để tăng độ khớp'}</span>}
        />
      </div>
      {(cv.error || profile.error) && (
        <div className="flex gap-4">
          {cv.error && <button type="button" className="text-primary underline" onClick={cv.retry}>Thử tải lại CV</button>}
          {profile.error && <button type="button" className="text-primary underline" onClick={profile.retry}>Thử tải lại hồ sơ</button>}
        </div>
      )}

      <div className="grid grid-cols-1 items-start gap-space-lg lg:grid-cols-12">
        {/* ============ CỘT TRÁI (8 cột) ============ */}
        <div className="flex flex-col gap-space-lg lg:col-span-8">
          {/* Tiến độ đơn ứng tuyển */}
          <section className={`${CARD} flex flex-col gap-space-md p-space-lg`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex flex-col">
                <h2 className="m-0 text-ds-headline-sm font-bold tracking-tight text-slate-900">Tiến độ đơn ứng tuyển gần đây</h2>
                <span className="text-ds-body-sm text-slate-600">Theo dõi sát sao từng chặng tuyển dụng được tự động đồng bộ</span>
              </div>
              <Link to="/my-applications" className="flex shrink-0 items-center gap-1 text-ds-label-md text-primary hover:underline">
                <span>Xem tất cả {applications.data ? `${counts.total} ` : ''}đơn</span>
                <span className={`${ICON} text-[16px]`}>arrow_forward</span>
              </Link>
            </div>

            {applications.loading || applications.error ? resourceState(applications) : apps.length === 0 ? (
              <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-200 px-6 py-10 text-center">
                <span className={`${ICON} text-[28px] text-slate-600`}>inbox</span>
                <p className="m-0 text-ds-headline-sm font-semibold text-slate-900">Chưa có đơn ứng tuyển</p>
                <p className="m-0 text-ds-body-sm text-slate-600">Xem bảng tin tuyển dụng để gửi đơn ứng tuyển đầu tiên.</p>
                <Link to="/jobs" className="mt-2 inline-flex h-10 items-center gap-2 rounded-lg bg-indigo-600 px-4 text-ds-label-md font-semibold text-on-primary no-underline">
                  Xem tin tuyển dụng
                </Link>
              </div>
            ) : (
              <div className="flex flex-col gap-space-md">
                {apps.slice(0, 3).map((app) => (
                  <div key={app.id} className={`${SOFT} flex flex-col gap-space-sm p-space-md`}>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-space-sm">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-white text-ds-label-lg font-bold text-primary shadow-sm">
                          {monogram(app.companyName)}
                        </div>
                        <div className="min-w-0">
                          <h3 className="m-0 text-ds-label-lg text-slate-900">{app.companyName}</h3>
                          <p className="m-0 truncate text-ds-body-sm text-slate-600">{app.jobTitle}</p>
                        </div>
                      </div>
                      <Pill tone={app.status === 'ACCEPTED' ? 'success' : app.status === 'REJECTED' || app.status === 'CANCELLED' ? 'danger' : 'primary'}>
                        {APPLICATION_STATUS_LABELS[app.status]}
                      </Pill>
                    </div>
                    <Stepper steps={stagesOf(app)} />
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Lịch sử luyện tập AI */}
          <section className={`${CARD} flex min-h-[248px] flex-col gap-space-md p-space-lg`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-space-xs">
                <span className={`${ICON} text-[22px] text-primary`}>smart_toy</span>
                <h2 className="m-0 text-ds-headline-sm font-bold tracking-tight text-slate-900">Lịch sử luyện tập AI gần nhất</h2>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-ds-label-sm text-slate-600">
                   Tổng số: {interviews.data?.totalElements ?? '—'} phiên luyện
                </span>
                {unfinishedCount > 0 && (
                  <span className="rounded-full bg-tertiary-fixed px-2.5 py-1 text-ds-label-sm font-semibold text-on-tertiary-fixed-variant">
                    {unfinishedCount} bài chưa hoàn tất
                  </span>
                )}
                <Link to="/mock-interviews/history" className="text-ds-label-md text-primary hover:underline">
                  Xem báo cáo
                </Link>
              </div>
            </div>
             {interviews.loading || interviews.error ? resourceState(interviews) : sessions.length === 0 ? (
              <p className="m-0 text-ds-body-md text-slate-600">Chưa có phiên luyện tập nào.</p>
            ) : (
              <>
                <div className="space-y-2 md:hidden">
                {recentSessions.map((s) => {
                  const at = parseServerTimestamp(s.completedAt ?? s.createdAt);
                  const to = s.status === 'COMPLETED' ? `/mock-interviews/${s.id}/result` : `/mock-interviews/${s.id}`;
                  return (
                    <article key={s.id} className={`${SOFT} flex flex-col gap-3 p-space-md`}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex min-w-0 items-start gap-2">
                          <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-teal-600" />
                          <div className="min-w-0">
                            <h3 className="m-0 truncate text-ds-label-lg font-bold text-slate-900">{s.jobTitle || s.topic || `Phiên ${s.mode}`}</h3>
                            <p className="m-0 mt-1 text-ds-body-sm text-slate-600">
                              {at ? `${fmtShort.format(at)}, ${fmtTime.format(at)}` : 'Chưa có thời gian'}
                            </p>
                          </div>
                        </div>
                        <Link to={to} className="inline-flex min-h-11 shrink-0 items-center rounded-lg px-3 text-ds-label-md font-bold text-primary no-underline transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50">
                          {s.status === 'COMPLETED' ? 'Xem' : 'Tiếp tục'}
                        </Link>
                      </div>
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-surface-container-high/60 pt-2">
                        <span className="text-ds-body-sm text-slate-600">
                          Điểm AI:{' '}
                          {s.overallScore != null ? <strong className="text-ds-label-lg text-primary">{Math.round(s.overallScore)}/100</strong> : 'Chưa chấm'}
                        </span>
                        {s.status !== 'COMPLETED' ? (
                          <Pill tone="warning">Đang làm bài</Pill>
                        ) : s.overallScore != null ? (
                          <Pill tone={s.overallScore >= 80 ? 'success' : s.overallScore >= 50 ? 'warning' : 'danger'}>
                            {scoreBand(Math.round(s.overallScore))}
                          </Pill>
                        ) : (
                          <Pill>Đã hoàn thành</Pill>
                        )}
                      </div>
                    </article>
                  );
                })}
                </div>
                <div className="hidden overflow-x-auto md:block">
                <table className="w-full border-collapse text-left">
                  <thead>
                    <tr className="bg-slate-50 text-ds-label-sm uppercase tracking-wider text-slate-600">
                      <th className="rounded-l-lg px-space-md py-2.5 font-semibold">Chủ đề mô phỏng</th>
                      <th className="px-space-md py-2.5 font-semibold">Thời gian</th>
                      <th className="px-space-md py-2.5 font-semibold">Điểm số AI</th>
                      <th className="px-space-md py-2.5 font-semibold">Đánh giá chung</th>
                      <th className="rounded-r-lg px-space-md py-2.5 text-right font-semibold">Thao tác</th>
                    </tr>
                  </thead>
                  <tbody className="text-ds-body-sm">
                    {recentSessions.map((s) => {
                      const at = parseServerTimestamp(s.completedAt ?? s.createdAt);
                      const to = s.status === 'COMPLETED' ? `/mock-interviews/${s.id}/result` : `/mock-interviews/${s.id}`;
                      return (
                        <tr key={s.id} className="border-b border-surface-container-high/40 transition-colors hover:bg-slate-50/50">
                          <td className="px-space-md py-3 font-semibold text-slate-900">
                            <span className="flex items-center gap-2">
                              <span className="h-2 w-2 shrink-0 rounded-full bg-teal-600" />
                              <span className="truncate">{s.jobTitle || s.topic || `Phiên ${s.mode}`}</span>
                            </span>
                          </td>
                          <td className="px-space-md py-3 text-slate-600">
                            {at ? `${fmtShort.format(at)}, ${fmtTime.format(at)}` : '—'}
                          </td>
                          <td className="px-space-md py-3">
                            {s.overallScore != null ? (
                              <>
                                <span className="text-ds-label-lg font-bold text-primary tabular-nums">{Math.round(s.overallScore)}</span>
                                <span className="text-slate-400">/100</span>
                              </>
                            ) : (
                              <span className="text-slate-400">Chưa chấm</span>
                            )}
                          </td>
                          <td className="px-space-md py-3">
                            {s.status !== 'COMPLETED' ? (
                              <Pill tone="warning">Đang làm bài</Pill>
                            ) : s.overallScore != null ? (
                              <Pill tone={s.overallScore >= 80 ? 'success' : s.overallScore >= 50 ? 'warning' : 'danger'}>
                                {scoreBand(Math.round(s.overallScore))}
                              </Pill>
                            ) : (
                              <Pill>Đã hoàn thành</Pill>
                            )}
                          </td>
                          <td className="px-space-md py-3 text-right">
                            <Link to={to} className="inline-flex min-h-11 items-center rounded-lg px-3 text-ds-label-md font-semibold text-primary no-underline transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50">
                              {s.status === 'COMPLETED' ? 'Xem chi tiết' : 'Tiếp tục'}
                            </Link>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                </div>
              </>
            )}
          </section>
        </div>

        {/* ============ CỘT PHẢI (4 cột) ============ */}
        <div className="flex flex-col gap-space-lg lg:col-span-4">
          {/* Gói dịch vụ & thanh toán — mua trực tiếp qua payOS */}
          <section className="overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm">
            <div className="relative overflow-hidden bg-gradient-to-br from-indigo-600 via-indigo-600 to-violet-600 px-5 py-4 text-white">
              <div className="absolute -right-8 -top-8 h-24 w-24 rounded-full bg-white/10 blur-xl" />
              <div className="relative flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-sm font-semibold">
                  <span className="material-symbols-outlined text-[20px]">workspace_premium</span>
                  Gói dịch vụ &amp; thanh toán
                </span>
                <Link to="/payments" className="text-xs font-semibold text-indigo-100 no-underline hover:text-white">
                  Chi tiết →
                </Link>
              </div>
              <p className="relative m-0 mt-3 text-[11px] font-medium uppercase tracking-wide text-indigo-200">Thanh toán trực tiếp qua payOS</p>
              <p className="relative m-0 text-lg font-bold tracking-tight">Không cần nạp ví</p>
            </div>
            <div className="flex flex-col gap-3 p-4">
              <Link
                to="/packages"
                className="flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2 text-sm no-underline transition-colors hover:bg-indigo-50"
              >
                <span className="flex items-center gap-1.5 text-slate-600">
                  <span className="material-symbols-outlined text-[18px] text-indigo-500">upgrade</span>
                  Nâng cấp gói tài khoản
                </span>
                <span className="flex items-center gap-1 text-xs font-semibold text-indigo-600">
                  Xem gói
                  <span className="material-symbols-outlined text-[15px]">chevron_right</span>
                </span>
              </Link>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <Link
                  to="/packages"
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg bg-indigo-600 px-3 text-sm font-semibold text-white no-underline transition-colors hover:bg-indigo-700"
                >
                  <span className="material-symbols-outlined text-[18px]">shopping_cart</span>
                  Mua gói
                </Link>
                <Link
                  to="/payments"
                  className="inline-flex h-10 items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-700 no-underline transition-colors hover:border-indigo-300 hover:text-indigo-600"
                >
                  <span className="material-symbols-outlined text-[18px]">payments</span>
                  Thanh toán
                </Link>
              </div>
              <Link to="/my-orders" className="flex items-center justify-between text-xs font-medium text-slate-500 no-underline hover:text-indigo-600">
                <span className="flex items-center gap-1.5">
                  <span className="material-symbols-outlined text-[16px]">receipt_long</span>
                  Đơn hàng &amp; giao dịch
                </span>
                <span className="material-symbols-outlined text-[16px]">chevron_right</span>
              </Link>
            </div>
          </section>

          {/* Năng lực cốt lõi AI — trung bình rubric từ các phiên đã chấm */}
          <section className={`${CARD} flex flex-col gap-space-md p-space-lg`}>
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-space-xs">
                <span className={`${ICON} text-[20px] text-primary`}>psychology</span>
                <h2 className="m-0 text-ds-headline-sm font-bold tracking-tight text-slate-900">Năng lực cốt lõi AI</h2>
              </div>
              <span className="text-ds-label-sm text-slate-500">Trung bình các phiên đã chấm</span>
            </div>
            {competencies.loading || competencies.error ? resourceState(competencies) : null}
            {[
              { label: 'Kiến thức chuyên môn', score: competencies.data?.chuyenMon ?? null },
              { label: 'Kinh nghiệm dự án', score: competencies.data?.duAn ?? null },
              { label: 'Tư duy giải quyết vấn đề', score: competencies.data?.tuDuy ?? null },
              { label: 'Kỹ năng truyền đạt', score: competencies.data?.truyenDat ?? null },
            ].map((row) => (
              <div key={row.label} className="flex flex-col gap-1">
                <div className="flex items-center justify-between gap-2 text-ds-label-sm">
                  <span className="min-w-0 truncate text-slate-900">{row.label}</span>
                  <span className="shrink-0 font-bold text-primary tabular-nums">
                    {competencies.loading || competencies.error ? '—' : row.score == null ? 'Chưa có dữ liệu' : `${row.score}%`}
                  </span>
                </div>
                {row.score != null && !competencies.loading && !competencies.error && (
                  <div
                    className="h-1.5 w-full overflow-hidden rounded-full bg-slate-100"
                    role="meter"
                    aria-label={row.label}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={row.score}
                  >
                    <div className="h-full rounded-full bg-primary" style={{ width: `${row.score}%` }} />
                  </div>
                )}
              </div>
            ))}
            {!competencies.loading && !competencies.error && !Object.values(competencies.data ?? {}).some((score) => score != null) && (
              <p className="m-0 text-ds-body-sm text-slate-400">
                Hoàn thành một phiên phỏng vấn AI để xem đánh giá năng lực của bạn.
              </p>
            )}
          </section>

          {/* Việc làm mới trên bảng tin — số thật */}
          {(jobsResource.loading || jobsResource.error || jobs.length > 0) && (
            <section className={`${CARD} flex flex-col gap-space-md p-space-lg`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-space-xs">
                  <span className={`${ICON} text-[20px] text-teal-600`}>work</span>
                  <h2 className="m-0 text-ds-headline-sm font-bold tracking-tight text-slate-900">Việc làm mới</h2>
                </div>
                <Link to="/jobs" className="text-ds-label-sm text-primary hover:underline">
                  Bảng tin
                </Link>
              </div>
              {resourceState(jobsResource)}
              {jobs.slice(0, 3).map((job) => (
                <div key={job.id} className={`${SOFT} flex flex-col gap-1 p-space-md`}>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="m-0 text-ds-label-lg font-semibold text-slate-900">{job.title}</h3>
                  </div>
                  <p className="m-0 text-ds-body-sm text-slate-600">
                    {job.companyName}
                    {job.location ? ` • ${job.location}` : ''}
                  </p>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <span className="text-ds-label-md font-semibold text-teal-600">{job.salaryRange ?? 'Chưa công khai'}</span>
                    <Link
                      to={`/jobs/${job.id}`}
                      className="inline-flex h-8 items-center rounded-lg bg-indigo-600 px-3 text-ds-label-sm font-semibold text-on-primary no-underline transition-colors hover:bg-primary"
                    >
                      Ứng tuyển
                    </Link>
                  </div>
                </div>
              ))}
            </section>
          )}

          {/* Mẹo vàng từ AI Copilot — khối demo */}
          <section className="flex min-h-[248px] flex-col rounded-xl bg-primary p-space-lg text-on-primary shadow-sm">
            <div className="flex items-center gap-space-xs">
              <span className={`${ICON} text-[18px] text-secondary-container`}>bolt</span>
              <span className="text-ds-label-sm font-bold uppercase tracking-wider text-secondary-container">Mẹo từ AI Copilot</span>
            </div>
            <h3 className="mt-2 text-ds-headline-md font-bold tracking-tight">Tăng 40% tỷ lệ đỗ phỏng vấn</h3>
            <p className="mt-2 text-ds-body-sm text-on-primary/90">
              Khối demo — hệ thống chưa đo tỷ lệ đỗ. Con số lấy nguyên văn từ thiết kế.
            </p>
            <Link
              to="/mock-interviews"
                className="mt-auto inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-lg bg-white px-4 pt-3 text-ds-label-md font-bold text-primary shadow-sm no-underline transition-transform hover:bg-surface-container-low active:scale-95"
            >
              Tạo bài phỏng vấn thử 15 phút
            </Link>
          </section>
        </div>
      </div>
    </div>
  );
};

/**
 * Dashboard nhà tuyển dụng và nội bộ: dữ liệu đơn hàng thật, lối tắt được lọc theo role,
 * trình bày theo bộ nhận diện editorial dùng chung với các portal.
 */
const ROLE_LINKS: Record<string, { to: string; label: string; description: string; icon: string }[]> = {
  employer: [
    { to: '/my-jobs', label: 'Tin đã đăng', description: 'Quản lý các tin đang tuyển', icon: 'work' },
    { to: '/jobs/new', label: 'Đăng tin mới', description: 'Tạo tin tuyển dụng mới', icon: 'add' },
    // TẠM TẮT (24/11/2026): đặt lịch phỏng vấn
    // { to: '/my-slots', label: 'Lịch trống', description: 'Khung giờ phỏng vấn bạn mở cho ứng viên', icon: 'event' },
    { to: '/payments', label: 'Thanh toán', description: 'Mua gói và theo dõi giao dịch', icon: 'payments' },
    { to: '/packages', label: 'Gói dịch vụ', description: 'Mua lượt đăng tin và lượt phỏng vấn', icon: 'deployed_code' },
    { to: '/my-orders', label: 'Đơn hàng', description: 'Lịch sử thanh toán các gói dịch vụ', icon: 'receipt_long' },
  ],
  admin: [
    { to: '/admin/dashboard', label: 'Trang quản trị', description: 'Mở khu vực quản trị', icon: 'dashboard' },
  ],
  staff: [
    { to: '/admin/job-approvals', label: 'Trang quản trị', description: 'Mở khu vực quản trị', icon: 'dashboard' },
  ],
};

const WorkspaceDashboard: React.FC = () => {
  const { user } = useAuth();
  const role = user?.role ?? '';
  const [orders, setOrders] = useState<Order[]>([]);

  useEffect(() => {
    OrderService.getMyOrders()
      .then((res) => setOrders(res.data.data ?? []))
      .catch(() => { /* danh sách đơn để trống khi chưa có dữ liệu */ });
  }, []);

  const links = [
    ...(role === 'ROLE_ADMIN'
      ? [...ROLE_LINKS.admin, ...ROLE_LINKS.employer]
      : role === 'ROLE_STAFF'
        ? [...ROLE_LINKS.staff, ...ROLE_LINKS.employer]
        : ROLE_LINKS.employer),
  ].filter((item) => role !== 'ROLE_INTERVIEWER' || !item.to.startsWith('/admin'));

  const pendingOrders = orders.filter((order) => order.status === 'PENDING');
  const paidTotal = orders
    .filter((order) => order.status === 'PAID')
    .reduce((sum, order) => sum + order.amount, 0);

  const roleMeta = role === 'ROLE_ADMIN'
    ? {
      eyebrow: 'Control room / admin',
      description: 'Theo dõi hoạt động nền tảng, xử lý vận hành và truy cập nhanh các công cụ quản trị.',
      primary: { to: '/admin/dashboard', label: 'Mở bảng quản trị', icon: 'dashboard' },
      secondary: { to: '/admin/job-approvals', label: 'Hàng chờ kiểm duyệt', icon: 'fact_check' },
    }
    : role === 'ROLE_STAFF'
      ? {
        eyebrow: 'Operations / staff',
        description: 'Kiểm duyệt tin tuyển dụng và hỗ trợ các hoạt động hằng ngày của nền tảng.',
        primary: { to: '/admin/job-approvals', label: 'Mở hàng chờ duyệt', icon: 'fact_check' },
        secondary: { to: '/admin/feedback', label: 'Xem phản hồi', icon: 'forum' },
      }
      : {
        eyebrow: 'Talent / hiring workspace',
        description: 'Quản lý tin tuyển dụng, thanh toán và các công cụ cần thiết cho đội ngũ tuyển dụng.',
        primary: { to: '/jobs/new', label: 'Đăng tin mới', icon: 'add' },
        secondary: { to: '/packages', label: 'Mua gói dịch vụ', icon: 'shopping_cart' },
      };

  return (
    <div className="role-dashboard flex flex-col gap-6">
      <section className="relative overflow-hidden rounded-[2rem] border border-[#30243a] bg-[#30243a] px-6 py-8 text-[#fffdf7] shadow-[6px_6px_0_#d5ef6c] sm:px-10 sm:py-10">
        <div aria-hidden="true" className="absolute inset-y-0 right-0 hidden w-[34%] border-l border-white/10 bg-[linear-gradient(135deg,transparent,rgba(213,239,108,0.1))] lg:block" />
        <div className="relative flex flex-col gap-7 lg:flex-row lg:items-end lg:justify-between">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 font-mono text-[10px] font-bold uppercase tracking-[0.18em] text-[#d5ef6c]">
              <span aria-hidden="true" className="h-2 w-2 rounded-full bg-[#d5ef6c]" />
              {roleMeta.eyebrow}
            </span>
            <h1 className="mt-4 text-3xl font-semibold tracking-[-0.045em] sm:text-4xl">
              Chào mừng {user?.fullName ?? 'bạn'} trở lại.
            </h1>
            <p className="mt-3 max-w-xl text-sm leading-6 text-[#e8dfe8] sm:text-base">
              {roleMeta.description}
            </p>
          </div>
          <div className="relative flex flex-wrap items-center gap-3">
            <Link
              to={roleMeta.primary.to}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#d5ef6c] px-4 text-sm font-bold text-[#28212e] no-underline shadow-[3px_3px_0_#ee795f] transition-transform hover:-translate-y-0.5"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">{roleMeta.primary.icon}</span>
              {roleMeta.primary.label}
            </Link>
            <Link
              to={roleMeta.secondary.to}
              className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/25 bg-white/5 px-4 text-sm font-semibold text-[#fffdf7] no-underline transition-colors hover:bg-white/10"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">{roleMeta.secondary.icon}</span>
              {roleMeta.secondary.label}
            </Link>
          </div>
        </div>
      </section>

      {/* Tóm tắt thanh toán */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        {[
          {
            label: 'Tổng đã thanh toán',
            value: formatVnd(paidTotal),
            icon: 'payments',
            tone: 'bg-[#e9dff0] text-[#604273]',
          },
          {
            label: 'Đơn chờ thanh toán',
            value: `${pendingOrders.length} đơn`,
            icon: 'receipt_long',
            tone: 'bg-[#f6d0c5] text-[#7b392d]',
          },
        ].map((item) => (
          <div key={item.label} className="flex items-start gap-3 rounded-2xl border border-[#d9d0c3] bg-[#fffdf7] p-5 shadow-[3px_3px_0_#e2d9cc]">
            <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${item.tone}`}>
              <span className="material-symbols-outlined text-[22px]" aria-hidden="true">{item.icon}</span>
            </span>
            <div className="min-w-0">
              <p className="m-0 text-xs font-semibold uppercase tracking-[0.12em] text-[#6f6675]">{item.label}</p>
              <p className="m-0 mt-1 truncate text-lg font-bold tracking-tight text-[#28212e]">{item.value}</p>
            </div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        {/* Hành động thanh toán */}
        <section className="overflow-hidden rounded-2xl border border-[#d9d0c3] bg-[#fffdf7] shadow-[3px_3px_0_#e2d9cc] lg:col-span-4">
          <div className="border-b border-[#d9d0c3] bg-[#e9dff0] px-5 py-4 text-[#28212e]">
            <div className="flex items-center gap-2 text-sm font-bold">
              <span className="material-symbols-outlined text-[20px] text-[#604273]" aria-hidden="true">shopping_cart</span>
              Gói dịch vụ &amp; thanh toán
            </div>
            <p className="m-0 mt-3 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#6f6675]">Thanh toán trực tiếp qua payOS</p>
            <p className="m-0 text-sm font-semibold text-[#604273]">Không cần nạp ví</p>
          </div>
          <div className="flex flex-col gap-2 p-4">
            <Link
              to="/packages"
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl bg-[#604273] px-4 text-sm font-semibold text-[#fffdf7] no-underline transition-colors hover:bg-[#492f59]"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">inventory_2</span>
              Mua gói dịch vụ
            </Link>
            <Link
              to="/payments"
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#d9d0c3] bg-[#fffdf7] px-4 text-sm font-semibold text-[#514957] no-underline transition-colors hover:border-[#604273]/40 hover:text-[#604273]"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">payments</span>
              Trung tâm thanh toán
            </Link>
            <Link
              to="/my-orders"
              className="inline-flex min-h-10 items-center justify-center gap-2 rounded-xl border border-[#d9d0c3] bg-[#fffdf7] px-4 text-sm font-semibold text-[#514957] no-underline transition-colors hover:border-[#604273]/40 hover:text-[#604273]"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">receipt_long</span>
              Đơn hàng của tôi
            </Link>
          </div>
        </section>

        <section className="rounded-2xl border border-[#d9d0c3] bg-[#fffdf7] p-5 shadow-[3px_3px_0_#e2d9cc] lg:col-span-8">
          <div className="flex items-center justify-between gap-2">
            <div>
              <p className="m-0 font-mono text-[10px] font-bold uppercase tracking-[0.14em] text-[#ee795f]">Lối tắt theo vai trò</p>
              <h2 className="m-0 mt-1 text-lg font-bold tracking-tight text-[#28212e]">Công cụ dành cho bạn</h2>
              <p className="m-0 mt-0.5 text-sm text-[#6f6675]">Các lối tắt được chọn theo vai trò hiện tại.</p>
            </div>
          </div>
          <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2">
            {links.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                className="group flex items-start gap-3 rounded-xl border border-[#d9d0c3] bg-[#f8f4ec] p-4 no-underline transition-all hover:-translate-y-0.5 hover:border-[#604273]/35 hover:bg-[#fffdf7] hover:shadow-[3px_3px_0_#d5ef6c]"
              >
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#e9dff0] text-[#604273]">
                  <span className="material-symbols-outlined text-[20px]" aria-hidden="true">{item.icon}</span>
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-[#28212e] group-hover:text-[#604273]">{item.label}</span>
                  <span className="mt-0.5 block text-xs leading-relaxed text-[#6f6675]">{item.description}</span>
                </span>
                <span className="material-symbols-outlined ml-auto text-[18px] text-[#a39aa6] transition-transform group-hover:translate-x-0.5 group-hover:text-[#604273]" aria-hidden="true">arrow_forward</span>
              </Link>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

const DashboardPage: React.FC = () => {
  const { user } = useAuth();
  return user?.role === 'ROLE_USER' ? <CandidateDashboard /> : <WorkspaceDashboard />;
};

export default DashboardPage;
