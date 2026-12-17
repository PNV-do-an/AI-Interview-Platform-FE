export type Role = 'ROLE_USER' | 'ROLE_STAFF' | 'ROLE_ADMIN' | 'ROLE_INTERVIEWER';
export type AccountStatus = 'ACTIVE' | 'INACTIVE' | 'LOCKED' | 'DELETED';

export interface User {
  id: number;
  email: string;
  fullName: string;
  role: Role;
  /** Gói phỏng vấn hiện tại từ BE (FREE/NORMAL/ADVANCED). */
  interviewPlan?: string;
}

export interface UserSummary {
  id: number;
  email: string;
  fullName: string;
  role: Role;
  status: AccountStatus;
  /** True khi link mời/verify chưa bao giờ được bấm (BE: verificationToken != null). */
  pendingVerification: boolean;
  /** Lần đăng nhập thành công gần nhất từ login_attempts; null = chưa từng vào. */
  lastLoginAt: string | null;
  createdAt: string;
  deletedAt: string | null;
}

export interface UserDetail {
  id: number;
  email: string;
  fullName: string;
  phone: string | null;
  /** 011: data URL gốc (BE lưu nguyên chuỗi trong users.avatar, không giữ file); null khi chưa có ảnh. */
  avatar: string | null;
  role: Role;
  enabled: boolean;
  locked: boolean;
  /** Thời điểm khóa bởi admin (khác blockedUntil - khóa tạm do brute-force). */
  lockedAt: string | null;
  /** Khác null khi đang bị chặn login vì nhập sai mật khẩu; BE chỉ trả khi còn hiệu lực. */
  blockedUntil: string | null;
  failedLoginAttempts: number;
  /** True khi link mời/verify chưa bao giờ được bấm. */
  pendingVerification: boolean;
  status: AccountStatus;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  /** 009: dòng `success = true` mới nhất trong login_attempts; null khi chưa từng đăng nhập. */
  lastLoginAt: string | null;
  /** 009: IP của lần đăng nhập thành công gần nhất - không có bảng phiên nên không phải danh sách thiết bị. */
  lastIp: string | null;
  /** 009: trung bình overall_score các session COMPLETED của riêng user, 1 chữ số; null khi chưa có điểm. */
  aiReadinessScore: number | null;
  activity: UserActivityCounts | null;
  twoFactorEnabled: boolean;
  /** Null khi user chưa từng tạo candidate_profiles. */
  profile: UserProfileDetail | null;
}

/** 009: các endpoint ghi (`lock`, `role`, `status`, …) trả UserDetailResponse NHƯNG không kèm 5 field mới. */
export interface UserActivityCounts {
  applications: number;
  mockSessions: number;
  bookedInterviews: number;
}

export interface UserProfileDetail {
  /** candidate_profiles.skills là TEXT phân tách dấu phẩy phía BE. */
  skills: string[];
  experienceYears: number | null;
  summary: string | null;
  careerGoal: string | null;
  cvFileName: string | null;
  updatedAt: string | null;
}

/** GET /admin/users/{id}/activity - một sự kiện gộp (009 FR-003). */
export type UserActivityType = 'APPLICATION' | 'MOCK_SESSION' | 'INTERVIEW_SLOT';

export interface UserActivityRow {
  type: UserActivityType;
  id: number;
  /** Tên tin tuyển dụng / chủ đề luyện tập / doanh nghiệp đặt lịch. */
  title: string | null;
  /** Nguyên văn trạng thái nguồn (PENDING, COMPLETED, BOOKED …). */
  status: string | null;
  occurredAt: string;
}

export interface AuditLog {
  id: number;
  adminId: number;
  adminEmail: string;
  targetUserId: number | null;
  /** null khi tài khoản đích không còn trong users. */
  targetEmail: string | null;
  targetFullName: string | null;
  action: string;
  detail: string | null;
  /** false = hành động bị rule nghiệp vụ từ chối (BE vẫn ghi audit). */
  succeeded: boolean;
  reason: string | null;
  createdAt: string;
}

export const ROLE_LABELS: Record<Role, string> = {
  ROLE_USER: 'Ứng viên',
  ROLE_STAFF: 'Nhân viên vận hành',
  ROLE_ADMIN: 'Quản trị viên',
  ROLE_INTERVIEWER: 'Nhà tuyển dụng / Cố vấn',
};

/**
 * Nhãn trạng thái tài khoản. PENDING không phải giá trị `AccountStatus` mà là bộ lọc/
 * `pendingVerification` -> vẫn cần nhãn cho pill.
 */
export const ACCOUNT_STATUS_LABELS: Record<string, string> = {
  ACTIVE: 'Đang hoạt động',
  INACTIVE: 'Ngưng hoạt động',
  LOCKED: 'Đã khoá',
  DELETED: 'Đã xoá',
  PENDING: 'Mời chưa chấp nhận',
};

/** Enum AuditAction phía BE - nguồn: model/enums/AuditAction.java. */
export const AUDIT_ACTIONS = [
  'VIEW_USER', 'LOCK_USER', 'UNLOCK_USER', 'ENABLE_USER', 'DISABLE_USER',
  'DELETE_USER', 'RESTORE_USER', 'RESET_PASSWORD', 'CHANGE_ROLE',
  'INVITE_USER', 'RESEND_INVITATION', 'REVOKE_INVITATION', 'UPDATE_PROFILE', 'EXPORT_USERS',
  'APPROVE_JOB', 'REJECT_JOB', 'UPDATE_SETTINGS',
] as const;

/** GET /users/stats - đếm theo cùng bộ lọc search/role với danh sách. */
export interface UserStats {
  total: number;
  active: number;
  pendingVerification: number;
  locked: number;
  disabled: number;
  deleted: number;
  /** "đăng nhập thành công trong 30 ngày qua" (login_attempts), không phải mọi hoạt động. */
  activeLast30Days: number;
}

/** PATCH /users/{id} - BE trả cờ emailChanged để FE nói đúng hệ quả (về trạng thái chờ mời). */
export interface ProfileUpdateResult {
  user: UserDetail;
  emailChanged: boolean;
}

export interface PagedResponse<T> {
  content: T[];
  totalElements: number;
  totalPages: number;
  number: number;   // current page (0-based)
  size: number;
}

export interface AuthState {
  user: User | null;
  accessToken: string | null;
  refreshToken: string | null;
  isAuthenticated: boolean;
  isLoading: boolean;
}
