import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useJobController } from '../../controllers/useJobController';
import { JOB_STATUS_LABELS, WORKPLACE_MODEL_LABELS, JobDetail } from '../../models/Program.model';
import { salaryLabel, splitCsv } from '../components/adminKit';
import {
  Card,
  ErrorBanner,
  LoadingState,
  StatusBadge,
  buttonClass,
  inputClass,
  labelClass,
  richTextContentClass,
} from '../components/ui';

/**
 * Chi tiết tin tuyển dụng công khai (GET /api/v1/jobs/{id}).
 * Ứng viên (ROLE_USER) gửi đơn trực tiếp tại đây (POST /api/v1/applications/jobs/{jobId});
 * nhà tuyển dụng/admin chỉ xem, không thấy nút ứng tuyển.
 */
const JobDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const jobId = Number(id);
  const { user } = useAuth();
  const { jobDetail, loading, error, successMsg, fetchJobDetail, applyJob } = useJobController();
  const [coverLetter, setCoverLetter] = useState('');
  const [cvFile, setCvFile] = useState<File | null>(null);
  const [cvError, setCvError] = useState('');
  const [applying, setApplying] = useState(false);
  const [applied, setApplied] = useState(false);

  useEffect(() => {
    if (Number.isFinite(jobId)) void fetchJobDetail(jobId);
  }, [jobId, fetchJobDetail]);

  const isCandidate = user?.role === 'ROLE_USER';
  const canApply = isCandidate && jobDetail?.status === 'OPEN' && !applied;

  const onApply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!Number.isFinite(jobId)) return;
    setApplying(true);
    const ok = await applyJob(jobId, coverLetter.trim() || undefined, cvFile || undefined);
    setApplying(false);
    if (ok) {
      setApplied(true);
      setCoverLetter('');
      setCvFile(null);
    }
  };

  if (loading) return <LoadingState label="Đang tải tin tuyển dụng…" />;

  if (!Number.isFinite(jobId)) {
    return <ErrorBanner message="Mã tin tuyển dụng không hợp lệ." />;
  }

  if (!jobDetail) {
    return (
      <>
        <ErrorBanner message={error || 'Không tìm thấy tin tuyển dụng.'} />
        <Link to="/jobs" className={buttonClass('secondary', 'mt-4 inline-flex')}>
          ← Về danh sách việc làm
        </Link>
      </>
    );
  }

  const job: JobDetail = jobDetail;
  const skills = splitCsv(job.requiredSkills);

  return (
    <div className="flex flex-col gap-6">
      <div>
        <Link to="/jobs" className="inline-flex items-center gap-1.5 text-body-sm font-semibold text-primary no-underline hover:underline">
          <span className="material-symbols-outlined text-[18px]">arrow_back</span>
          Danh sách việc làm
        </Link>
      </div>

      <ErrorBanner message={error} />
      {successMsg && (
        <div className="flex items-start gap-2 rounded-lg bg-success-bg px-3 py-2.5 text-body-sm text-success-text" role="status">
          <span className="material-symbols-outlined shrink-0 text-[18px]">check_circle</span>
          <span>{successMsg}</span>
        </div>
      )}

      <Card className="p-6">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <div className="mb-2 flex flex-wrap items-center gap-2">
              <StatusBadge status={job.status} label={JOB_STATUS_LABELS[job.status]} />
              {job.workplaceModel && (
                <span className="rounded-full bg-surface-low px-2.5 py-0.5 text-label-sm text-ink-variant">
                  {WORKPLACE_MODEL_LABELS[job.workplaceModel]}
                </span>
              )}
            </div>
            <h1 className="m-0 text-headline-lg text-ink">{job.title}</h1>
            <p className="m-0 mt-1 text-body-md text-ink-variant">{job.companyName}</p>
          </div>
          <div className="shrink-0 rounded-lg bg-surface-low px-4 py-3">
            <p className="m-0 text-label-sm uppercase tracking-wide text-ink-variant">Mức lương</p>
            <p className="m-0 mt-0.5 text-headline-sm font-semibold text-ink">
              {salaryLabel({
                salaryRange: job.salaryRange,
                salaryMin: job.salaryMin,
                salaryMax: job.salaryMax,
                salaryCurrency: job.salaryCurrency,
              })}
            </p>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 border-t border-[#e2e8f0] pt-5 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="m-0 text-label-sm text-ink-variant">Vị trí</p>
            <p className="m-0 text-body-md font-medium text-ink">{job.position || '—'}</p>
          </div>
          <div>
            <p className="m-0 text-label-sm text-ink-variant">Địa điểm</p>
            <p className="m-0 text-body-md font-medium text-ink">{job.location || '—'}</p>
          </div>
          <div>
            <p className="m-0 text-label-sm text-ink-variant">Kinh nghiệm</p>
            <p className="m-0 text-body-md font-medium text-ink">{job.experienceLevel || '—'}</p>
          </div>
          <div>
            <p className="m-0 text-label-sm text-ink-variant">Hình thức</p>
            <p className="m-0 text-body-md font-medium text-ink">{job.employmentType || '—'}</p>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="flex flex-col gap-6 lg:col-span-2">
          {job.description && (
            <Card>
              <h2 className="m-0 mb-2 text-headline-sm text-ink">Mô tả công việc</h2>
              <div className={`text-body-md text-ink ${richTextContentClass}`} dangerouslySetInnerHTML={{ __html: job.description }} />
            </Card>
          )}
          {job.requirements && (
            <Card>
              <h2 className="m-0 mb-2 text-headline-sm text-ink">Yêu cầu ứng viên</h2>
              <div className={`text-body-md text-ink ${richTextContentClass}`} dangerouslySetInnerHTML={{ __html: job.requirements }} />
            </Card>
          )}
          {job.benefits?.trim() && (
            <Card>
              <h2 className="m-0 mb-2 text-headline-sm text-ink">Phúc lợi</h2>
              <p className="m-0 whitespace-pre-line text-body-md text-ink">{job.benefits}</p>
            </Card>
          )}
          {skills.length > 0 && (
            <Card>
              <h2 className="m-0 mb-2 text-headline-sm text-ink">Kỹ năng yêu cầu</h2>
              <div className="flex flex-wrap gap-2">
                {skills.map((skill) => (
                  <span key={skill} className="rounded-full bg-surface-low px-3 py-1 text-body-sm text-ink">
                    {skill}
                  </span>
                ))}
              </div>
            </Card>
          )}
        </div>

        <div className="flex flex-col gap-4">
          <Card>
            <h2 className="m-0 text-headline-sm text-ink">Ứng tuyển</h2>
            {applied ? (
              <div className="mt-3 rounded-lg bg-success-bg px-3 py-2.5 text-body-sm text-success-text">
                Bạn đã gửi đơn ứng tuyển cho tin này.
              </div>
            ) : !isCandidate ? (
              <p className="m-0 mt-2 text-body-sm text-ink-variant">
                Chỉ tài khoản ứng viên mới có thể ứng tuyển. Bạn đang xem với vai trò {user?.role === 'ROLE_INTERVIEWER' ? 'nhà tuyển dụng' : 'quản trị'}.
              </p>
            ) : job.status !== 'OPEN' ? (
              <p className="m-0 mt-2 text-body-sm text-ink-variant">Tin tuyển dụng hiện không mở nhận đơn.</p>
            ) : (
              <form onSubmit={onApply} className="mt-3 flex flex-col gap-3">
                <div>
                  <label className={labelClass} htmlFor="cover-letter">Thư giới thiệu (tuỳ chọn)</label>
                  <textarea
                    id="cover-letter"
                    rows={5}
                    maxLength={2000}
                    value={coverLetter}
                    onChange={(e) => setCoverLetter(e.target.value)}
                    placeholder="Chia sẻ ngắn gọn vì sao bạn phù hợp với vị trí này."
                    className={`${inputClass} h-auto resize-y py-2`}
                  />
                </div>
                <div>
                  <label className={labelClass} htmlFor="application-cv">CV đính kèm (tuỳ chọn)</label>
                  <input
                    id="application-cv"
                    type="file"
                    accept=".pdf,.txt,application/pdf,text/plain"
                    className={`${inputClass} h-auto min-w-0 py-2 file:mr-3 file:rounded-md file:border-0 file:bg-surface-low file:px-3 file:py-1 file:text-label-md file:font-medium file:text-primary`}
                    onChange={(e) => {
                      const file = e.target.files?.[0] ?? null;
                      if (file && (!/\.(pdf|txt)$/i.test(file.name) || file.size === 0 || file.size > 5 * 1024 * 1024)) {
                        setCvError('Chọn tệp PDF hoặc TXT không rỗng, tối đa 5 MB.');
                        setCvFile(null);
                      } else {
                        setCvError('');
                        setCvFile(file);
                      }
                    }}
                  />
                  <p className="mb-0 mt-1 text-label-sm text-ink-variant">
                    PDF hoặc TXT, tối đa 5 MB. CV này chỉ gắn với đơn ứng tuyển này.
                  </p>
                  {cvError && <p className="mb-0 mt-1 text-body-sm text-danger-text" role="alert">{cvError}</p>}
                </div>
                <button type="submit" disabled={!canApply || applying || !!cvError} className={buttonClass('primary', 'w-full')}>
                  <span className="material-symbols-outlined text-[18px]">{applying ? 'progress_activity' : 'send'}</span>
                  {applying ? 'Đang gửi…' : 'Gửi đơn ứng tuyển'}
                </button>
              </form>
            )}
          </Card>

          <Card>
            <h2 className="m-0 text-headline-sm text-ink">Nhà tuyển dụng</h2>
            <p className="m-0 mt-2 text-body-md font-medium text-ink">{job.employerName}</p>
            {job.employerEmail && <p className="m-0 text-body-sm text-ink-variant">{job.employerEmail}</p>}
            <p className="m-0 mt-2 text-body-sm text-ink-variant">Đăng ngày {new Date(job.createdAt).toLocaleDateString('vi-VN')}</p>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default JobDetailPage;
