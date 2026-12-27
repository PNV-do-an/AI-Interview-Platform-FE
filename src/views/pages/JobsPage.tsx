import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useJobController } from '../../controllers/useJobController';
import {
  EmptyState,
  ErrorBanner,
  LoadingState,
  buttonClass,
  inputClass,
} from '../components/ui';

const JobsPage: React.FC = () => {
  const { jobs, loading, error, fetchJobs } = useJobController();
  // Từ khoá tìm nằm trên URL (`?q=`) vì ô search của shell ứng viên dẫn tới /jobs?q=...
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const [search, setSearch] = useState(q);
  const [page, setPage] = useState(0);

  useEffect(() => { fetchJobs(page, q); }, [page, q]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setSearch(q); }, [q]);

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    const next = search.trim();
    const p = new URLSearchParams(params);
    if (next) p.set('q', next); else p.delete('q');
    setPage(0);
    setParams(p, { replace: true });
  };

  return (
    <div className="mx-auto w-full max-w-[1200px] pb-10">
      <section className="mb-6 overflow-hidden rounded-xl border border-[#e2e8f0] bg-card">
        <div className="border-b border-[#e2e8f0] bg-surface-low px-5 py-7 sm:px-8 sm:py-9">
          <div className="mb-3 inline-flex items-center gap-2 text-label-sm font-semibold uppercase tracking-[0.08em] text-primary">
            <span className="material-symbols-outlined text-[18px]">work_outline</span>
            Cơ hội nghề nghiệp
          </div>
          <h1 className="m-0 max-w-2xl text-headline-lg text-ink">Tìm công việc phù hợp với bạn</h1>
          <p className="mb-0 mt-2 max-w-2xl text-body-md text-ink-variant">
            Khám phá các vị trí đang tuyển và chọn cơ hội để tìm hiểu chi tiết.
          </p>
        </div>
        <form className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:p-5" onSubmit={onSearch} role="search">
          <label htmlFor="jobs-search" className="sr-only">Tìm việc làm</label>
          <div className="relative min-w-0 flex-1">
            <span className="material-symbols-outlined pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[20px] text-ink-variant">
              search
            </span>
            <input
              id="jobs-search"
              className={`${inputClass} h-11 pl-10`}
              placeholder="Chức danh, công ty hoặc địa điểm..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <button type="submit" className={buttonClass('primary', 'h-11 px-6 sm:shrink-0')}>
            Tìm việc
            <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
          </button>
        </form>
      </section>

      <ErrorBanner message={error} />
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="m-0 text-headline-md text-ink">{q ? 'Kết quả tìm kiếm' : 'Việc làm đang tuyển'}</h2>
          {q && <p className="mb-0 mt-1 text-body-sm text-ink-variant">Từ khóa: “{q}”</p>}
        </div>
        {!loading && jobs && (
          <span className="text-label-md text-ink-variant">
            {jobs.totalElements.toLocaleString('vi-VN')} vị trí
          </span>
        )}
      </div>

      {loading && <LoadingState label="Đang tải việc làm…" />}

      {!loading && jobs && jobs.content.length === 0 && (
        <EmptyState
          icon="work_off"
          title={q ? 'Không tìm thấy công việc phù hợp' : 'Chưa có tin tuyển dụng nào'}
          description={q ? 'Thử một từ khóa khác hoặc xóa tìm kiếm để xem tất cả việc làm.' : 'Hãy quay lại sau để khám phá cơ hội mới.'}
          action={q ? (
            <button
              type="button"
              className={buttonClass('secondary')}
              onClick={() => {
                const p = new URLSearchParams(params);
                p.delete('q');
                setPage(0);
                setParams(p, { replace: true });
              }}
            >
              Xem tất cả việc làm
            </button>
          ) : undefined}
        />
      )}

      {!loading && jobs && jobs.content.length > 0 && (
        <div className="grid gap-4 md:grid-cols-2">
          {jobs.content.map((job) => (
            <Link
              key={job.id}
              to={`/jobs/${job.id}`}
              className="group flex min-w-0 flex-col justify-between gap-5 rounded-xl border border-[#e2e8f0] bg-card p-5 no-underline shadow-[0_1px_3px_rgba(15,23,42,0.04)] transition-colors hover:border-primary/40 hover:bg-surface-low/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary sm:p-6"
            >
              <div className="min-w-0">
                <div className="mb-5 flex items-start gap-3">
                  <span aria-hidden="true" className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-surface-mid text-headline-sm font-semibold text-primary">
                    {job.companyName.trim().charAt(0).toUpperCase() || '•'}
                  </span>
                  <span className="min-w-0 pt-0.5">
                    <span className="block truncate text-label-md font-semibold text-ink">{job.companyName}</span>
                    {job.location && (
                      <span className="mt-1 flex min-w-0 items-center gap-1 text-body-sm text-ink-variant">
                        <span className="material-symbols-outlined shrink-0 text-[16px]">location_on</span>
                        <span className="truncate">{job.location}</span>
                      </span>
                    )}
                  </span>
                </div>
                <h3 className="m-0 text-headline-sm text-ink group-hover:text-primary">{job.title}</h3>
                {job.position && job.position !== job.title && (
                  <p className="mb-0 mt-1 text-body-sm text-ink-variant">{job.position}</p>
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#e2e8f0] pt-4">
                <span className="flex min-w-0 items-center gap-1.5 text-label-md font-medium text-ink-variant">
                  <span className="material-symbols-outlined shrink-0 text-[18px] text-primary">payments</span>
                  <span className="truncate">{job.salaryRange || 'Lương thỏa thuận'}</span>
                </span>
                <span className="inline-flex shrink-0 items-center gap-1 text-label-md font-semibold text-primary">
                  Xem chi tiết
                  <span className="material-symbols-outlined text-[18px]">arrow_forward</span>
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}

      {!loading && jobs && jobs.totalPages > 1 && (
        <nav aria-label="Phân trang việc làm" className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button type="button" className={buttonClass('secondary', 'gap-1')} disabled={page === 0} onClick={() => setPage(page - 1)}>
            <span className="material-symbols-outlined text-[18px]">chevron_left</span>
            Trước
          </button>
          <span className="px-2 text-label-md font-medium text-ink-variant">Trang {jobs.number + 1} / {jobs.totalPages}</span>
          <button type="button" className={buttonClass('secondary', 'gap-1')} disabled={page >= jobs.totalPages - 1} onClick={() => setPage(page + 1)}>
            Sau
            <span className="material-symbols-outlined text-[18px]">chevron_right</span>
          </button>
        </nav>
      )}
    </div>
  );
};

export default JobsPage;
