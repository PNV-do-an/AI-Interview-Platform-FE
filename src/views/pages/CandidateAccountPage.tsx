/** Account settings: real security signals, 2FA, sessions, OAuth links, notifications and danger zone. */
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import AuthService from '../../services/auth.service';
import PasswordResetAction from '../components/PasswordResetAction';
import GoogleSignInButton from '../components/GoogleSignInButton';
import { useAuth } from '../../context/AuthContext';
import {
  NotificationPreferences, OauthLinkStatus, SelfProfile, UserSessionInfo,
} from '../../models/Api.model';
import {
  ICON, LoadingBlock, ModalBackdrop, Pill, Toggle,
  adminButton, adminInputClass, initialsOf, modalCancelClass,
  modalDangerClass, modalPrimaryClass, timeAgo,
} from '../components/adminKit';
import { CARD, CandidatePageHeader, SOFT } from '../components/candidateKit';
import { buildSecurityTips, computeSecurityScore } from '../../utils/accountSecurity';
import { readApiErrorMessage } from '../../utils/apiError';

const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
const AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

/** Khớp pattern BE chặn lúc ghi: OTP 6 số hoặc recovery code XXXXX-XXXXX. */
const TWO_FA_CODE = /^([0-9]{6}|[A-Za-z0-9]{5}-[A-Za-z0-9]{5})$/;

const DEFAULT_NOTIFY: NotificationPreferences = { aiMatch: true, newsletter: false, recruiterVisible: true };
const OAUTH_MESSAGE_KEYS = ['idToken', 'code', 'redirectUri'];

type OauthProviderKey = 'GOOGLE' | 'GITHUB';
const OAUTH_PROVIDER_LABEL: Record<OauthProviderKey, string> = { GOOGLE: 'Google', GITHUB: 'GitHub' };

type PermissionState = NotificationPermission | 'unsupported';

const readNotificationPermission = (): PermissionState => {
  if (typeof Notification === 'undefined') return 'unsupported';
  return Notification.permission;
};

const PERMISSION_META: Record<PermissionState, { label: string; hint: string; tone: string }> = {
  granted: {
    label: 'Trình duyệt đã cho phép',
    hint: 'Bạn có thể nhận thông báo đẩy trên trình duyệt này khi có cập nhật.',
    tone: 'text-teal-600',
  },
  default: {
    label: 'Trình duyệt chưa cấp quyền',
    hint: 'Trình duyệt chưa được cấp quyền thông báo. Bạn có thể cấp quyền trong cài đặt trình duyệt.',
    tone: 'text-amber-600',
  },
  denied: {
    label: 'Trình duyệt đang chặn',
    hint: 'Trình duyệt đang chặn thông báo. Hãy mở cài đặt trình duyệt nếu muốn bật lại.',
    tone: 'text-red-600',
  },
  unsupported: {
    label: 'Không hỗ trợ thông báo',
    hint: 'Trình duyệt hiện tại không hỗ trợ thông báo đẩy.',
    tone: 'text-slate-500',
  },
};

const groupSecret = (secret: string) => (secret.replace(/\s+/g, '').match(/.{1,4}/g) ?? []).join(' ');

const readFileAsDataUrl = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result ?? ''));
  reader.onerror = () => reject(new Error('Không đọc được tệp ảnh'));
  reader.readAsDataURL(file);
});

const fmtMb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

const samePreferences = (a: NotificationPreferences, b: NotificationPreferences) =>
  a.aiMatch === b.aiMatch && a.newsletter === b.newsletter && a.recruiterVisible === b.recruiterVisible;

/** Chỉ có trình duyệt + hệ điều hành (không có vị trí địa lý): thiết bị di động dùng icon khác. */
const deviceIconOf = (label: string) => (
  /iPhone|iPad|điện thoại|máy tính bảng|portrait|android/i.test(label) ? 'smartphone' : 'laptop_mac'
);

const SectionCard: React.FC<{
  icon: string; iconClass: string; title: string; description?: string;
  extra?: React.ReactNode; children: React.ReactNode; className?: string;
}> = ({ icon, iconClass, title, description, extra, children, className = '' }) => (
  <section className={`${CARD} flex flex-col gap-space-md p-space-lg ${className}`}>
    <header className="flex flex-wrap items-center justify-between gap-space-sm border-b border-surface-container-high pb-space-sm">
      <div className="flex min-w-0 items-center gap-space-sm">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${iconClass}`}>
          <span className={`${ICON} text-[20px]`}>{icon}</span>
        </span>
        <div className="min-w-0">
          <h3 className="text-ds-headline-sm font-semibold text-slate-900">{title}</h3>
          {description && <p className="text-ds-body-sm text-slate-600">{description}</p>}
        </div>
      </div>
      {extra}
    </header>
    {children}
  </section>
);

/** Ô thông tin chỉ đọc (email, SĐT) đúng hình dáng mockup. */
const ReadonlyCell: React.FC<{ label: string; value: string; verified?: boolean; pending?: boolean }> = ({
  label, value, verified, pending,
}) => (
  <div className="flex flex-col gap-1.5">
    <span className="text-ds-label-md font-semibold text-slate-900">{label}</span>
    <div className="flex h-10 items-center justify-between gap-2 rounded-lg bg-slate-50 px-3 text-ds-body-md text-slate-900">
      <span className="truncate">{value}</span>
      {verified && (
        <span className={`${ICON} shrink-0 text-[18px] text-teal-600`} title="Đã xác thực">verified</span>
      )}
      {pending && (
        <span className={`${ICON} shrink-0 text-[18px] text-slate-400`} title="Chưa có thông tin">edit_note</span>
      )}
    </div>
  </div>
);

const Message: React.FC<{ kind: 'success' | 'error'; children: React.ReactNode }> = ({ kind, children }) => (
  <p
    role={kind === 'error' ? 'alert' : 'status'}
    className={`m-0 flex flex-wrap items-center gap-1.5 rounded-lg px-3 py-2 text-ds-body-sm ${
      kind === 'success' ? 'bg-teal-100/50 text-teal-700' : 'bg-red-100 text-red-700'
    }`}
  >
    <span className={`${ICON} text-[18px]`}>{kind === 'success' ? 'check_circle' : 'error'}</span>
    <span className="min-w-0 flex-1">{children}</span>
  </p>
);

const ToggleRow: React.FC<{
  title: string; description: string; checked: boolean; onChange: (v: boolean) => void;
  badge?: string; soft?: boolean; icon?: string; disabled?: boolean;
}> = ({ title, description, checked, onChange, badge, soft, icon, disabled }) => (
  <div className={`flex items-start justify-between gap-space-sm ${soft ? 'rounded-lg bg-slate-50 p-3' : ''}`}>
    <div className="flex min-w-0 flex-col pr-2">
      <span className="flex items-center gap-1.5 text-ds-label-lg font-semibold text-slate-900">
        {icon && <span className={`${ICON} text-[20px] text-teal-600`}>{icon}</span>}
        {title}
        {badge && (
          <span className="rounded bg-teal-100 px-1.5 py-[2px] text-[10px] font-bold uppercase text-teal-700">
            {badge}
          </span>
        )}
      </span>
      <span className="mt-0.5 text-ds-body-sm text-slate-600">{description}</span>
    </div>
    <div className="mt-1 shrink-0">
      <Toggle checked={checked} onChange={onChange} label={title} disabled={disabled} />
    </div>
  </div>
);

const ConnectedRow: React.FC<{
  name: string; handle: string | null; logo: React.ReactNode;
  connected: boolean; busy?: boolean; disabled?: boolean; onAction: () => void;
}> = ({ name, handle, logo, connected, busy, disabled, onAction }) => (
  <div className={`flex items-center justify-between gap-3 rounded-lg p-3 ${connected ? 'bg-slate-50' : 'border border-slate-200/60 bg-white'}`}>
    <div className="flex min-w-0 items-center gap-3">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white shadow-sm">
        {logo}
      </span>
      <span className="flex min-w-0 flex-col">
        <span className="text-ds-label-md font-semibold text-slate-900">{name}</span>
        <span className={`truncate text-ds-body-sm ${handle ? 'text-slate-600' : 'text-slate-400'}`}>
          {handle ?? 'Chưa kết nối'}
        </span>
      </span>
    </div>
    <button
      type="button"
      disabled={disabled || busy}
      onClick={onAction}
      className={`shrink-0 rounded-lg px-3 py-1.5 text-ds-label-sm font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-60 ${
        connected
          ? 'border-0 bg-slate-200 text-slate-700 hover:bg-slate-300'
          : 'border-0 bg-indigo-600 text-on-primary hover:bg-indigo-700'
      }`}
    >
      {busy ? 'Đang xử lý...' : connected ? 'Hủy liên kết' : 'Kết nối'}
    </button>
  </div>
);

const GoogleLogo: React.FC = () => (
  <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" fill="#4285F4" />
    <path d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.33 24 12 24z" fill="#34A853" />
    <path d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.17 0 9.97 0 12s.45 3.83 1.25 5.42l4.03-3.15z" fill="#FBBC05" />
    <path d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.33 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z" fill="#EA4335" />
  </svg>
);

const GithubLogo: React.FC = () => (
  <svg className="h-5 w-5 text-slate-900" fill="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z" />
  </svg>
);

const CandidateAccountPage: React.FC = () => {
  const { user, logout } = useAuth();

  const [self, setSelf] = useState<SelfProfile | null>(null);
  const [selfLoading, setSelfLoading] = useState(true);
  const [selfError, setSelfError] = useState('');
  const [loadedAt, setLoadedAt] = useState<number | null>(null);

  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarMsg, setAvatarMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const avatarInput = useRef<HTMLInputElement>(null);

  const [sessions, setSessions] = useState<UserSessionInfo[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionsError, setSessionsError] = useState('');
  const [busyId, setBusyId] = useState<number | 'all' | 'this' | null>(null);

  const [notify, setNotify] = useState<NotificationPreferences>(DEFAULT_NOTIFY);
  const [savedNotify, setSavedNotify] = useState<NotificationPreferences>(DEFAULT_NOTIFY);
  const [notifyLoading, setNotifyLoading] = useState(true);
  const [notifySaving, setNotifySaving] = useState(false);
  const [notifyLoadError, setNotifyLoadError] = useState('');
  const [notifyMsg, setNotifyMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const notifyDirty = !samePreferences(notify, savedNotify);

  const [permission, setPermission] = useState<PermissionState>(readNotificationPermission);

  const [twoFa, setTwoFa] = useState<{ loading: boolean; enabled: boolean; error: string }>({
    loading: true, enabled: false, error: '',
  });
  const [twoFaFlow, setTwoFaFlow] = useState<'setup' | 'disable' | 'codes' | null>(null);
  const [setupInfo, setSetupInfo] = useState<{ secret: string; otpauthUri: string; accountName: string; issuer: string } | null>(null);
  const [twoFaCode, setTwoFaCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [twoFaBusy, setTwoFaBusy] = useState(false);
  const [twoFaMsg, setTwoFaMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  const [links, setLinks] = useState<OauthLinkStatus[]>([]);
  const [linksLoading, setLinksLoading] = useState(true);
  const [linksError, setLinksError] = useState('');
  const [linksMsg, setLinksMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [googleClientId, setGoogleClientId] = useState('');
  const [githubClientId, setGithubClientId] = useState('');
  const [githubLinking, setGithubLinking] = useState(false);
  const githubLinkHandled = useRef(false);

  const [googleModalOpen, setGoogleModalOpen] = useState(false);
  const [googleLinking, setGoogleLinking] = useState(false);
  const [googleModalError, setGoogleModalError] = useState('');
  const [unlinkTarget, setUnlinkTarget] = useState<OauthProviderKey | null>(null);
  const [unlinkBusy, setUnlinkBusy] = useState(false);
  const [unlinkError, setUnlinkError] = useState('');

  const [dangerFlow, setDangerFlow] = useState<'deactivate' | 'delete' | null>(null);
  const [dangerPassword, setDangerPassword] = useState('');
  const [dangerConfirmText, setDangerConfirmText] = useState('');
  const [dangerBusy, setDangerBusy] = useState(false);
  const [dangerError, setDangerError] = useState('');

  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  const loadSelf = useCallback(async () => {
    setSelfLoading(true);
    setSelfError('');
    try {
      const res = await AuthService.getSelfProfile();
      if (!alive.current) return;
      setSelf(res.data);
      setAvatarUrl(res.data.avatar ?? null);
      setLoadedAt(Date.now());
    } catch (err) {
      if (alive.current) setSelfError(readApiErrorMessage(err, 'Không tải được thông tin tài khoản.'));
    } finally {
      if (alive.current) setSelfLoading(false);
    }
  }, []);

  const loadSessions = useCallback(async () => {
    setSessionsLoading(true);
    setSessionsError('');
    try {
      const res = await AuthService.getSessions();
      if (alive.current) setSessions(res.data.data ?? []);
    } catch (err) {
      if (alive.current) setSessionsError(readApiErrorMessage(err, 'Không tải được danh sách thiết bị đăng nhập.'));
    } finally {
      if (alive.current) setSessionsLoading(false);
    }
  }, []);

  const loadTwoFa = useCallback(async () => {
    setTwoFa(s => ({ ...s, loading: true, error: '' }));
    try {
      const res = await AuthService.getTwoFactorStatus();
      if (alive.current) setTwoFa({ loading: false, enabled: !!res.data.data?.enabled, error: '' });
    } catch (err) {
      if (alive.current) setTwoFa(s => ({ ...s, loading: false, error: readApiErrorMessage(err, 'Không tải được trạng thái 2FA.') }));
    }
  }, []);

  const loadNotificationPreferences = useCallback(async () => {
    setNotifyLoading(true);
    setNotifyLoadError('');
    try {
      const res = await AuthService.getNotificationPreferences();
      if (!alive.current) return;
      const data = res.data.data ?? DEFAULT_NOTIFY;
      setNotify(data);
      setSavedNotify(data);
    } catch (err) {
      if (alive.current) setNotifyLoadError(readApiErrorMessage(err, 'Không tải được cài đặt thông báo.'));
    } finally {
      if (alive.current) setNotifyLoading(false);
    }
  }, []);

  const applyLink = useCallback((updated: OauthLinkStatus) => {
    setLinks(prev => {
      const merged = prev.some(link => link.provider === updated.provider)
        ? prev.map(link => (link.provider === updated.provider ? updated : link))
        : [...prev, updated];
      return merged.sort((a, b) => (a.provider === b.provider ? 0 : a.provider === 'GOOGLE' ? -1 : 1));
    });
  }, []);

  const loadLinks = useCallback(async () => {
    setLinksLoading(true);
    setLinksError('');
    try {
      const res = await AuthService.getOauthLinks();
      if (alive.current) setLinks(res.data.data ?? []);
    } catch (err) {
      if (alive.current) setLinksError(readApiErrorMessage(err, 'Không tải được danh sách tài khoản liên kết.'));
    } finally {
      if (alive.current) setLinksLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadSelf();
    void loadSessions();
    void loadTwoFa();
    void loadNotificationPreferences();
    void loadLinks();
  }, [loadSelf, loadSessions, loadTwoFa, loadNotificationPreferences, loadLinks]);

  useEffect(() => {
    let cancelled = false;
    AuthService.getGoogleClientId()
      .then((res) => { if (!cancelled) setGoogleClientId(res.data.data || ''); })
      .catch(() => {});
    AuthService.getGithubClientId()
      .then((res) => { if (!cancelled) setGithubClientId(res.data.data || ''); })
      .catch(() => {});
    const refreshPermission = () => setPermission(readNotificationPermission());
    window.addEventListener('focus', refreshPermission);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', refreshPermission);
    };
  }, []);

  // GitHub quay lại /account?code=...&state=...: đổi code thành liên kết thật rồi dọn URL.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('code');
    const state = params.get('state');
    const error = params.get('error');
    const expected = sessionStorage.getItem('accountGithubOauthState');
    if (!expected || state !== expected || githubLinkHandled.current) return;
    if (!code && !error) return;
    githubLinkHandled.current = true;
    sessionStorage.removeItem('accountGithubOauthState');
    window.history.replaceState({}, document.title, window.location.pathname);
    if (!code) {
      setLinksMsg({
        kind: 'error',
        text: 'Bạn đã hủy ủy quyền GitHub hoặc GitHub trả về lỗi. Chưa có liên kết nào được tạo.',
      });
      return;
    }
    const redirectUri = `${window.location.origin}/account`;
    setLinksMsg(null);
    setGithubLinking(true);
    void AuthService.linkGithub(code, redirectUri)
      .then((res) => {
        if (!alive.current) return;
        if (res.data.data) applyLink(res.data.data);
        setLinksMsg({ kind: 'success', text: res.data.message || 'Đã liên kết tài khoản GitHub.' });
        void loadLinks();
      })
      .catch((err) => {
        if (alive.current) setLinksMsg({ kind: 'error', text: readApiErrorMessage(err, 'Không liên kết được tài khoản GitHub.') });
      })
      .finally(() => {
        if (alive.current) setGithubLinking(false);
      });
  }, [applyLink, loadLinks]);

  const otherSessions = sessions.filter(s => !s.current);

  const onAvatarPick = useCallback(async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!AVATAR_TYPES.includes(file.type)) {
      setAvatarMsg({ kind: 'error', text: 'Chỉ nhận ảnh PNG, JPG hoặc WEBP.' });
      return;
    }
    if (file.size > AVATAR_MAX_BYTES) {
      setAvatarMsg({ kind: 'error', text: `Ảnh ${fmtMb(file.size)} vượt giới hạn 2MB.` });
      return;
    }
    setAvatarBusy(true);
    setAvatarMsg(null);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const res = await AuthService.uploadAvatar(dataUrl);
      if (!alive.current) return;
      setAvatarUrl(dataUrl);
      setSelf(prev => (prev ? { ...prev, avatar: dataUrl } : prev));
      setAvatarMsg({ kind: 'success', text: res.data.message ?? 'Đã cập nhật ảnh đại diện' });
    } catch (err) {
      if (alive.current) setAvatarMsg({ kind: 'error', text: readApiErrorMessage(err, 'Không tải được ảnh lên.') });
    } finally {
      if (alive.current) setAvatarBusy(false);
    }
  }, []);

  const removeAvatar = useCallback(async () => {
    setAvatarBusy(true);
    setAvatarMsg(null);
    try {
      const res = await AuthService.deleteAvatar();
      if (!alive.current) return;
      setAvatarUrl(null);
      setSelf(prev => (prev ? { ...prev, avatar: null } : prev));
      setAvatarMsg({ kind: 'success', text: res.data.message ?? 'Đã xóa ảnh đại diện' });
    } catch (err) {
      if (alive.current) setAvatarMsg({ kind: 'error', text: readApiErrorMessage(err, 'Không xóa được ảnh đại diện.') });
    } finally {
      if (alive.current) setAvatarBusy(false);
    }
  }, []);

  const revokeOne = useCallback(async (sessionId: number) => {
    setBusyId(sessionId);
    setSessionsError('');
    try {
      await AuthService.revokeSession(sessionId);
      if (alive.current) setSessions(prev => prev.filter(s => s.id !== sessionId));
    } catch (err) {
      if (alive.current) setSessionsError(readApiErrorMessage(err, 'Không thu hồi được thiết bị này.'));
    } finally {
      if (alive.current) setBusyId(null);
    }
  }, []);

  const revokeOthers = useCallback(async () => {
    if (otherSessions.length === 0) return;
    setBusyId('all');
    setSessionsError('');
    try {
      await Promise.all(otherSessions.map(s => AuthService.revokeSession(s.id)));
      if (alive.current) setSessions(prev => prev.filter(s => s.current));
    } catch (err) {
      if (alive.current) {
        setSessionsError(readApiErrorMessage(err, 'Không thu hồi được hết các thiết bị khác.'));
        void loadSessions();
      }
    } finally {
      if (alive.current) setBusyId(null);
    }
  }, [loadSessions, otherSessions]);

  const endThisSession = useCallback(async () => {
    setBusyId('this');
    try {
      await AuthService.logout();
    } catch {
      // phiên đã hết hạn hoặc BE chậm: vẫn thoát khỏi màn, token không còn dùng được.
    }
    logout({ skipServer: true });
  }, [logout]);

  const openTwoFaSetup = useCallback(async () => {
    setTwoFaFlow('setup');
    setTwoFaMsg(null);
    setTwoFaCode('');
    setTwoFaBusy(true);
    try {
      const res = await AuthService.setupTwoFactor();
      if (alive.current) setSetupInfo(res.data.data ?? null);
    } catch (err) {
      if (alive.current) setTwoFaMsg({ kind: 'error', text: readApiErrorMessage(err, 'Không tạo được mã QR.') });
    } finally {
      if (alive.current) setTwoFaBusy(false);
    }
  }, []);

  const closeTwoFa = useCallback(() => {
    setTwoFaFlow(null);
    setTwoFaCode('');
    setSetupInfo(null);
    setRecoveryCodes([]);
    setTwoFaMsg(null);
  }, []);

  const submitEnableTwoFa = useCallback(async () => {
    if (twoFaCode.length !== 6) return;
    setTwoFaBusy(true);
    setTwoFaMsg(null);
    try {
      const res = await AuthService.enableTwoFactor(twoFaCode);
      if (!alive.current) return;
      setTwoFa({ loading: false, enabled: true, error: '' });
      setRecoveryCodes(res.data.data?.recoveryCodes ?? []);
      setTwoFaCode('');
      setTwoFaFlow('codes');
    } catch (err) {
      if (alive.current) setTwoFaMsg({ kind: 'error', text: readApiErrorMessage(err, 'Không bật được 2FA.') });
    } finally {
      if (alive.current) setTwoFaBusy(false);
    }
  }, [twoFaCode]);

  const submitDisableTwoFa = useCallback(async () => {
    const code = twoFaCode.trim();
    if (!TWO_FA_CODE.test(code)) return;
    setTwoFaBusy(true);
    setTwoFaMsg(null);
    try {
      const res = await AuthService.disableTwoFactor(code);
      if (!alive.current) return;
      setTwoFa({ loading: false, enabled: false, error: '' });
      setTwoFaFlow(null);
      setTwoFaCode('');
      setTwoFaMsg({ kind: 'success', text: res.data.message ?? 'Đã tắt xác thực 2 yếu tố.' });
    } catch (err) {
      if (alive.current) setTwoFaMsg({ kind: 'error', text: readApiErrorMessage(err, 'Không tắt được 2FA.') });
    } finally {
      if (alive.current) setTwoFaBusy(false);
    }
  }, [twoFaCode]);

  const saveNotify = useCallback(async () => {
    if (notifySaving || notifyLoading || !notifyDirty) return;
    setNotifySaving(true);
    setNotifyMsg(null);
    try {
      const res = await AuthService.updateNotificationPreferences(notify);
      if (!alive.current) return;
      const saved = res.data.data ?? notify;
      setNotify(saved);
      setSavedNotify(saved);
      setNotifyMsg({ kind: 'success', text: res.data.message ?? 'Đã lưu cài đặt thông báo.' });
    } catch (err) {
      if (alive.current) setNotifyMsg({ kind: 'error', text: readApiErrorMessage(err, 'Không lưu được cài đặt thông báo.') });
    } finally {
      if (alive.current) setNotifySaving(false);
    }
  }, [notify, notifyDirty, notifyLoading, notifySaving]);

  const openGoogleConnect = useCallback(async () => {
    setGoogleModalError('');
    setGoogleModalOpen(true);
    if (!googleClientId) {
      try {
        const res = await AuthService.getGoogleClientId();
        if (alive.current) setGoogleClientId(res.data.data || '');
      } catch {
        // để GoogleSignInButton hiện nút fallback và báo chưa khả dụng
      }
    }
  }, [googleClientId]);

  const handleGoogleCredential = useCallback(async (idToken: string) => {
    if (googleLinking) return;
    setGoogleLinking(true);
    setGoogleModalError('');
    try {
      const res = await AuthService.linkGoogle(idToken);
      if (!alive.current) return;
      if (res.data.data) applyLink(res.data.data);
      setGoogleModalOpen(false);
      setLinksMsg({ kind: 'success', text: res.data.message ?? 'Đã liên kết tài khoản Google.' });
    } catch (err) {
      if (alive.current) {
        setGoogleModalError(readApiErrorMessage(err, 'Không liên kết được tài khoản Google.', OAUTH_MESSAGE_KEYS));
      }
    } finally {
      if (alive.current) setGoogleLinking(false);
    }
  }, [applyLink, googleLinking]);

  const startGithubLink = useCallback(async () => {
    setLinksMsg(null);
    let clientId = githubClientId;
    if (!clientId) {
      try {
        const res = await AuthService.getGithubClientId();
        clientId = res.data.data || '';
        if (alive.current) setGithubClientId(clientId);
      } catch {
        clientId = '';
      }
    }
    if (!clientId) {
      setLinksMsg({ kind: 'error', text: 'Đăng nhập với GitHub hiện chưa được cấu hình.' });
      return;
    }
    const state = `gh_${Math.random().toString(36).slice(2)}`;
    sessionStorage.setItem('accountGithubOauthState', state);
    const redirectUri = `${window.location.origin}/account`;
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      scope: 'read:user user:email',
      state,
    });
    window.location.href = `https://github.com/login/oauth/authorize?${params.toString()}`;
  }, [githubClientId]);

  const confirmUnlink = useCallback(async () => {
    if (!unlinkTarget || unlinkBusy) return;
    const provider = unlinkTarget;
    setUnlinkBusy(true);
    setUnlinkError('');
    try {
      const res = await AuthService.unlinkOauth(provider === 'GOOGLE' ? 'google' : 'github');
      if (!alive.current) return;
      applyLink({
        provider,
        connected: false,
        providerEmail: null,
        providerUsername: null,
        linkedAt: null,
      });
      setUnlinkTarget(null);
      setLinksMsg({
        kind: 'success',
        text: res.data.message ?? `Đã hủy liên kết ${OAUTH_PROVIDER_LABEL[provider]}.`,
      });
    } catch (err) {
      if (alive.current) setUnlinkError(readApiErrorMessage(err, 'Không hủy được liên kết.'));
    } finally {
      if (alive.current) setUnlinkBusy(false);
    }
  }, [applyLink, unlinkBusy, unlinkTarget]);

  const openDanger = useCallback((flow: 'deactivate' | 'delete') => {
    setDangerFlow(flow);
    setDangerPassword('');
    setDangerConfirmText('');
    setDangerError('');
  }, []);

  const closeDanger = useCallback(() => {
    if (dangerBusy) return;
    setDangerFlow(null);
    setDangerPassword('');
    setDangerConfirmText('');
    setDangerError('');
  }, [dangerBusy]);

  const submitDanger = useCallback(async () => {
    if (!dangerFlow || dangerBusy) return;
    if (!dangerPassword) {
      setDangerError('Vui lòng nhập mật khẩu xác nhận.');
      return;
    }
    if (dangerFlow === 'delete' && dangerConfirmText !== 'XOA') {
      setDangerError('Vui lòng nhập đúng XOA để xác nhận xóa tài khoản.');
      return;
    }
    setDangerBusy(true);
    setDangerError('');
    try {
      if (dangerFlow === 'deactivate') {
        await AuthService.deactivateAccount(dangerPassword);
        logout({
          skipServer: true,
          notice: 'Tài khoản đã được tạm khóa và đăng xuất khỏi mọi thiết bị. Đăng nhập lại để tự mở khóa.',
        });
      } else {
        await AuthService.deleteAccount(dangerPassword, dangerConfirmText);
        logout({
          skipServer: true,
          notice: 'Tài khoản đã được đánh dấu xóa và đăng xuất khỏi mọi thiết bị. Liên hệ quản trị viên nếu cần khôi phục.',
        });
      }
    } catch (err) {
      if (alive.current) {
        setDangerError(readApiErrorMessage(
          err,
          dangerFlow === 'deactivate' ? 'Không tạm khóa được tài khoản.' : 'Không xóa được tài khoản.',
        ));
        setDangerBusy(false);
      }
    }
  }, [dangerConfirmText, dangerBusy, dangerFlow, dangerPassword, logout]);

  const name = self?.fullName ?? user?.fullName ?? '';
  const email = self?.email ?? user?.email ?? '';
  const phone = (self?.phone ?? '').trim();
  const emailVerified = !!self?.emailVerified;
  const passwordSet = self?.passwordSet !== false;
  const googleConnected = !!links.find(link => link.provider === 'GOOGLE')?.connected;
  const githubConnected = !!links.find(link => link.provider === 'GITHUB')?.connected;

  const security = useMemo(() => computeSecurityScore({
    emailVerified,
    phone,
    twoFactorEnabled: twoFa.enabled,
  }), [emailVerified, phone, twoFa.enabled]);
  const scorePending = selfLoading || twoFa.loading;
  const scoreTone = security.score >= 80 ? 'text-teal-600' : security.score >= 50 ? 'text-amber-600' : 'text-red-600';

  const tips = useMemo(() => buildSecurityTips({
    emailVerified,
    phone,
    twoFactorEnabled: twoFa.enabled,
    passwordSet,
    googleConnected,
    githubConnected,
    recruiterVisible: notify.recruiterVisible,
  }), [emailVerified, phone, twoFa.enabled, passwordSet, googleConnected, githubConnected, notify.recruiterVisible]);
  const tipsLoading = selfLoading || twoFa.loading || linksLoading || notifyLoading;

  const permissionMeta = PERMISSION_META[permission];

  const linkHandle = (provider: OauthProviderKey): string => {
    const link = links.find(item => item.provider === provider);
    if (!link?.connected) return '';
    if (provider === 'GITHUB') {
      const parts = [
        link.providerUsername ? `@${link.providerUsername}` : '',
        link.providerEmail ?? '',
      ].filter(Boolean);
      return parts.join(' • ') || 'Đã kết nối';
    }
    return link.providerEmail || 'Đã kết nối';
  };

  const busyProvider: OauthProviderKey | null = googleLinking
    ? 'GOOGLE'
    : githubLinking
      ? 'GITHUB'
      : unlinkBusy && unlinkTarget
        ? unlinkTarget
        : null;

  return (
    <div className="flex flex-col gap-space-xl">
      <CandidatePageHeader
        crumbs={[{ label: 'Trang chủ', to: '/dashboard' }, { label: 'Cài đặt tài khoản' }]}
        title="Cài đặt tài khoản & Tùy chọn bảo mật"
        subtitle="Quản lý thông tin đăng nhập, bảo mật 2 lớp (2FA), liên kết mạng xã hội và tùy chọn thông báo tuyển dụng tự động."
        status={
          <Pill tone="neutral" icon="schedule">
            {loadedAt
              ? `Thông tin đăng nhập tải lúc ${new Date(loadedAt).toLocaleTimeString('vi-VN', { hour: '2-digit', minute: '2-digit' })}`
              : selfLoading
                ? 'Đang tải thông tin đăng nhập...'
                : 'Chưa tải được thông tin đăng nhập'}
          </Pill>
        }
      />

      {/* 1. Khối tổng quan bảo mật + kênh nhận thông báo */}
      <div className="grid grid-cols-1 items-start gap-space-lg lg:grid-cols-12">
        <div className={`${CARD} relative flex flex-col gap-space-lg overflow-hidden p-space-lg md:flex-row md:items-center md:justify-between lg:col-span-8`}>
          <span className="pointer-events-none absolute -bottom-10 -right-10 h-44 w-44 rounded-full bg-primary/5" />
          <div className="flex w-full items-center gap-space-lg md:w-auto">
            <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
              <svg className="h-full w-full -rotate-90" viewBox="0 0 36 36">
                <path
                  className="text-surface-container-high"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="3.5"
                />
                <path
                  className={scoreTone}
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                  fill="none"
                  stroke="currentColor"
                  strokeDasharray={`${security.score}, 100`}
                  strokeLinecap="round"
                  strokeWidth="3.5"
                />
              </svg>
              <div className="absolute flex flex-col items-center">
                <span className="text-ds-headline-md font-bold leading-none text-slate-900">
                  {scorePending ? '…' : `${security.score}%`}
                </span>
                <span className={`mt-0.5 text-[10px] font-bold uppercase ${scoreTone}`}>
                  {scorePending ? 'Đang tải' : security.label}
                </span>
              </div>
            </div>
            <div className="flex min-w-0 flex-col gap-1">
              <div className="flex flex-wrap items-center gap-space-xs">
                <h2 className="text-ds-headline-sm text-slate-900">Mức độ an toàn tài khoản</h2>
                <span className={`${ICON} text-[20px] ${scoreTone}`}>verified_user</span>
              </div>
              <p className="text-ds-body-sm text-slate-600">
                Điểm được tính từ email đã xác thực (30), số điện thoại liên hệ (20) và xác thực
                2 yếu tố (50). {security.score >= 100
                  ? 'Tài khoản đang ở mức bảo vệ cao nhất.'
                  : 'Bổ sung các lớp còn thiếu để tăng mức bảo vệ.'}
              </p>
            </div>
          </div>
          <div className="grid w-full shrink-0 grid-cols-1 gap-2 sm:grid-cols-2 md:w-auto">
            <span className={`flex items-center gap-2 rounded-lg px-3 py-1.5 text-ds-label-md ${
              emailVerified ? 'bg-slate-50 text-slate-900' : 'bg-red-100/40 text-red-700'
            }`}>
              <span className={`${ICON} text-[18px] ${emailVerified ? 'text-teal-600' : 'text-error'}`}>
                {emailVerified ? 'check_circle' : 'error'}
              </span>
              {emailVerified ? 'Đã xác thực email' : 'Chưa xác thực email'}
            </span>
            <span className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-ds-label-md text-slate-900">
              <span className={`${ICON} text-[18px] ${phone ? 'text-teal-600' : 'text-slate-400'}`}>
                {phone ? 'check_circle' : 'hourglass_top'}
              </span>
              {phone ? 'Đã có số điện thoại' : 'Chưa có số điện thoại'}
            </span>
            {twoFa.loading ? (
              <span className="flex items-center gap-2 rounded-lg bg-slate-50 px-3 py-1.5 text-ds-label-md text-slate-900">
                <span className={`${ICON} text-[18px] text-slate-400`}>hourglass_top</span>
                Đang kiểm tra 2FA
              </span>
            ) : twoFa.enabled ? (
              <span className="flex items-center gap-2 rounded-lg bg-teal-100/40 px-3 py-1.5 text-ds-label-md text-teal-700">
                <span className={`${ICON} text-[18px] text-teal-600`}>check_circle</span>
                Đã bật 2FA
              </span>
            ) : (
              <span className="flex items-center gap-2 rounded-lg bg-red-100/40 px-3 py-1.5 text-ds-label-md text-red-700">
                <span className={`${ICON} text-[18px] text-error`}>error</span>
                Chưa bật 2FA
              </span>
            )}
          </div>
        </div>

        <div className={`${CARD} flex flex-col justify-between p-space-lg lg:col-span-4`}>
          <div className="flex items-center justify-between">
            <span className="text-ds-label-sm font-bold uppercase tracking-wider text-slate-600">
              Kênh nhận thông báo
            </span>
            <span className="rounded-lg bg-teal-100/40 p-1 text-teal-700">
              <span className={`${ICON} text-[18px]`}>notifications_active</span>
            </span>
          </div>
          <div className="mt-3">
            <span className="block break-all text-ds-headline-sm text-slate-900">{email || 'Chưa có email'}</span>
            <p className="mt-1 text-ds-body-sm text-slate-600">{permissionMeta.hint}</p>
          </div>
          <div className="mt-4 flex items-center justify-between gap-2 border-t border-surface-container-high pt-3">
            <span className={`flex items-center gap-1.5 text-ds-label-sm font-semibold ${permissionMeta.tone}`}>
              <span className={`${ICON} text-[16px]`}>
                {permission === 'granted' ? 'check_circle' : permission === 'denied' ? 'block' : 'info'}
              </span>
              {permissionMeta.label}
            </span>
            <a href="#notification-section" className="flex shrink-0 items-center text-ds-label-md text-primary hover:underline">
              Tùy chỉnh <span className={`${ICON} text-[16px]`}>arrow_forward</span>
            </a>
          </div>
        </div>
      </div>

      {/* 2. Cột chính: thông tin đăng nhập, bảo mật nâng cao, khu vực nguy hiểm */}
      <div className="grid grid-cols-1 items-start gap-space-lg lg:grid-cols-12">
        <div className="flex flex-col gap-space-lg lg:col-span-7">
          <SectionCard
            icon="person_outline"
            iconClass="bg-primary-fixed text-on-primary-fixed"
            title="Thông tin đăng nhập & Tài khoản"
            description="Địa chỉ liên hệ chính thức dùng cho tài khoản và phỏng vấn"
            extra={selfLoading
              ? <Pill tone="neutral" icon="schedule">Đang tải</Pill>
              : self
                ? emailVerified
                  ? <Pill tone="success" icon="verified">Đã xác minh</Pill>
                  : <Pill tone="danger" icon="error">Chưa xác minh</Pill>
                : <Pill tone="neutral">Chưa tải</Pill>}
          >
            {selfLoading ? (
              <LoadingBlock label="Đang tải thông tin tài khoản..." />
            ) : (
              <>
                {selfError && (
                  <Message kind="error">
                    {selfError}
                    <button type="button" onClick={() => void loadSelf()} className={adminButton('ghost', 'h-8')}>
                      Thử lại
                    </button>
                  </Message>
                )}
                <div className="grid grid-cols-1 gap-space-md sm:grid-cols-2">
                  <ReadonlyCell label="Địa chỉ Email" value={email || '—'} verified={emailVerified} />
                  <ReadonlyCell
                    label="Số điện thoại liên hệ"
                    value={phone || 'Chưa cập nhật'}
                    pending={!phone}
                  />
                </div>
                {!phone && (
                  <p className="m-0 flex items-start gap-1 text-ds-body-sm text-slate-600">
                    <span className={`${ICON} shrink-0 text-[14px]`}>info</span>
                    Số điện thoại do quản trị viên cập nhật khi lập hồ sơ; màn này chỉ hiển thị.
                  </p>
                )}
                {self && !passwordSet && (
                  <p className="m-0 flex items-start gap-1 rounded-lg bg-amber-50 px-3 py-2 text-ds-body-sm text-amber-800">
                    <span className={`${ICON} shrink-0 text-[16px]`}>info</span>
                    Tài khoản này chưa có mật khẩu riêng. Hãy dùng mục “Mật khẩu tài khoản” bên dưới để đặt mật khẩu.
                  </p>
                )}

                {/* Ảnh đại diện */}
                <div className={`flex flex-wrap items-center justify-between gap-space-md rounded-lg p-3 ${SOFT}`}>
                  <div className="flex items-center gap-3">
                    <div className="relative h-16 w-16 shrink-0">
                      {avatarUrl ? (
                        <img src={avatarUrl} alt={name || 'Ảnh đại diện'} className="h-full w-full rounded-full object-cover ring-4 ring-primary-fixed" />
                      ) : (
                        <div className="flex h-full w-full items-center justify-center rounded-full bg-primary-fixed-dim text-ds-headline-md font-bold text-primary ring-4 ring-primary-fixed">
                          {initialsOf(name)}
                        </div>
                      )}
                    </div>
                    <div className="flex flex-col">
                      <span className="text-ds-label-lg font-semibold text-slate-900">Ảnh đại diện</span>
                      <span className="text-ds-body-sm text-slate-600">PNG, JPG hoặc WEBP, tối đa 2MB.</span>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <input ref={avatarInput} type="file" accept={AVATAR_TYPES.join(',')} className="hidden" onChange={onAvatarPick} />
                    <button
                      type="button"
                      disabled={avatarBusy}
                      onClick={() => avatarInput.current?.click()}
                      className={adminButton('primary', 'h-9')}
                    >
                      <span className={`${ICON} text-[18px]`}>{avatarBusy ? 'progress_activity' : 'upload'}</span>
                      {avatarUrl ? 'Đổi ảnh' : 'Chọn ảnh'}
                    </button>
                    {avatarUrl && (
                      <button type="button" disabled={avatarBusy} onClick={removeAvatar} className={adminButton('ghost', 'h-9')}>
                        Xóa ảnh
                      </button>
                    )}
                  </div>
                </div>
                {avatarMsg && <Message kind={avatarMsg.kind}>{avatarMsg.text}</Message>}

                <PasswordResetAction email={email} />
              </>
            )}
          </SectionCard>

          <SectionCard
            icon="security"
            iconClass="bg-teal-100/40 text-teal-700"
            title="Bảo mật nâng cao & 2FA"
            description="Bảo vệ tài khoản bằng lớp phòng thủ hai lớp và giám sát thiết bị"
          >
            <div className={`flex flex-col gap-space-md rounded-xl p-space-md ${SOFT} sm:flex-row sm:items-center sm:justify-between`}>
              <div className="flex items-start gap-space-md">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-primary shadow-sm">
                  <span className={`${ICON} text-[24px]`}>phonelink_lock</span>
                </span>
                <div className="flex flex-col">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="text-ds-label-lg font-semibold text-slate-900">Xác thực 2 yếu tố (2FA)</span>
                    {twoFa.loading ? (
                      <Pill tone="neutral">Đang kiểm tra...</Pill>
                    ) : twoFa.enabled ? (
                      <Pill tone="success">Đang bật</Pill>
                    ) : (
                      <Pill tone="danger">Đang tắt</Pill>
                    )}
                  </span>
                  <p className="mt-0.5 max-w-md text-ds-body-sm text-slate-600">
                    Yêu cầu mã 6 chữ số từ ứng dụng xác thực (Google Authenticator / Authy) mỗi khi
                    đăng nhập. Mất thiết bị thì dùng mã dự phòng.
                  </p>
                </div>
              </div>
              {twoFa.enabled ? (
                <button
                  type="button"
                  disabled={twoFa.loading || twoFaBusy}
                  onClick={() => { setTwoFaFlow('disable'); setTwoFaCode(''); setTwoFaMsg(null); }}
                  className={`${adminButton('ghost', 'h-10 shrink-0')} disabled:cursor-not-allowed disabled:opacity-60`}
                >
                  <span className={`${ICON} text-[18px]`}>phonelink_erase</span>
                  Tắt 2FA
                </button>
              ) : (
                <button
                  type="button"
                  disabled={twoFa.loading || twoFaBusy}
                  onClick={() => void openTwoFaSetup()}
                  className={`${adminButton('primary', 'h-10 shrink-0')} disabled:cursor-not-allowed disabled:opacity-60`}
                >
                  <span className={`${ICON} text-[18px]`}>add_moderator</span>
                  Kích hoạt 2FA
                </button>
              )}
            </div>

            {twoFa.error && (
              <Message kind="error">
                {twoFa.error}
                <button type="button" onClick={() => void loadTwoFa()} className={adminButton('ghost', 'h-8')}>
                  Thử lại
                </button>
              </Message>
            )}
            {twoFaMsg?.kind === 'success' && <Message kind="success">{twoFaMsg.text}</Message>}

            <div className="mt-space-xs flex flex-col gap-space-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="flex items-center gap-2 text-[15px] font-semibold text-slate-900">
                  <span className={`${ICON} text-[18px] text-slate-600`}>devices</span>
                  Quản lý phiên đăng nhập (Active Sessions)
                </h4>
                <span className="text-ds-label-sm text-slate-600">
                  {sessionsLoading ? 'Đang tải...' : `${sessions.length} thiết bị kết nối`}
                </span>
              </div>

              {sessionsError && (
                <Message kind="error">
                  {sessionsError}
                  <button type="button" onClick={() => void loadSessions()} className={adminButton('ghost', 'h-8')}>
                    Thử lại
                  </button>
                </Message>
              )}

              {sessionsLoading ? (
                <LoadingBlock label="Đang tải danh sách thiết bị..." />
              ) : sessions.length === 0 ? (
                <p className="m-0 rounded-lg bg-slate-50 p-3 text-ds-body-sm text-slate-600">
                  Chưa ghi nhận thiết bị nào đang đăng nhập.
                </p>
              ) : (
                <div className="flex flex-col gap-2">
                  {sessions.map(s => {
                    const label = s.deviceLabel?.trim() || 'Thiết bị khác';
                    return (
                      <div key={s.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-slate-50 p-3 transition-colors hover:bg-slate-100">
                        <div className="flex min-w-0 items-center gap-3">
                          <span className={`${ICON} text-[26px] ${s.current ? 'text-primary' : 'text-slate-600'}`}>
                            {deviceIconOf(label)}
                          </span>
                          <div className="min-w-0 flex flex-col">
                            <span className="flex flex-wrap items-center gap-2">
                              <span className="text-ds-label-md font-semibold text-slate-900">{label}</span>
                              {s.current ? (
                                <span className="rounded-full bg-teal-100 px-2 py-0.5 text-ds-label-sm font-medium text-teal-700">
                                  Phiên hiện tại
                                </span>
                              ) : (
                                <span className="text-ds-body-sm text-slate-400">
                                  {s.lastSeenAt ? `Hoạt động ${timeAgo(s.lastSeenAt)}` : `Tạo ${timeAgo(s.createdAt)}`}
                                </span>
                              )}
                            </span>
                            <span className="truncate text-ds-body-sm text-slate-600">
                              {s.ipAddress ? `IP: ${s.ipAddress}` : 'Không ghi nhận địa chỉ IP'}
                              {s.expiresAt ? ` • Hết hạn ${timeAgo(s.expiresAt)}` : ''}
                            </span>
                          </div>
                        </div>
                        {s.current ? (
                          <button
                            type="button"
                            onClick={endThisSession}
                            disabled={busyId === 'this'}
                            className={`${adminButton('ghost', 'h-9')} text-error`}
                          >
                            <span className={`${ICON} text-[16px]`}>logout</span>
                            Kết thúc phiên này
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => void revokeOne(s.id)}
                            disabled={busyId === s.id}
                            className={`${adminButton('ghost', 'h-9')} text-error hover:bg-red-100/40`}
                          >
                            Đăng xuất
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              <div className="flex items-center justify-between gap-2 pt-2">
                <span className="text-ds-body-sm text-slate-600">
                  Thu hồi sẽ buộc thiết bị đó đăng nhập lại ngay.
                </span>
                <button
                  type="button"
                  onClick={revokeOthers}
                  disabled={busyId === 'all' || otherSessions.length === 0}
                  className={adminButton('ghost', 'h-9')}
                >
                  <span className={`${ICON} text-[16px] text-error`}>logout</span>
                  {busyId === 'all' ? 'Đang thu hồi...' : 'Đăng xuất khỏi tất cả thiết bị khác'}
                </button>
              </div>
            </div>
          </SectionCard>

          <section className="flex flex-col gap-space-md rounded-xl bg-red-100/20 p-space-lg shadow-sm">
            <header className="flex flex-wrap items-center gap-space-sm border-b border-error-container/50 pb-space-sm">
              <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-red-100 text-red-700">
                <span className={`${ICON} text-[20px]`}>warning</span>
              </span>
              <div className="flex flex-col">
                <h3 className="text-ds-headline-sm text-error">Khu vực nguy hiểm (Danger Zone)</h3>
                <p className="text-ds-body-sm text-slate-600">
                  Các thao tác cần xác nhận mật khẩu và sẽ thu hồi phiên đăng nhập của bạn.
                </p>
              </div>
            </header>
            {!selfLoading && self && !passwordSet && (
              <p className="m-0 flex items-start gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-ds-body-sm text-amber-800">
                <span className={`${ICON} shrink-0 text-[16px]`}>info</span>
                Tài khoản chưa có mật khẩu riêng. Hãy đặt mật khẩu qua mục “Mật khẩu tài khoản” phía trên
                trước khi tạm khóa hoặc xóa tài khoản.
              </p>
            )}
            <div className="flex flex-col gap-space-md">
              <div className="flex flex-col gap-space-sm rounded-lg bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-col">
                  <span className="text-ds-label-lg font-semibold text-slate-900">Tạm khóa tài khoản</span>
                  <span className="text-ds-body-sm text-slate-600">
                    Thu hồi mọi phiên đăng nhập và đánh dấu tài khoản đang tạm khóa. Đăng nhập lại
                    thành công sẽ tự động mở khóa mà không cần thao tác thêm.
                  </span>
                </div>
                <button
                  type="button"
                  disabled={selfLoading || !passwordSet}
                  onClick={() => openDanger('deactivate')}
                  className={`${adminButton('ghost', 'h-9 shrink-0')} disabled:cursor-not-allowed disabled:opacity-60`}
                >
                  Tạm khóa
                </button>
              </div>
              <div className="flex flex-col gap-space-sm rounded-lg bg-white p-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="flex flex-col">
                  <span className="text-ds-label-lg font-semibold text-error">
                    Yêu cầu xóa tài khoản
                  </span>
                  <span className="text-ds-body-sm text-slate-600">
                    Tài khoản sẽ bị đánh dấu xóa, thu hồi mọi phiên đăng nhập và bạn bị đăng xuất.
                    Quản trị viên có thể khôi phục tài khoản khi cần.
                  </span>
                </div>
                <button
                  type="button"
                  disabled={selfLoading || !passwordSet}
                  onClick={() => openDanger('delete')}
                  className={`${adminButton('danger', 'h-9 shrink-0')} disabled:cursor-not-allowed disabled:opacity-60`}
                >
                  <span className={`${ICON} text-[16px]`}>delete_forever</span>
                  Yêu cầu xóa tài khoản
                </button>
              </div>
            </div>
          </section>
        </div>

        {/* 3. Cột phụ: tài khoản liên kết, thông báo, mẹo AI */}
        <div className="flex flex-col gap-space-lg lg:col-span-5">
          <SectionCard
            icon="hub"
            iconClass="bg-tertiary-fixed text-on-tertiary-fixed"
            title="Tài khoản liên kết"
            description="Đăng nhập nhanh qua các dịch vụ bên thứ ba"
          >
            <div className="flex flex-col gap-space-sm">
              {linksError && (
                <Message kind="error">
                  {linksError}
                  <button type="button" onClick={() => void loadLinks()} className={adminButton('ghost', 'h-8')}>
                    Thử lại
                  </button>
                </Message>
              )}
              {linksLoading ? (
                <LoadingBlock label="Đang tải tài khoản liên kết..." />
              ) : (
                <>
                  <ConnectedRow
                    name="Google"
                    handle={linkHandle('GOOGLE')}
                    connected={googleConnected}
                    busy={busyProvider === 'GOOGLE'}
                    disabled={linksLoading}
                    onAction={() => {
                      if (googleConnected) {
                        setUnlinkTarget('GOOGLE');
                        setUnlinkError('');
                      } else {
                        void openGoogleConnect();
                      }
                    }}
                    logo={<GoogleLogo />}
                  />
                  <ConnectedRow
                    name="GitHub"
                    handle={linkHandle('GITHUB')}
                    connected={githubConnected}
                    busy={busyProvider === 'GITHUB'}
                    disabled={linksLoading}
                    onAction={() => {
                      if (githubConnected) {
                        setUnlinkTarget('GITHUB');
                        setUnlinkError('');
                      } else {
                        void startGithubLink();
                      }
                    }}
                    logo={<GithubLogo />}
                  />
                </>
              )}
              {linksMsg && <Message kind={linksMsg.kind}>{linksMsg.text}</Message>}
              <p className="m-0 text-ds-body-sm text-slate-600">
                Sau khi hủy liên kết, đăng nhập bằng nhà cung cấp đó sẽ bị tạm chặn cho đến khi bạn
                kết nối lại tại đây. Hãy đảm bảo tài khoản còn mật khẩu hoặc phương thức đăng nhập khác.
              </p>
            </div>
          </SectionCard>

          <SectionCard
            icon="tune"
            iconClass="bg-primary-fixed text-on-primary-fixed"
            title="Cài đặt thông báo & Việc làm"
            description="Tối ưu kênh cập nhật và quyền hiển thị hồ sơ cá nhân"
          >
            <div id="notification-section" className="flex flex-col gap-space-md">
              {notifyLoadError && (
                <Message kind="error">
                  {notifyLoadError}
                  <button type="button" onClick={() => void loadNotificationPreferences()} className={adminButton('ghost', 'h-8')}>
                    Thử lại
                  </button>
                </Message>
              )}
              {notifyLoading ? (
                <LoadingBlock label="Đang tải cài đặt thông báo..." />
              ) : (
                <div className="flex flex-col gap-space-md">
                  <ToggleRow
                    title="Thông báo việc làm phù hợp (AI Match)"
                    badge="AI"
                    description="Gửi thông báo khi hệ thống tìm thấy việc làm phù hợp với hồ sơ của bạn."
                    checked={notify.aiMatch}
                    disabled={notifySaving}
                    onChange={(value) => {
                      setNotify(prev => ({ ...prev, aiMatch: value }));
                      setNotifyMsg(null);
                    }}
                  />
                  <span className="h-px bg-slate-200" />
                  <ToggleRow
                    title="Bản tin xu hướng tuyển dụng hàng tuần"
                    description="Tổng hợp xu hướng tuyển dụng, kỹ năng đáng chú ý và mẹo phỏng vấn theo ngành."
                    checked={notify.newsletter}
                    disabled={notifySaving}
                    onChange={(value) => {
                      setNotify(prev => ({ ...prev, newsletter: value }));
                      setNotifyMsg(null);
                    }}
                  />
                  <span className="h-px bg-slate-200" />
                  <ToggleRow
                    soft
                    icon="visibility"
                    title="Cho phép nhà tuyển dụng tìm thấy hồ sơ của tôi"
                    description="Hiển thị hồ sơ năng lực và thông tin ứng viên của bạn cho nhà tuyển dụng."
                    checked={notify.recruiterVisible}
                    disabled={notifySaving}
                    onChange={(value) => {
                      setNotify(prev => ({ ...prev, recruiterVisible: value }));
                      setNotifyMsg(null);
                    }}
                  />
                </div>
              )}
              {notifyMsg && <Message kind={notifyMsg.kind}>{notifyMsg.text}</Message>}
              <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                <span className="text-ds-body-sm text-slate-600">
                  {notifyLoading
                    ? 'Đang tải cài đặt...'
                    : notifySaving
                      ? 'Đang lưu lên máy chủ...'
                      : notifyDirty
                        ? 'Có thay đổi chưa lưu.'
                        : notifyLoadError
                          ? 'Chưa tải được cài đặt.'
                          : 'Cài đặt đã được lưu trên máy chủ.'}
                </span>
                <button
                  type="button"
                  onClick={() => void saveNotify()}
                  disabled={notifyLoading || notifySaving || !notifyDirty}
                  className={`${adminButton('primary', 'h-10')} disabled:cursor-not-allowed disabled:opacity-60`}
                >
                  <span className={`${ICON} text-[18px]`}>{notifySaving ? 'progress_activity' : 'done_all'}</span>
                  {notifySaving ? 'Đang lưu...' : 'Lưu cài đặt thông báo'}
                </button>
              </div>
            </div>
          </SectionCard>

          <div className="flex items-start gap-space-md rounded-xl bg-gradient-to-br from-primary-container/10 via-surface-container-low to-secondary-container/10 p-space-lg shadow-sm">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-on-primary shadow-sm">
              <span className={`${ICON} text-[22px]`}>smart_toy</span>
            </span>
            <div className="flex min-w-0 flex-col gap-1">
              <span className="text-ds-label-lg font-bold text-slate-900">Mẹo từ trợ lý AI</span>
              {tipsLoading ? (
                <div className="py-1">
                  <LoadingBlock label="Đang tổng hợp gợi ý..." />
                </div>
              ) : tips.length > 0 ? (
                <ul className="m-0 mt-1 flex list-none flex-col gap-2 p-0">
                  {tips.map((tip) => (
                    <li key={tip.icon + tip.text} className="flex items-start gap-2 text-ds-body-sm leading-relaxed text-slate-600">
                      <span className={`${ICON} mt-0.5 shrink-0 text-[18px] text-primary`}>{tip.icon}</span>
                      <span>{tip.text}</span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-ds-body-sm leading-relaxed text-slate-600">
                  Tài khoản đã có đủ các lớp bảo vệ cơ bản. Hãy xem lại thiết bị đăng nhập định kỳ và
                  chỉ kết nối các dịch vụ bạn tin dùng.
                </p>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Modal kết nối Google */}
      {googleModalOpen && (
        <ModalBackdrop onClose={() => {
          if (googleLinking) return;
          setGoogleModalOpen(false);
          setGoogleModalError('');
        }}>
          <div className="flex max-h-[90vh] w-full max-w-md flex-col gap-space-md overflow-y-auto rounded-xl bg-surface p-space-lg shadow-xl">
            <header className="flex items-start justify-between gap-2">
              <div className="flex flex-col gap-1">
                <h3 className="m-0 text-ds-headline-sm font-bold text-slate-900">Kết nối tài khoản Google</h3>
                <p className="m-0 text-ds-body-sm text-slate-600">
                  Chọn tài khoản Google bạn muốn liên kết. Sau khi kết nối, bạn có thể đăng nhập nhanh
                  bằng Google và vẫn đăng nhập được bằng mật khẩu hiện tại.
                </p>
              </div>
              <button
                type="button"
                disabled={googleLinking}
                onClick={() => { setGoogleModalOpen(false); setGoogleModalError(''); }}
                aria-label="Đóng"
                className="border-0 bg-transparent p-0 text-slate-600 hover:text-slate-900 disabled:opacity-50"
              >
                <span className={`${ICON} text-[22px]`}>close</span>
              </button>
            </header>
            {googleLinking ? (
              <LoadingBlock label="Đang liên kết tài khoản Google..." />
            ) : (
              <>
                {googleModalError && <Message kind="error">{googleModalError}</Message>}
                <GoogleSignInButton
                  clientId={googleClientId}
                  label="Tiếp tục với Google"
                  onCredential={(credential) => { void handleGoogleCredential(credential); }}
                  onUnavailable={() => setGoogleModalError(
                    'Đăng nhập với Google hiện không khả dụng. Vui lòng thử lại sau.',
                  )}
                />
                <p className="m-0 text-ds-body-sm text-slate-600">
                  Nếu tài khoản Google đã được liên kết với người dùng khác, hệ thống sẽ từ chối để
                  tránh gộp nhầm tài khoản.
                </p>
              </>
            )}
            <div className="flex w-full items-center gap-2">
              <button
                type="button"
                disabled={googleLinking}
                onClick={() => { setGoogleModalOpen(false); setGoogleModalError(''); }}
                className={`${modalCancelClass} w-full`}
              >
                Đóng
              </button>
            </div>
          </div>
        </ModalBackdrop>
      )}

      {/* Modal hủy liên kết OAuth */}
      {unlinkTarget && (
        <ModalBackdrop onClose={() => {
          if (unlinkBusy) return;
          setUnlinkTarget(null);
          setUnlinkError('');
        }}>
          <div className="flex max-h-[90vh] w-full max-w-md flex-col gap-space-md overflow-y-auto rounded-xl bg-surface p-space-lg shadow-xl">
            <header className="flex flex-col gap-1">
              <h3 className="m-0 text-ds-headline-sm font-bold text-slate-900">
                Hủy liên kết {OAUTH_PROVIDER_LABEL[unlinkTarget]}?
              </h3>
              <p className="m-0 text-ds-body-sm text-slate-600">
                Sau khi hủy, bạn không thể đăng nhập bằng {OAUTH_PROVIDER_LABEL[unlinkTarget]} cho tới khi
                kết nối lại tại màn này. Hãy chắc chắn bạn còn mật khẩu hoặc phương thức đăng nhập khác.
              </p>
            </header>
            {unlinkError && <Message kind="error">{unlinkError}</Message>}
            <div className="flex w-full items-center gap-2">
              <button
                type="button"
                disabled={unlinkBusy}
                onClick={() => { setUnlinkTarget(null); setUnlinkError(''); }}
                className={`${modalCancelClass} flex-1`}
              >
                Giữ liên kết
              </button>
              <button
                type="button"
                disabled={unlinkBusy}
                onClick={() => void confirmUnlink()}
                className={`${modalDangerClass} flex-1`}
              >
                {unlinkBusy ? 'Đang hủy...' : 'Hủy liên kết'}
              </button>
            </div>
          </div>
        </ModalBackdrop>
      )}

      {/* Modal xác nhận tạm khóa / xóa tài khoản */}
      {dangerFlow && (
        <ModalBackdrop onClose={closeDanger}>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submitDanger();
            }}
            className="flex max-h-[90vh] w-full max-w-md flex-col gap-space-md overflow-y-auto rounded-xl bg-surface p-space-lg shadow-xl"
          >
            <header className="flex flex-col gap-1">
              <h3 className="m-0 text-ds-headline-sm font-bold text-slate-900">
                {dangerFlow === 'deactivate' ? 'Xác nhận tạm khóa tài khoản' : 'Xác nhận xóa tài khoản'}
              </h3>
              <p className="m-0 text-ds-body-sm text-slate-600">
                {dangerFlow === 'deactivate'
                  ? 'Nhập mật khẩu hiện tại để xác nhận. Hệ thống sẽ đánh dấu tài khoản tạm khóa, thu hồi mọi phiên đăng nhập và đăng xuất bạn. Đăng nhập lại thành công sẽ tự mở khóa.'
                  : 'Nhập mật khẩu hiện tại và gõ đúng XOA. Hệ thống sẽ đánh dấu tài khoản đã xóa, thu hồi mọi phiên đăng nhập và đăng xuất bạn. Quản trị viên có thể khôi phục tài khoản khi cần.'}
              </p>
            </header>
            <div className="flex flex-col gap-1.5">
              <label htmlFor="danger-password" className="text-ds-label-md font-semibold text-slate-900">
                Mật khẩu xác nhận
              </label>
              <input
                id="danger-password"
                type="password"
                autoComplete="current-password"
                value={dangerPassword}
                onChange={(e) => setDangerPassword(e.target.value)}
                placeholder="Nhập mật khẩu hiện tại"
                className={adminInputClass}
              />
            </div>
            {dangerFlow === 'delete' && (
              <div className="flex flex-col gap-1.5">
                <label htmlFor="danger-confirm" className="text-ds-label-md font-semibold text-slate-900">
                  Nhập chính xác <code className="rounded bg-slate-100 px-1 py-0.5 text-error">XOA</code> để xác nhận
                </label>
                <input
                  id="danger-confirm"
                  type="text"
                  autoComplete="off"
                  value={dangerConfirmText}
                  onChange={(e) => setDangerConfirmText(e.target.value)}
                  placeholder="XOA"
                  className={adminInputClass}
                />
                <span className="text-ds-body-sm text-slate-600">Chữ in hoa, đúng 3 ký tự XOA.</span>
              </div>
            )}
            {dangerError && <Message kind="error">{dangerError}</Message>}
            <div className="flex w-full items-center gap-2">
              <button
                type="button"
                disabled={dangerBusy}
                onClick={closeDanger}
                className={`${modalCancelClass} flex-1`}
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={dangerBusy || !dangerPassword || (dangerFlow === 'delete' && dangerConfirmText !== 'XOA')}
                className={`${modalDangerClass} flex-1`}
              >
                {dangerBusy
                  ? 'Đang xử lý...'
                  : dangerFlow === 'deactivate'
                    ? 'Tạm khóa tài khoản'
                    : 'Xóa tài khoản'}
              </button>
            </div>
          </form>
        </ModalBackdrop>
      )}

      {/* Modal bật 2FA: QR + secret + OTP */}
      {twoFaFlow === 'setup' && (
        <ModalBackdrop onClose={closeTwoFa}>
          <div className="flex max-h-[90vh] w-full max-w-md flex-col overflow-y-auto rounded-xl bg-surface p-space-lg shadow-xl">
            <header className="flex items-start justify-between gap-2">
              <div className="flex flex-col gap-1">
                <h3 className="m-0 text-ds-headline-sm font-bold text-slate-900">Bật xác thực 2 yếu tố</h3>
                <p className="m-0 text-ds-body-sm text-slate-600">
                  Quét mã QR bằng ứng dụng xác thực, rồi nhập mã 6 chữ số để hoàn tất.
                </p>
              </div>
              <button
                type="button"
                onClick={closeTwoFa}
                aria-label="Đóng"
                className="border-0 bg-transparent p-0 text-slate-600 hover:text-slate-900"
              >
                <span className={`${ICON} text-[22px]`}>close</span>
              </button>
            </header>

            {twoFaBusy && !setupInfo ? (
              <div className="py-space-lg">
                <LoadingBlock label="Đang tạo mã QR..." />
              </div>
            ) : (
              <div className="mt-space-md flex flex-col items-center gap-space-md">
                {twoFaMsg && <Message kind="error">{twoFaMsg.text}</Message>}
                {setupInfo && (
                  <>
                    <div className="rounded-xl bg-white p-3 shadow-sm">
                      <QRCodeSVG value={setupInfo.otpauthUri} size={176} />
                    </div>
                    <div className="flex w-full flex-col items-center gap-1 rounded-lg bg-slate-50 p-3 text-center">
                      <span className="text-ds-label-sm text-slate-600">Không quét được? Nhập thủ công chuỗi bí mật:</span>
                      <code className="break-all text-ds-label-md font-semibold tracking-wider text-slate-900">
                        {groupSecret(setupInfo.secret)}
                      </code>
                      <span className="text-ds-body-sm text-slate-400">
                        {setupInfo.accountName} • {setupInfo.issuer}
                      </span>
                    </div>
                    <div className="flex w-full flex-col gap-1.5">
                      <label className="text-ds-label-md text-slate-900">Mã xác thực</label>
                      <input
                        value={twoFaCode}
                        onChange={e => setTwoFaCode(e.target.value.replace(/[^0-9]/g, '').slice(0, 6))}
                        placeholder="Nhập mã 6 chữ số"
                        inputMode="numeric"
                        maxLength={6}
                        autoComplete="one-time-code"
                        className={`${adminInputClass} text-center text-ds-headline-sm tracking-[0.5em]`}
                      />
                    </div>
                    <div className="flex w-full items-center gap-2">
                      <button type="button" onClick={closeTwoFa} className={`${modalCancelClass} flex-1`}>
                        Hủy
                      </button>
                      <button
                        type="button"
                        onClick={() => void submitEnableTwoFa()}
                        disabled={twoFaBusy || twoFaCode.length !== 6}
                        className={`${modalPrimaryClass} flex-1`}
                      >
                        {twoFaBusy ? 'Đang xác nhận...' : 'Xác nhận & bật 2FA'}
                      </button>
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </ModalBackdrop>
      )}

      {/* Modal mã dự phòng — hiện đúng một lần sau khi bật */}
      {twoFaFlow === 'codes' && (
        <ModalBackdrop onClose={closeTwoFa}>
          <div className="flex max-h-[90vh] w-full max-w-md flex-col gap-space-md overflow-y-auto rounded-xl bg-surface p-space-lg shadow-xl">
            <header className="flex flex-col gap-1">
              <h3 className="m-0 text-ds-headline-sm font-bold text-slate-900">Đã bật xác thực 2 yếu tố</h3>
              <p className="m-0 text-ds-body-sm text-slate-600">
                Lưu các mã dự phòng bên dưới — chúng chỉ hiển thị một lần này. Mỗi mã dùng được một
                lần khi mất thiết bị xác thực.
              </p>
            </header>
            <ul className="m-0 grid list-none grid-cols-2 gap-2 p-0">
              {recoveryCodes.map(code => (
                <li
                  key={code}
                  className="rounded-lg bg-slate-50 px-2 py-1.5 text-center font-mono text-ds-label-md text-slate-900"
                >
                  {code}
                </li>
              ))}
            </ul>
            <div className="flex w-full items-center gap-2">
              <button
                type="button"
                onClick={() => void navigator.clipboard?.writeText(recoveryCodes.join('\n'))}
                className={`${modalCancelClass} flex-1`}
              >
                <span className={`${ICON} text-[16px]`}>content_copy</span>
                Sao chép tất cả
              </button>
              <button type="button" onClick={closeTwoFa} className={`${modalPrimaryClass} flex-1`}>
                Đã lưu, đóng
              </button>
            </div>
          </div>
        </ModalBackdrop>
      )}

      {/* Modal tắt 2FA: OTP hiện tại hoặc recovery code */}
      {twoFaFlow === 'disable' && (
        <ModalBackdrop onClose={closeTwoFa}>
          <div className="flex w-full max-w-md flex-col gap-space-md rounded-xl bg-surface p-space-lg shadow-xl">
            <header className="flex flex-col gap-1">
              <h3 className="m-0 text-ds-headline-sm font-bold text-slate-900">Tắt xác thực 2 yếu tố</h3>
              <p className="m-0 text-ds-body-sm text-slate-600">
                Nhập mã 6 chữ số từ ứng dụng xác thực hoặc một mã dự phòng (dạng XXXXX-XXXXX) để
                xác nhận bạn đang giữ thiết bị.
              </p>
            </header>
            {twoFaMsg && <Message kind="error">{twoFaMsg.text}</Message>}
            <div className="flex flex-col gap-1.5">
              <label className="text-ds-label-md text-slate-900">Mã xác thực / Mã dự phòng</label>
              <input
                value={twoFaCode}
                onChange={e => setTwoFaCode(e.target.value.replace(/[^0-9A-Za-z-]/g, '').slice(0, 11))}
                placeholder="123456 hoặc XXXXX-XXXXX"
                autoComplete="off"
                className={`${adminInputClass} text-center text-ds-headline-sm tracking-[0.2em]`}
              />
            </div>
            <div className="flex w-full items-center gap-2">
              <button type="button" onClick={closeTwoFa} className={`${modalCancelClass} flex-1`}>
                Hủy
              </button>
              <button
                type="button"
                onClick={() => void submitDisableTwoFa()}
                disabled={twoFaBusy || !TWO_FA_CODE.test(twoFaCode.trim())}
                className={`${modalPrimaryClass} flex-1`}
              >
                {twoFaBusy ? 'Đang tắt...' : 'Tắt 2FA'}
              </button>
            </div>
          </div>
        </ModalBackdrop>
      )}
    </div>
  );
};

export default CandidateAccountPage;
