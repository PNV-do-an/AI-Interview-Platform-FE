export interface AccountSecuritySignals {
  emailVerified?: boolean | null;
  phone?: string | null;
  twoFactorEnabled?: boolean | null;
}

export type AccountSecurityLabel = 'Tốt' | 'Khá' | 'Cần cải thiện';

export interface AccountSecurityScore {
  score: number;
  label: AccountSecurityLabel;
}

export interface AccountSecurityTip {
  icon: string;
  text: string;
}

export interface AccountSecurityTipsInput extends AccountSecuritySignals {
  passwordSet?: boolean | null;
  googleConnected?: boolean | null;
  githubConnected?: boolean | null;
  recruiterVisible?: boolean | null;
}

const hasPhone = (phone: string | null | undefined): boolean => !!phone && phone.trim().length > 0;

/**
 * Điểm an toàn thang 100 suy ra từ trạng thái thật của tài khoản:
 * - Email đã xác thực: 30
 * - Có số điện thoại liên hệ: 20
 * - Đã bật xác thực 2 yếu tố (2FA): 50
 */
export const computeSecurityScore = (signals: AccountSecuritySignals): AccountSecurityScore => {
  let score = 0;
  if (signals.emailVerified) score += 30;
  if (hasPhone(signals.phone)) score += 20;
  if (signals.twoFactorEnabled) score += 50;
  const label: AccountSecurityLabel = score >= 80 ? 'Tốt' : score >= 50 ? 'Khá' : 'Cần cải thiện';
  return { score, label };
};

/**
 * Gợi ý động theo đúng trạng thái hiện tại — không dùng số liệu/thống kê bịa.
 * Trả danh sách rỗng khi mọi lớp bảo vệ cơ bản đã đạt (UI tự có câu ghi nhận).
 */
export const buildSecurityTips = (input: AccountSecurityTipsInput): AccountSecurityTip[] => {
  const tips: AccountSecurityTip[] = [];

  if (!input.emailVerified) {
    tips.push({
      icon: 'mark_email_unread',
      text: 'Xác minh email để nhận đầy đủ nhắc lịch phỏng vấn và cộng 30 điểm an toàn.',
    });
  }
  if (!hasPhone(input.phone)) {
    tips.push({
      icon: 'phone_iphone',
      text: 'Bổ sung số điện thoại liên hệ để cộng 20 điểm an toàn và thuận tiện khi cần hỗ trợ tài khoản.',
    });
  }
  if (!input.twoFactorEnabled) {
    tips.push({
      icon: 'security',
      text: 'Bật xác thực 2 yếu tố (2FA) để cộng 50 điểm và bảo vệ tài khoản khi mật khẩu bị lộ.',
    });
  }
  if (input.passwordSet === false) {
    tips.push({
      icon: 'key',
      text: 'Tài khoản chưa có mật khẩu riêng. Hãy dùng mục “Mật khẩu tài khoản” để gửi liên kết đặt mật khẩu qua email.',
    });
  }
  if (!input.googleConnected && !input.githubConnected) {
    tips.push({
      icon: 'hub',
      text: 'Liên kết Google hoặc GitHub để đăng nhập nhanh và vẫn vào được tài khoản khi quên mật khẩu.',
    });
  }
  if (input.recruiterVisible === false) {
    tips.push({
      icon: 'visibility',
      text: 'Bật “Cho phép nhà tuyển dụng tìm thấy hồ sơ của tôi” để tăng cơ hội được liên hệ với việc làm phù hợp.',
    });
  }

  return tips;
};
