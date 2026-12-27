import httpService from './http.service';
import { ApiResponse } from '../models/Api.model';
import { PagedResponse } from '../models/User.model';
import {
  Application,
  ApplicationDetail,
  ApplicationFunnel,
  CandidateProfile,
  JobDetail,
  JobRequest,
  JobStatus,
  JobSummary,
  MarketSnapshot,
  MatchSuggestion,
  PositionRecommendation,
  Slot,
  SlotRequest,
} from '../models/Program.model';

const JOBS = '/api/v1/jobs';
const SLOTS = '/api/v1/slots';
const APPLICATIONS = '/api/v1/applications';
const PROFILE = '/api/v1/candidate-profile';

const ProgramService = {
  // --- Jobs (public) ---
  searchJobs: (params: { page?: number; size?: number; search?: string }) =>
    httpService.get<ApiResponse<PagedResponse<JobSummary>>>(JOBS, { params }),

  getJobDetail: (id: number) =>
    httpService.get<ApiResponse<JobDetail>>(`${JOBS}/${id}`),

  // --- Jobs (employer) ---
  getMyJobs: (params: { page?: number; size?: number }) =>
    httpService.get<ApiResponse<PagedResponse<JobSummary>>>(`${JOBS}/my-jobs`, { params }),

  createJob: (body: JobRequest) =>
    httpService.post<ApiResponse<JobDetail>>(JOBS, body),

  updateJob: (id: number, body: JobRequest) =>
    httpService.put<ApiResponse<JobDetail>>(`${JOBS}/${id}`, body),

  submitJobForReview: (id: number) =>
    httpService.patch<ApiResponse<JobDetail>>(`${JOBS}/${id}/submit`),

  /** Owner rút tin đang chờ duyệt về bản nháp. */
  withdrawJob: (id: number) =>
    httpService.patch<ApiResponse<JobDetail>>(`${JOBS}/${id}/withdraw`),

  changeJobStatus: (id: number, status: JobStatus) =>
    httpService.patch<ApiResponse<JobDetail>>(`${JOBS}/${id}/status`, null, { params: { status } }),

  deleteJob: (id: number) =>
    httpService.delete<ApiResponse<void>>(`${JOBS}/${id}`),

  getMatchingCandidates: (jobId: number) =>
    httpService.get<ApiResponse<MatchSuggestion[]>>(`${JOBS}/${jobId}/suggestions`),

  // --- Slots ---
  getMySlots: () =>
    httpService.get<ApiResponse<Slot[]>>(`${SLOTS}/my`),

  getAvailableSlots: (employerId: number) =>
    httpService.get<ApiResponse<Slot[]>>(`${SLOTS}/available`, { params: { employerId } }),

  createSlot: (body: SlotRequest) =>
    httpService.post<ApiResponse<Slot>>(SLOTS, body),

  updateSlot: (id: number, body: SlotRequest) =>
    httpService.put<ApiResponse<Slot>>(`${SLOTS}/${id}`, body),

  cancelSlot: (id: number) =>
    httpService.delete<ApiResponse<void>>(`${SLOTS}/${id}`),

  // --- Applications ---
  applyJob: (jobId: number, coverLetter?: string) =>
    httpService.post<ApiResponse<Application>>(`${APPLICATIONS}/jobs/${jobId}`, { coverLetter }),

  applyJobWithCv: (jobId: number, file: File, coverLetter?: string) => {
    const form = new FormData();
    form.append('file', file);
    if (coverLetter) form.append('coverLetter', coverLetter);
    return httpService.post<ApiResponse<Application>>(`${APPLICATIONS}/jobs/${jobId}/with-cv`, form);
  },

  downloadApplicationCv: (applicationId: number) =>
    httpService.get<Blob>(`${APPLICATIONS}/${applicationId}/cv`, { responseType: 'blob' }),

  getMyApplications: (params: { page?: number; size?: number }) =>
    httpService.get<ApiResponse<PagedResponse<Application>>>(`${APPLICATIONS}/my`, { params }),

  cancelApplication: (id: number) =>
    httpService.patch<ApiResponse<void>>(`${APPLICATIONS}/${id}/cancel`, {}),

  bookSlot: (slotId: number, applicationId: number) =>
    httpService.post<ApiResponse<Application>>(`${APPLICATIONS}/book-slot`, { slotId, applicationId }),

  /** Huỷ riêng buổi đã đặt; đơn quay về vòng chờ xếp lịch. */
  unscheduleApplication: (id: number) =>
    httpService.patch<ApiResponse<Application>>(`${APPLICATIONS}/${id}/unschedule`, {}),

  /** Dời buổi phỏng vấn sang khung giờ trống khác. */
  rescheduleApplication: (id: number, slotId: number) =>
    httpService.patch<ApiResponse<Application>>(`${APPLICATIONS}/${id}/reschedule`, { slotId }),

  getJobApplications: (jobId: number, params: { page?: number; size?: number }) =>
    httpService.get<ApiResponse<PagedResponse<Application>>>(`${APPLICATIONS}/jobs/${jobId}`, { params }),

  /** ADMIN/STAFF: toàn bộ đơn ứng tuyển. */
  getAdminApplications: (params: { page?: number; size?: number }) =>
    httpService.get<ApiResponse<PagedResponse<Application>>>(`${APPLICATIONS}/admin`, { params }),

  /** Chi tiết đơn + timeline; ghi chú nội bộ chỉ hiện với phía tuyển dụng. */
  getApplicationDetail: (id: number) =>
    httpService.get<ApiResponse<ApplicationDetail>>(`${APPLICATIONS}/${id}`),

  /** Phễu ứng tuyển theo vòng cho một tin tuyển dụng. */
  getJobFunnel: (jobId: number) =>
    httpService.get<ApiResponse<ApplicationFunnel>>(`${APPLICATIONS}/jobs/${jobId}/funnel`),

  evaluateApplication: (id: number, body: { status: string; score?: number; feedback?: string }) =>
    httpService.patch<ApiResponse<Application>>(`${APPLICATIONS}/${id}/evaluate`, body),

  // --- Candidate profile ---
  getMyProfile: () =>
    httpService.get<ApiResponse<CandidateProfile>>(PROFILE),

  updateMyProfile: (body: Partial<CandidateProfile>) =>
    httpService.put<ApiResponse<CandidateProfile>>(PROFILE, body),

  getPositionRecommendations: (limit?: number) =>
    httpService.get<ApiResponse<PositionRecommendation[]>>('/api/v1/positions/recommendations', {
      params: limit == null ? undefined : { limit },
    }),

  getPositionMatch: (positionId: number) =>
    httpService.get<ApiResponse<PositionRecommendation>>(`/api/v1/positions/${positionId}/match`),

  getPositionMarket: (limit?: number) =>
    httpService.get<ApiResponse<MarketSnapshot>>('/api/v1/positions/market', {
      params: limit == null ? undefined : { limit },
    }),
};

export const saveApplicationCv = async (applicationId: number, fileName: string) => {
  const response = await ProgramService.downloadApplicationCv(applicationId);
  const url = URL.createObjectURL(response.data);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
};

export default ProgramService;
