export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data?: T;
}

export interface AuthResponse {
  accessToken?: string;
  refreshToken?: string;
  tokenType?: string;
  user?: {
    id: number;
    email: string;
    fullName: string;
    phone: string;
    role: string;
    interviewPlan?: string;
  };
  mfaRequired?: boolean;
  challengeToken?: string;
}

export interface LoginRequest {
  email: string;
  password: string;
}

export interface RegisterRequest {
  fullName: string;
  email: string;
  password: string;
  phone?: string;
}

/** Config OIDC cho Enterprise SSO, lấy từ GET /api/v1/auth/sso/config */
export interface SsoConfig {
  enabled: boolean;
  authorizationEndpoint: string;
  clientId: string;
  scopes: string;
}

/** Tài khoản ứng với link đặt lại mật khẩu, từ GET /api/v1/auth/reset-password?token= */
export interface ResetTokenInfo {
  fullName: string;
  email: string;
  role: string;
  remainingSeconds: number;
}

/** Kết quả POST /api/v1/auth/reset-password */
export interface PasswordResetResult {
  eventId: string;
  signedOutEverywhere: boolean;
}

/** Một dòng trong "Thiết bị đăng nhập hoạt động" (GET /api/user/sessions). */
export interface UserSessionInfo {
  id: number;
  deviceLabel: string | null;
  ipAddress: string | null;
  createdAt: string | null;
  lastSeenAt: string | null;
  expiresAt: string | null;
  /** Đúng phiên đang gửi request này. */
  current: boolean;
}

/** GET /api/user/profile — ProfileResponse trần của BE, không bọc ApiResponse. */
export interface SelfProfile {
  email: string;
  fullName: string;
  phone: string | null;
  /** Số lần đăng nhập sai liên tiếp (BE: users.loginAttempts), không phải điểm bảo mật. */
  counterFail: number;
  role: string;
  /** Ảnh đại diện dạng data URL; null = chưa có ảnh. */
  avatar: string | null;
  /** true = tài khoản đã kích hoạt và không còn token xác thực email chờ dùng. */
  emailVerified: boolean;
  twoFactorEnabled: boolean;
  /** false = tài khoản tạo từ Google/GitHub chưa từng đặt mật khẩu thật. */
  passwordSet: boolean;
}

/** Một liên kết OAuth trong GET /api/user/oauth-links. */
export interface OauthLinkStatus {
  provider: 'GOOGLE' | 'GITHUB';
  connected: boolean;
  providerEmail: string | null;
  providerUsername: string | null;
  linkedAt: string | null;
}

/** GET/PUT /api/user/notification-preferences. */
export interface NotificationPreferences {
  aiMatch: boolean;
  newsletter: boolean;
  recruiterVisible: boolean;
}

/** PUT /api/user/profile response for a Staff self-service update. */
export interface StaffProfile {
  email: string;
  fullName: string;
  phone: string | null;
  role: string;
}
