import { buildSecurityTips, computeSecurityScore } from './accountSecurity';

describe('computeSecurityScore', () => {
  test('cộng đúng 30 email + 20 số điện thoại + 50 2FA', () => {
    expect(computeSecurityScore({ emailVerified: true, phone: '0901234567', twoFactorEnabled: true }))
      .toEqual({ score: 100, label: 'Tốt' });
    expect(computeSecurityScore({ emailVerified: true, phone: '0901234567', twoFactorEnabled: false }))
      .toEqual({ score: 50, label: 'Khá' });
    expect(computeSecurityScore({ emailVerified: false, phone: null, twoFactorEnabled: false }))
      .toEqual({ score: 0, label: 'Cần cải thiện' });
  });

  test('ngưỡng xếp loại đúng tại 50 và 80', () => {
    expect(computeSecurityScore({ emailVerified: true, phone: '0901234567', twoFactorEnabled: true }).label).toBe('Tốt');
    expect(computeSecurityScore({ emailVerified: true, phone: '0901234567', twoFactorEnabled: false }).label).toBe('Khá');
    expect(computeSecurityScore({ emailVerified: true, phone: null, twoFactorEnabled: false }).label).toBe('Cần cải thiện');
    expect(computeSecurityScore({ emailVerified: false, phone: null, twoFactorEnabled: true }))
      .toEqual({ score: 50, label: 'Khá' });
  });

  test('số điện thoại chỉ có khoảng trắng không được tính', () => {
    expect(computeSecurityScore({ emailVerified: false, phone: '   ', twoFactorEnabled: false }).score).toBe(0);
  });
});

describe('buildSecurityTips', () => {
  test('gợi ý đúng các phần còn thiếu', () => {
    const tips = buildSecurityTips({
      emailVerified: false,
      phone: null,
      twoFactorEnabled: false,
      passwordSet: false,
      googleConnected: false,
      githubConnected: false,
      recruiterVisible: false,
    });
    const text = tips.map((tip) => tip.text).join(' ');
    expect(tips.every((tip) => tip.icon && tip.text)).toBe(true);
    expect(text).toContain('Xác minh email');
    expect(text).toContain('số điện thoại');
    expect(text).toContain('2FA');
    expect(text).toContain('chưa có mật khẩu');
    expect(text).toContain('Liên kết Google hoặc GitHub');
    expect(text).toContain('nhà tuyển dụng');
  });

  test('không còn gợi ý khi tài khoản đã đủ bảo vệ', () => {
    expect(buildSecurityTips({
      emailVerified: true,
      phone: '0901234567',
      twoFactorEnabled: true,
      passwordSet: true,
      googleConnected: true,
      githubConnected: false,
      recruiterVisible: true,
    })).toEqual([]);
  });

  test('đã liên kết một nhà cung cấp thì không nhắc kết nối cả hai', () => {
    const tips = buildSecurityTips({
      emailVerified: true,
      phone: '0901234567',
      twoFactorEnabled: true,
      passwordSet: true,
      googleConnected: false,
      githubConnected: true,
      recruiterVisible: true,
    });
    expect(tips).toEqual([]);
  });
});
