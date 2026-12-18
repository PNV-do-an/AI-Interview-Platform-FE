import httpService from './http.service';
import { AxiosResponse } from 'axios';
import { ApiResponse } from '../models/Api.model';
import {
  AuditLog, PagedResponse, ProfileUpdateResult, Role, UserActivityRow, UserDetail, UserStats, UserSummary,
} from '../models/User.model';
import { CvTemplate, CvTemplateSavePayload } from '../models/Cv.model';
import {
  AdminPosition, AdminSettings, AiHealth, BulkRoleChangeRequest, BulkUserActionResult, CategoryGroupsResponse, DashboardRange,
  DashboardResponse, JobReviewRequest, JobStatusCode, LockAccountRequest, ModerationAction, ModerationHistoryRow,
  ModerationHistoryStats, ModerationJob, ModerationJobDetail, ModerationQueueStats, PermissionMatrix,
  PositionRequest, SettingsLogo, TopCvBatchImportRequest, TopCvBatchImportResult, TopCvHtmlImportRequest, TopCvImportRequest, TopCvImportResult,
} from '../models/AdminConsole.model';
import {
  AdminQuestionResponse,
  AdminQuestionSetResponse,
  DifficultyLevel,
  QuestionArchetype,
  QuestionDuplicateResponse,
  QuestionReviewStatus,
  QuestionSetScope,
  QuestionType,
  SkillSubtopicResponse,
  SubtopicSuggestionResponse,
  SubtopicCoverageResponse,
} from '../models/Study.model';
import { AiPrice } from '../models/Payment.model';

const BASE = '/api/v1/admin';

/** Cào TopCV chạy tuần tự ở BE nên có thể lâu hơn timeout 15s mặc định của httpService. */
const TOPCV_IMPORT_TIMEOUT = 300_000;

// Share only concurrent reads for the same session/range; never persist admin metrics.
const dashboardInflight = new Map<string, Promise<AxiosResponse<ApiResponse<DashboardResponse>>>>();
const getDashboardOnce = (days: DashboardRange) => {
  const token = sessionStorage.getItem('accessToken') || localStorage.getItem('accessToken') || '';
  const key = `${token}:${days}`;
  const existing = dashboardInflight.get(key);
  if (existing) return existing;
  const request = httpService.get<ApiResponse<DashboardResponse>>(`${BASE}/dashboard`, { params: { days } });
  dashboardInflight.set(key, request);
  void request.finally(() => {
    if (dashboardInflight.get(key) === request) dashboardInflight.delete(key);
  }).catch(() => { /* original request propagates the error to each caller */ });
  return request;
};

const AdminService = {
  getUsers: (params: {
    page?: number;
    size?: number;
    search?: string;
    /** ACTIVE | INACTIVE | LOCKED | PENDING (DELETED -> dùng getDeletedUsers, BE chặn 400). */
    status?: string;
    role?: string;
  }) =>
    httpService.get<ApiResponse<PagedResponse<UserSummary>>>(`${BASE}/users`, { params }),

  /** DELETED không lọc qua /users (BE trả 400) - danh sách xóa mềm có endpoint riêng. */
  getDeletedUsers: (params: { page?: number; size?: number; search?: string; role?: string }) =>
    httpService.get<ApiResponse<PagedResponse<UserSummary>>>(`${BASE}/users/deleted`, { params }),

  getUserStats: (params: { search?: string; role?: string }) =>
    httpService.get<ApiResponse<UserStats>>(`${BASE}/users/stats`, { params }),

  /** Server-side CSV, cùng bộ lọc với danh sách; >10.000 dòng -> 400. Response là text, không phải ApiResponse. */
  exportUsersCsv: (params: { search?: string; status?: string; role?: string }) =>
    httpService.get<string>(`${BASE}/users/export`, { params, responseType: 'text' }),

  inviteUser: (body: { fullName: string; email: string; role: Role; phone?: string }) =>
    httpService.post<ApiResponse<UserDetail>>(`${BASE}/users`, body),

  resendInvitation: (id: number) =>
    httpService.post<ApiResponse<UserDetail>>(`${BASE}/users/${id}/invitation/resend`, {}),

  revokeInvitation: (id: number) =>
    httpService.delete<ApiResponse<UserDetail>>(`${BASE}/users/${id}/invitation`),

  updateProfile: (id: number, body: { fullName?: string; email?: string; phone?: string }) =>
    httpService.patch<ApiResponse<ProfileUpdateResult>>(`${BASE}/users/${id}`, body),

  /** Kèm 5 trường 009 (lastLoginAt/lastIp/aiReadinessScore/activity/profile); các endpoint ghi KHÔNG kèm. */
  getUserDetail: (id: number) =>
    httpService.get<ApiResponse<UserDetail>>(`${BASE}/users/${id}`),

  /** 009 FR-003: dòng thời gian gộp applications + mock sessions + slot; BE chặn (page+1)*size > 1000. */
  getUserActivity: (id: number, params: { page?: number; size?: number }) =>
    httpService.get<ApiResponse<PagedResponse<UserActivityRow>>>(`${BASE}/users/${id}/activity`, { params }),

  lockUser: (id: number) =>
    httpService.patch<ApiResponse<UserDetail>>(`${BASE}/users/${id}/lock`, {}),

  unlockUser: (id: number) =>
    httpService.patch<ApiResponse<UserDetail>>(`${BASE}/users/${id}/unlock`, {}),

  setUserStatus: (id: number, enabled: boolean) =>
    httpService.patch<ApiResponse<UserDetail>>(`${BASE}/users/${id}/status`, { enabled }),

  deleteUser: (id: number) =>
    httpService.delete<ApiResponse<void>>(`${BASE}/users/${id}`),

  restoreUser: (id: number) =>
    httpService.post<ApiResponse<UserDetail>>(`${BASE}/users/${id}/restore`, {}),

  resetPassword: (id: number) =>
    httpService.post<ApiResponse<void>>(`${BASE}/users/${id}/reset-password`, {}),

  changeRole: (id: number, role: Role) =>
    httpService.patch<ApiResponse<UserDetail>>(`${BASE}/users/${id}/role`, { role }),

  disableUserTwoFactor: (id: number, reason: string) =>
    httpService.patch<ApiResponse<UserDetail>>(`${BASE}/users/${id}/2fa`, { reason }),

  getAuditLogs: (params: {
    page?: number;
    size?: number;
    adminId?: number;
    targetUserId?: number;
    action?: string;
    /** yyyy-MM-dd hoặc yyyy-MM-ddTHH:mm:ss; date-only `to` = hết ngày (BE parse). */
    from?: string;
    to?: string;
  }) =>
    httpService.get<ApiResponse<PagedResponse<AuditLog>>>(`${BASE}/audit-logs`, { params }),

  /** Body tùy chọn; `notifyUser` null => BE gửi email cho user. */
  lockUserWithReason: (id: number, body: LockAccountRequest) =>
    httpService.patch<ApiResponse<UserDetail>>(`${BASE}/users/${id}/lock`, body),

  bulkLockUsers: (body: { ids: number[]; reason?: string; notifyUser?: boolean }) =>
    httpService.post<ApiResponse<BulkUserActionResult>>(`${BASE}/users/bulk-lock`, body),

  bulkUnlockUsers: (body: { ids: number[] }) =>
    httpService.post<ApiResponse<BulkUserActionResult>>(`${BASE}/users/bulk-unlock`, body),

  bulkChangeRole: (body: BulkRoleChangeRequest) =>
    httpService.patch<ApiResponse<BulkUserActionResult>>(`${BASE}/users/bulk-role`, body),

  // --- Admin console 004-008: dashboard ---
  getDashboard: getDashboardOnce,

  // --- Kiểm duyệt JD (chỉ đọc; quyết định duyệt nằm ở PATCH /jobs/{id}/review) ---
  getModerationQueue: (params: {
    page?: number;
    size?: number;
    /** BE chặn giá trị khác 4 nhãn JobStatus. */
    status?: JobStatusCode;
    search?: string;
  }) =>
    httpService.get<ApiResponse<PagedResponse<ModerationJob>>>(`${BASE}/jobs/moderation`, { params }),

  getModerationDetail: (id: number) =>
    httpService.get<ApiResponse<ModerationJobDetail>>(`${BASE}/jobs/moderation/${id}`),

  /** 009 FR-004: 4 chip thống kê hàng chờ. `rejected` giao với `draft` nên 4 chip không phải một phép chia tổng. */
  getModerationStats: () =>
    httpService.get<ApiResponse<ModerationQueueStats>>(`${BASE}/jobs/moderation/stats`),

  /**
   * ADMIN-only: gửi URL TopCV để BE cào và trích xuất nội dung JD.
   * POST /api/v1/admin/jobs/import/topcv — body `{ url }`.
   */
  importTopCvJob: (body: TopCvImportRequest) =>
    httpService.post<ApiResponse<TopCvImportResult>>(
      `${BASE}/jobs/import/topcv`, body, { timeout: TOPCV_IMPORT_TIMEOUT },
    ),

  /**
   * ADMIN-only: dán HTML trang chi tiết (lưu từ trình duyệt) khi TopCV/ITviec chặn bot.
   * POST /api/v1/admin/jobs/import/html — body `{ url, html }`.
   */
  importTopCvHtml: (body: TopCvHtmlImportRequest) =>
    httpService.post<ApiResponse<TopCvImportResult>>(
      `${BASE}/jobs/import/html`, body, { timeout: TOPCV_IMPORT_TIMEOUT },
    ),

  /**
   * ADMIN-only: cào nhiều JD. `url` nhận link bài đăng hoặc link trang danh sách,
   * `urls` là danh sách link bài đăng cụ thể, `limit` 1..50.
   * POST /api/v1/admin/jobs/import/topcv/batch
   */
  importTopCvJobs: (body: TopCvBatchImportRequest) =>
    httpService.post<ApiResponse<TopCvBatchImportResult>>(
      `${BASE}/jobs/import/topcv/batch`, body, { timeout: TOPCV_IMPORT_TIMEOUT },
    ),

  /**
   * ADMIN-only: một nút bấm, BE ưu tiên cào TopCV; nếu TopCV chặn (Cloudflare 403)
   * thì tự chuyển sang ITviec và trả `sourceUrl` của nguồn thực tế.
   * POST /api/v1/admin/jobs/import/auto?limit=...
   */
  importAutoItJobs: (limit: number) =>
    httpService.post<ApiResponse<TopCvBatchImportResult>>(
      `${BASE}/jobs/import/auto`, undefined, { params: { limit }, timeout: TOPCV_IMPORT_TIMEOUT },
    ),

  /** ADMIN-only: cào danh sách JD IT mặc định của TopCV. */
  importTopCvAuto: (limit: number) =>
    httpService.post<ApiResponse<TopCvBatchImportResult>>(
      `${BASE}/jobs/import/topcv/auto`, undefined, { params: { limit }, timeout: TOPCV_IMPORT_TIMEOUT },
    ),

  /** ADMIN-only: cào danh sách JD IT từ ITviec. */
  importItviecAuto: (limit: number) =>
    httpService.post<ApiResponse<TopCvBatchImportResult>>(
      `${BASE}/jobs/import/itviec/auto`, undefined, { params: { limit }, timeout: TOPCV_IMPORT_TIMEOUT },
    ),

  // --- Danh mục vị trí (ADMIN-only) ---
  getPositions: (params: { page?: number; size?: number; search?: string; active?: boolean }) =>
    httpService.get<ApiResponse<PagedResponse<AdminPosition>>>(`${BASE}/positions`, { params }),

  getPosition: (id: number) =>
    httpService.get<ApiResponse<AdminPosition>>(`${BASE}/positions/${id}`),

  createPosition: (body: PositionRequest) =>
    httpService.post<ApiResponse<AdminPosition>>(`${BASE}/positions`, body, { timeout: 120_000 }),

  updatePosition: (id: number, body: PositionRequest) =>
    httpService.put<ApiResponse<AdminPosition>>(`${BASE}/positions/${id}`, body, { timeout: 120_000 }),

  /** AI trích xuất kỹ năng từ JD, chưa lưu. */
  extractPositionSkills: (jdText: string) =>
    httpService.post<ApiResponse<string[]>>(`${BASE}/positions/extract-skills`, { jdText }, { timeout: 120_000 }),

  changePositionStatus: (id: number, active: boolean) =>
    httpService.patch<ApiResponse<AdminPosition>>(`${BASE}/positions/${id}/status`, undefined, { params: { active } }),

  /** Param lọc quyết định tên là `decision` (không phải `action`). */
  getModerationHistory: (params: {
    page?: number;
    size?: number;
    decision?: ModerationAction;
    /** yyyy-MM-dd. */
    from?: string;
    to?: string;
    moderatorId?: number;
    search?: string;
  }) =>
    httpService.get<ApiResponse<PagedResponse<ModerationHistoryRow>>>(`${BASE}/jobs/moderation/history`, { params }),

  getModerationHistoryStats: () =>
    httpService.get<ApiResponse<ModerationHistoryStats>>(`${BASE}/jobs/moderation/history/stats`),

  /** ADMIN + STAFF; job phải đang PENDING_APPROVAL; `reason` bắt buộc khi từ chối. */
  reviewJob: (id: number, body: JobReviewRequest) =>
    httpService.patch<ApiResponse<ModerationJobDetail['job']>>(`/api/v1/jobs/${id}/review`, body),

  // --- RBAC + System settings ---
  getPermissionMatrix: () =>
    httpService.get<ApiResponse<PermissionMatrix>>(`${BASE}/permissions/matrix`),

  getSettings: () =>
    httpService.get<ApiResponse<AdminSettings>>(`${BASE}/settings`),

  /** PUT theo nhóm.key phẳng trong object lồng nhau; chỉ gửi key đã đổi. Lỗi -> 422 `{detail: {key: msg}}`, không ghi một phần. */
  updateSettings: (body: Record<string, Record<string, string | number | boolean>>) =>
    httpService.put<ApiResponse<AdminSettings>>(`${BASE}/settings`, body),

  /** Logo hệ thống: data URL PNG/JPG/WEBP/SVG ≤ 2MB, tách khỏi GET settings chính. */
  getLogo: () =>
    httpService.get<ApiResponse<SettingsLogo>>(`${BASE}/settings/logo`),

  updateLogo: (logoUrl: string) =>
    httpService.put<ApiResponse<SettingsLogo>>(`${BASE}/settings/logo`, { logoUrl }),

  deleteLogo: () =>
    httpService.delete<ApiResponse<void>>(`${BASE}/settings/logo`),

  /** Số liệu thật 24h + pool DB hiện tại để hiển thị thẻ sức khoẻ AI. */
  getAiHealth: () =>
    httpService.get<ApiResponse<AiHealth>>(`${BASE}/settings/ai-health`),

  /** Read-only (guard ADMIN): 4 nhóm phân loại employers thực nhập trên tin chưa xóa, giá trịBusyest first. */
  getCategories: () =>
    httpService.get<ApiResponse<CategoryGroupsResponse>>(`${BASE}/categories`),

  // --- CV templates (ADMIN-only) ---
  getCvTemplates: (params?: { search?: string; active?: boolean }) =>
    httpService.get<ApiResponse<CvTemplate[]>>(`${BASE}/cv-templates`, { params }),

  createCvTemplate: (body: CvTemplateSavePayload) =>
    httpService.post<ApiResponse<CvTemplate>>(`${BASE}/cv-templates`, body),

  updateCvTemplate: (id: string, body: CvTemplateSavePayload) =>
    httpService.put<ApiResponse<CvTemplate>>(`${BASE}/cv-templates/${id}`, body),

  changeCvTemplateStatus: (id: string, active: boolean) =>
    httpService.patch<ApiResponse<CvTemplate>>(`${BASE}/cv-templates/${id}/status`, undefined, { params: { active } }),

  deleteCvTemplate: (id: string) =>
    httpService.delete<ApiResponse<void>>(`${BASE}/cv-templates/${id}`),

  getStudyQuestionSets: (params: {
    skillKey?: string;
    difficulty?: DifficultyLevel;
    scope?: QuestionSetScope;
    page?: number;
    size?: number;
  }) => httpService.get<ApiResponse<PagedResponse<AdminQuestionSetResponse>>>(`${BASE}/question-sets`, { params }),

  getStudyQuestionSet: (id: number) =>
    httpService.get<ApiResponse<AdminQuestionSetResponse>>(`${BASE}/question-sets/${id}`),

  updateStudyQuestionSet: (id: number, body: { setName: string; theme: string }) =>
    httpService.put<ApiResponse<AdminQuestionSetResponse>>(`${BASE}/question-sets/${id}`, body),

  deleteStudyQuestionSet: (id: number) =>
    httpService.delete<ApiResponse<void>>(`${BASE}/question-sets/${id}`),

  createStudyQuestionSet: (body: {
    scope: QuestionSetScope;
    skillName: string;
    difficulty: DifficultyLevel;
    questionType: QuestionType;
    language?: string;
    targetSize?: number;
    subtopicKey?: string;
    setNames?: string[];
    archetypes?: QuestionArchetype[];
  }) => httpService.post<ApiResponse<AdminQuestionSetResponse>>(`${BASE}/question-sets`, body),

  suggestStudySubtopics: (body: { skillKey: string; language?: string }) =>
    httpService.post<ApiResponse<SubtopicSuggestionResponse[]>>(`${BASE}/question-sets/subtopics/suggest`, body),

  addStudyQuestion: (setId: number, body: {
    questionText: string;
    correctAnswer?: string;
    explanation?: string;
    archetype?: string;
    options?: string[];
  }) => httpService.post<ApiResponse<AdminQuestionResponse>>(`${BASE}/question-sets/${setId}/questions`, body),

  reviewStudyQuestion: (setId: number, questionId: number, reviewStatus: QuestionReviewStatus) =>
    httpService.patch<ApiResponse<AdminQuestionResponse>>(`${BASE}/question-sets/${setId}/questions/${questionId}`, { reviewStatus }),

  updateStudyQuestion: (setId: number, questionId: number, body: {
    questionText: string;
    correctAnswer?: string;
    explanation?: string;
    archetype?: string;
    options?: string[];
  }) => httpService.put<ApiResponse<AdminQuestionResponse>>(`${BASE}/question-sets/${setId}/questions/${questionId}`, body),

  getStudyDuplicates: (skillKey: string) =>
    httpService.get<ApiResponse<QuestionDuplicateResponse[]>>(`${BASE}/question-sets/duplicates`, { params: { skillKey } }),

  getStudyCoverage: (skillKey: string) =>
    httpService.get<ApiResponse<SubtopicCoverageResponse>>(`${BASE}/question-sets/coverage`, { params: { skillKey } }),

  saveStudySubtopics: (skillKey: string, subtopics: Array<{ key: string; name: string }>) =>
    httpService.put<ApiResponse<SkillSubtopicResponse[]>>(`${BASE}/skills/${encodeURIComponent(skillKey)}/subtopics`, { subtopics }),

  renameStudySubtopic: (id: number, name: string) =>
    httpService.patch<ApiResponse<SkillSubtopicResponse>>(`${BASE}/subtopics/${id}`, { name }),

  promoteStudySubtopic: (id: number) =>
    httpService.post<ApiResponse<SkillSubtopicResponse>>(`${BASE}/subtopics/${id}/promote`, {}),

  mergeStudySubtopic: (id: number, targetId: number) =>
    httpService.post<ApiResponse<SkillSubtopicResponse>>(`${BASE}/subtopics/${id}/merge`, { targetId }),

  getAiPricing: (params?: { provider?: string; model?: string; unit?: string }) =>
    httpService.get<ApiResponse<AiPrice[]>>(`${BASE}/ai-pricing`, { params }),

  createAiPricing: (body: Omit<AiPrice, 'id'>) =>
    httpService.post<ApiResponse<AiPrice>>(`${BASE}/ai-pricing`, body),

  updateAiPricing: (id: number, body: Omit<AiPrice, 'id'>) =>
    httpService.put<ApiResponse<AiPrice>>(`${BASE}/ai-pricing/${id}`, body),

  deleteAiPricing: (id: number) =>
    httpService.delete<ApiResponse<void>>(`${BASE}/ai-pricing/${id}`),
};

export default AdminService;
