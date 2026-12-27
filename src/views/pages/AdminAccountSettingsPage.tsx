/** Account settings with email-based password reset. */
import React, { useCallback, useEffect, useRef, useState } from 'react';
import AdminService from '../../services/admin.service';
import AuthService from '../../services/auth.service';
import PasswordResetAction from '../components/PasswordResetAction';
import { useAuth } from '../../context/AuthContext';
import { Role, UserDetail } from '../../models/User.model';
import { UserSessionInfo } from '../../models/Api.model';
import {
  ErrorBlock, ICON, LoadingBlock, STATUS_VN, adminButton, adminInputClass,
  errorText, fmtServer, initialsOf, timeAgo,
} from '../components/adminKit';


/** Giống rule BE (UserServiceImpl.MAX_AVATAR_BYTES) — chặn trước ở trình duyệt để không gửi vô ích. */
const AVATAR_MAX_BYTES = 2 * 1024 * 1024;
const AVATAR_TYPES = ['image/png', 'image/jpeg', 'image/webp'];

const readFileAsDataUrl = (file: File) => new Promise<string>((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result ?? ''));
  reader.onerror = () => reject(new Error('Không đọc được tệp ảnh'));
  reader.readAsDataURL(file);
});

const fmtMb = (bytes: number) => `${(bytes / (1024 * 1024)).toFixed(1)} MB`;

/** BE chỉ mô tả trình duyệt + hệ điều hành (không có geo-IP): thiết bị di động dùng icon khác. */
const deviceIconOf = (label: string) => (
  /iPhone|iPad|điện thoại|máy tính bảng/i.test(label) ? 'smartphone' : 'laptop_mac'
);

const ACCOUNT_TEXT: Record<string, string> = {
  ACTIVE: 'Tài khoản đang hoạt động',
  INACTIVE: 'Tài khoản đã vô hiệu hóa',
  LOCKED: 'Tài khoản đang bị khóa',
  PENDING: 'Tài khoản chưa xác thực',
};

const ROLE_CHIP_TEXT: Record<Role, string> = {
  ROLE_USER: 'Ứng viên',
  ROLE_INTERVIEWER: 'Nhà tuyển dụng / Cố vấn',
  ROLE_STAFF: 'Nhân viên vận hành hệ thống',
  ROLE_ADMIN: 'Quản trị viên hệ thống (Super Admin)',
};

/** Chưa tải ảnh thì thay khối mockup bằng chữ viết tắt từ họ tên thật. */
const Avatar: React.FC<{ name: string; src?: string | null }> = ({ name, src }) => (
  <div className="relative w-24 h-24 shrink-0">
    {src ? (
      <img
        src={src}
        alt={name || 'Ảnh đại diện'}
        className="w-full h-full rounded-full object-cover ring-4 ring-primary-fixed"
      />
    ) : (
      <div className="w-full h-full rounded-full bg-primary-fixed-dim text-primary flex items-center justify-center text-ds-headline-xl font-bold ring-4 ring-primary-fixed">
        {initialsOf(name)}
      </div>
    )}
    <span
      className="absolute bottom-0 right-0 w-6 h-6 rounded-full bg-secondary-teal text-on-secondary-teal flex items-center justify-center shadow-md"
      title="Đã xác minh"
    >
      <span className={`${ICON} text-[14px]`}>verified</span>
    </span>
  </div>
);

const Field: React.FC<{
  label: string; required?: boolean; readOnlyChip?: boolean; note?: string; children: React.ReactNode;
}> = ({ label, required, readOnlyChip, note, children }) => (
  <div className="flex flex-col gap-1.5">
    <div className="flex items-center justify-between gap-2">
      <label className="text-ds-label-md text-on-surface">
        {label} {required && <span className="text-error">*</span>}
      </label>
      {readOnlyChip && (
        <span className="inline-flex items-center gap-1 rounded bg-surface-container px-1.5 py-0.5 text-[11px] text-outline-strong">
          <span className={`${ICON} text-[14px]`}>lock</span>
          Chỉ đọc
        </span>
      )}
    </div>
    {children}
    {note && (
      <p className="mt-1 flex items-start gap-1 text-ds-body-sm text-outline-strong">
        <span className={`${ICON} text-[14px] shrink-0`}>info</span>
        <span>{note}</span>
      </p>
    )}
  </div>
);

const ReadonlyCell: React.FC<{ label: string; icon: string; iconCls: string; value: string }> = ({
  label, icon, iconCls, value,
}) => (
  <div className="flex flex-col gap-1.5">
    <span className="text-ds-label-md text-on-surface-variant">{label}</span>
    <div className="h-10 px-3 rounded-lg bg-surface-container-low border border-surface-container-high flex items-center gap-2">
      <span className={`${ICON} text-[18px] ${iconCls}`}>{icon}</span>
      <span className="truncate text-ds-label-md text-on-surface">{value}</span>
    </div>
  </div>
);

const MessageRow: React.FC<{ kind: 'success' | 'error' | 'info'; children: React.ReactNode }> = ({ kind, children }) => (
  <p
    role="status"
    className={`m-0 flex flex-wrap items-center gap-1.5 rounded-lg px-3 py-2 text-ds-body-sm ${
      kind === 'success' ? 'bg-secondary-container/50 text-on-secondary-container'
        : kind === 'info' ? 'bg-primary-fixed/50 text-on-primary-fixed-variant'
          : 'bg-error-container text-on-error-container'
    }`}
  >
    <span className={`${ICON} text-[18px]`}>{kind === 'success' ? 'check_circle' : kind === 'info' ? 'info' : 'error'}</span>
    <span className="flex-1 min-w-0">{children}</span>
  </p>
);

const AdminAccountSettingsPage: React.FC = () => {
  const { user, logout } = useAuth();
  const userId = user?.id ?? 0;

  const [profile, setProfile] = useState<UserDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [fullName, setFullName] = useState(user?.fullName ?? '');
  const [phone, setPhone] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveMsg, setSaveMsg] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);


  const [avatarBusy, setAvatarBusy] = useState(false);
  const [avatarMsg, setAvatarMsg] = useState<{ kind: 'success' | 'error' | 'info'; text: string } | null>(null);
  // undefined: không đổi ảnh; null: xóa ảnh; string: ảnh mới chờ lưu.
  const [pendingAvatar, setPendingAvatar] = useState<string | null | undefined>(undefined);
  const avatarInput = useRef<HTMLInputElement>(null);

  const [sessions, setSessions] = useState<UserSessionInfo[]>([]);
  const [sessionsLoading, setSessionsLoading] = useState(true);
  const [sessionsError, setSessionsError] = useState('');
  const [revokingId, setRevokingId] = useState<number | null>(null);

  const alive = useRef(true);
  useEffect(() => {
    // React 18 StrictMode (dev) chạy effect 2 lần (mount -> cleanup -> remount);
    // phải reset ref về true sau cleanup để load() vẫn thấy trang thái loading.
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);

  const load = useCallback(async () => {
    if (!userId) { setLoading(false); return; }
    setLoading(true);
    setLoadError('');
    try {
      const res = await AdminService.getUserDetail(userId);
      const detail = res.data.data;
      if (!alive.current || !detail) return;
      setProfile(detail);
      setFullName(detail.fullName);
      setPhone(detail.phone ?? '');
    } catch (err) {
      if (alive.current) setLoadError(errorText(err, 'Không tải được hồ sơ tài khoản.'));
    } finally {
      if (alive.current) setLoading(false);
    }
  }, [userId]);

  // userId bất biến trong phiên -> mỗi lần mở màn đúng một request hồ sơ.
  useEffect(() => { void load(); }, [load]);

  const loadSessions = useCallback(async () => {
    setSessionsLoading(true);
    setSessionsError('');
    try {
      const res = await AuthService.getSessions();
      if (alive.current) setSessions(res.data.data ?? []);
    } catch (err) {
      if (alive.current) setSessionsError(errorText(err, 'Không tải được danh sách thiết bị đăng nhập.'));
    } finally {
      if (alive.current) setSessionsLoading(false);
    }
  }, []);

  useEffect(() => { void loadSessions(); }, [loadSessions]);

  const role = profile?.role ?? user?.role ?? 'ROLE_ADMIN';
  const status = profile?.status ?? 'ACTIVE';
  const statusMeta = STATUS_VN[status] ?? STATUS_VN.ACTIVE;
  const fieldsDirty = !!profile && (fullName !== profile.fullName || phone !== (profile.phone ?? ''));
  const avatarDirty = !!profile && pendingAvatar !== undefined && pendingAvatar !== (profile.avatar ?? null);
  const dirty = fieldsDirty || avatarDirty;
  const canSave = !!profile && !saving && !avatarBusy && dirty && fullName.trim().length > 0;

  const saveProfile = useCallback(async () => {
    if (!profile || !canSave) return;
    setSaving(true);
    setSaveMsg(null);
    let fieldsSaved = false;
    try {
      if (fieldsDirty) {
        const res = await AdminService.updateProfile(profile.id, { fullName: fullName.trim(), phone: phone.trim() });
        if (!alive.current) return;
        const updated = res.data.data?.user;
        setProfile(prev => updated ?? (prev ? { ...prev, fullName: fullName.trim(), phone: phone.trim() } : prev));
        setFullName(updated?.fullName ?? fullName.trim());
        setPhone(updated?.phone ?? phone.trim());
        fieldsSaved = true;
      }
      if (avatarDirty) {
        if (pendingAvatar === null) await AuthService.deleteAvatar();
        else if (pendingAvatar) await AuthService.uploadAvatar(pendingAvatar);
        if (!alive.current) return;
        setProfile(prev => (prev ? { ...prev, avatar: pendingAvatar ?? null } : prev));
        setPendingAvatar(undefined);
        setAvatarMsg({ kind: 'success', text: pendingAvatar === null ? 'Đã lưu thay đổi: xóa ảnh đại diện.' : 'Đã lưu ảnh đại diện mới.' });
      }
      const renamed = fieldsDirty && !!user && fullName.trim() !== user.fullName;
      setSaveMsg({
        kind: 'success',
        text: `Đã lưu thông tin cá nhân${renamed ? ' — tên trên thanh tiêu đề đổi sau khi đăng nhập lại.' : ''}`,
      });
    } catch (err) {
      if (alive.current) setSaveMsg({
        kind: 'error',
        text: `${fieldsSaved ? 'Họ tên/số điện thoại đã lưu, nhưng ảnh chưa lưu. ' : ''}${errorText(err, 'Không lưu được hồ sơ.')}`,
      });
    } finally {
      if (alive.current) setSaving(false);
    }
  }, [avatarDirty, canSave, fieldsDirty, fullName, pendingAvatar, phone, profile, user]);

  const cancelChanges = useCallback(() => {
    if (!profile) return;
    setFullName(profile.fullName);
    setPhone(profile.phone ?? '');
    setPendingAvatar(undefined);
    setAvatarMsg(null);
    setSaveMsg(null);
  }, [profile]);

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
      if (!alive.current) return;
      setPendingAvatar(dataUrl);
      setAvatarMsg({ kind: 'info', text: 'Đã chọn ảnh mới. Nhấn “Lưu thông tin cá nhân” để lưu ảnh.' });
    } catch (err) {
      if (alive.current) setAvatarMsg({ kind: 'error', text: errorText(err, 'Không đọc được ảnh.') });
    } finally {
      if (alive.current) setAvatarBusy(false);
    }
  }, []);

  const removeAvatar = useCallback(() => {
    if (!profile?.avatar) {
      setPendingAvatar(undefined);
      setAvatarMsg(null);
      return;
    }
    setPendingAvatar(null);
    setAvatarMsg({ kind: 'info', text: 'Ảnh sẽ được xóa khi bạn nhấn “Lưu thông tin cá nhân”.' });
  }, [profile?.avatar]);

  const revokeDevice = useCallback(async (sessionId: number) => {
    setRevokingId(sessionId);
    setSessionsError('');
    try {
      await AuthService.revokeSession(sessionId);
      // BE lọc revokedAt IS NULL nên dòng đã thu hồi không quay lại ở lần tải danh sách sau.
      if (alive.current) setSessions(prev => prev.filter(s => s.id !== sessionId));
    } catch (err) {
      if (alive.current) setSessionsError(errorText(err, 'Không thu hồi được thiết bị này.'));
    } finally {
      if (alive.current) setRevokingId(null);
    }
  }, []);



  return (
    <div className="flex flex-col gap-space-xl">
      {/* Header: tiêu đề + chip vai trò/trạng thái thật + thẻ cấp độ bảo mật (2FA là demo) */}
      <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-space-md">
        <div className="flex flex-col gap-1">
          <div className="flex items-center gap-space-sm flex-wrap">
            <h1 className="text-ds-headline-lg text-on-surface font-bold tracking-tight">Tài khoản của tôi</h1>
            <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-primary-fixed text-on-primary-fixed-variant text-ds-label-md font-semibold">
              <span className={`${ICON} text-[16px]`}>shield_person</span>
              {ROLE_CHIP_TEXT[role] ?? role}
            </span>
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-ds-label-sm font-semibold ${statusMeta.chip}`}>
              <span className="relative flex h-2 w-2">
                <span className={`animate-ping absolute inline-flex h-full w-full rounded-full opacity-75 ${statusMeta.dot}`} />
                <span className={`relative inline-flex rounded-full h-2 w-2 ${statusMeta.dot}`} />
              </span>
              {ACCOUNT_TEXT[status] ?? status}
            </span>
          </div>
          <p className="text-ds-body-md text-on-surface-variant">
            Quản lý thông tin hồ sơ quản trị viên và thiết lập bảo mật tài khoản
          </p>
        </div>
        <div className="self-start md:self-auto flex flex-col gap-1.5 items-end">
          <div className="flex items-center gap-space-sm bg-surface-container-lowest px-space-md py-space-sm rounded-xl shadow-sm border border-outline-variant/30">
            <div className="w-9 h-9 rounded-lg bg-surface-container-high flex items-center justify-center text-primary">
              <span className={`${ICON} text-[20px]`}>verified_user</span>
            </div>
            <div>
              <p className="text-ds-label-sm text-on-surface-variant">Cấp độ bảo mật</p>
              <p className="text-ds-label-md text-on-surface font-semibold flex items-center gap-1">
                2FA Đã kích hoạt
                <span className={`${ICON} text-[16px] text-secondary-teal`}>check_circle</span>
              </p>
            </div>
          </div>
        </div>
      </div>

      {loadError && <ErrorBlock message={loadError} onRetry={load} />}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-space-lg items-start">
        {/* Hồ sơ cá nhân: đọc/ghi qua GET + PATCH /admin/users/{id} */}
        <section className="lg:col-span-7 bg-surface-container-lowest rounded-xl shadow-sm overflow-hidden flex flex-col justify-between">
          <div className="p-space-lg md:p-space-xl flex flex-col gap-space-lg">
            <div className="flex items-start justify-between gap-3 pb-space-md border-b border-surface-container-high">
              <div className="flex items-center gap-space-sm">
                <div className="w-10 h-10 rounded-lg bg-primary-fixed flex items-center justify-center text-primary">
                  <span className={`${ICON} text-[22px]`}>account_circle</span>
                </div>
                <div>
                  <h2 className="text-ds-headline-sm text-on-surface font-bold">Thông tin cá nhân</h2>
                  <p className="text-ds-body-sm text-on-surface-variant">Cập nhật ảnh đại diện và chi tiết liên hệ của bạn</p>
                </div>
              </div>
              <span className="px-2 py-0.5 rounded text-ds-label-sm text-on-surface-variant bg-surface-container font-mono whitespace-nowrap">
                {profile ? `ID: #${profile.id}` : 'ID: —'}
              </span>
            </div>

            {loading && !profile && <LoadingBlock label="Đang tải hồ sơ..." />}

            {!loading && (
              <>
                <div className="flex flex-col sm:flex-row items-center sm:items-start gap-space-lg bg-surface-container-low p-space-md rounded-xl">
                   <Avatar name={fullName || user?.fullName || ''} src={pendingAvatar !== undefined ? pendingAvatar : profile?.avatar} />
                  <div className="flex-1 min-w-0 text-center sm:text-left flex flex-col gap-2">
                    <div className="flex flex-wrap items-center justify-center sm:justify-start gap-space-sm">
                      <input
                        ref={avatarInput}
                        type="file"
                        accept={AVATAR_TYPES.join(',')}
                        className="hidden"
                        onChange={e => { void onAvatarPick(e); }}
                      />
                      <button
                        type="button"
                        disabled={avatarBusy || !profile}
                         title={avatarBusy ? 'Đang đọc ảnh' : undefined}
                        onClick={() => avatarInput.current?.click()}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-surface-container-lowest text-primary text-ds-label-md font-semibold shadow-sm border-0 disabled:opacity-50 disabled:cursor-not-allowed"
                      >
                        <span className={`${ICON} text-[18px]`}>cloud_upload</span>
                         {avatarBusy ? 'Đang đọc ảnh...' : 'Chọn ảnh mới'}
                      </button>
                      <button
                        type="button"
                         disabled={avatarBusy || !(pendingAvatar !== undefined ? pendingAvatar : profile?.avatar)}
                         title={!(pendingAvatar !== undefined ? pendingAvatar : profile?.avatar) ? 'Tài khoản chưa có ảnh để xóa' : undefined}
                         onClick={removeAvatar}
                        className="inline-flex items-center gap-1 px-3 py-2 rounded-lg text-error text-ds-label-md font-semibold hover:bg-error-container/40 transition-colors border-0 disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-transparent"
                      >
                        <span className={`${ICON} text-[18px]`}>delete</span>
                        Xóa ảnh
                      </button>
                    </div>
                    <p className="text-ds-body-sm text-on-surface-variant leading-relaxed">
                      Định dạng hỗ trợ PNG, JPG hoặc WEBP. Dung lượng tối đa 2MB. Khuyến nghị ảnh vuông tỉ lệ 1:1 (400x400px).
                      {' '}Ảnh chỉ được lưu khi bạn nhấn “Lưu thông tin cá nhân”.
                    </p>
                    {avatarMsg && (
                      <div className="text-left">
                        <MessageRow kind={avatarMsg.kind}>{avatarMsg.text}</MessageRow>
                      </div>
                    )}
                  </div>
                </div>

                <div className="flex flex-col gap-space-md">
                  <Field label="Họ và tên đầy đủ" required>
                    <div className="relative">
                      <span className={`${ICON} absolute left-3 top-1/2 -translate-y-1/2 text-[20px] text-outline-strong pointer-events-none`}>badge</span>
                      <input
                        className={`${adminInputClass} pl-10`}
                        type="text"
                        placeholder="Nhập họ và tên đầy đủ"
                        value={fullName}
                        onChange={e => { setFullName(e.target.value); setSaveMsg(null); }}
                      />
                    </div>
                  </Field>

                  <Field
                    label="Địa chỉ Email quản trị"
                    readOnlyChip
                    note="Email quản trị viên không thể tự thay đổi: BE chặn sửa email của chính tài khoản đang đăng nhập. Vui lòng liên hệ bộ phận kỹ thuật để yêu cầu cập nhật."
                  >
                    <div className="relative">
                      <span className={`${ICON} absolute left-3 top-1/2 -translate-y-1/2 text-[20px] text-outline-strong pointer-events-none`}>mail</span>
                      <input
                        className={`${adminInputClass} pl-10 pr-10 bg-surface-container-low text-on-surface-variant cursor-not-allowed`}
                        type="email"
                        value={profile?.email ?? user?.email ?? ''}
                        readOnly
                        disabled
                      />
                      <span className={`${ICON} absolute right-3 top-1/2 -translate-y-1/2 text-[20px] text-outline-strong pointer-events-none`}>lock</span>
                    </div>
                  </Field>

                  <Field label="Số điện thoại liên hệ" note="Để trống rồi lưu nếu muốn xóa số khỏi hồ sơ.">
                    <div className="relative">
                      <span className={`${ICON} absolute left-3 top-1/2 -translate-y-1/2 text-[20px] text-outline-strong pointer-events-none`}>call</span>
                      <input
                        className={`${adminInputClass} pl-10`}
                        type="tel"
                        placeholder="Nhập số điện thoại liên hệ"
                        value={phone}
                        onChange={e => { setPhone(e.target.value); setSaveMsg(null); }}
                      />
                    </div>
                  </Field>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-space-md">
                    <ReadonlyCell
                      label="Vai trò hệ thống"
                      icon="admin_panel_settings"
                      iconCls="text-primary"
                      value={ROLE_CHIP_TEXT[role] ?? role}
                    />
                    <ReadonlyCell
                      label="Ngày tham gia hệ thống"
                      icon="calendar_month"
                      iconCls="text-outline-strong"
                      value={profile ? fmtServer(profile.createdAt, 'date') : '—'}
                    />
                  </div>
                </div>
              </>
            )}
          </div>

          <div className="px-space-lg md:px-space-xl py-space-md bg-surface-container-low border-t border-surface-container-high flex flex-col sm:flex-row items-center justify-between gap-space-sm">
            <span className="text-ds-body-sm text-on-surface-variant flex items-center gap-1">
              <span className={`${ICON} text-[16px]`}>schedule</span>
              {profile ? `Lần cập nhật cuối: ${fmtServer(profile.updatedAt, 'datetime')}` : 'Lần cập nhật cuối: —'}
            </span>
            <div className="flex items-center gap-2 w-full sm:w-auto">
              <button
                type="button"
                onClick={cancelChanges}
                disabled={!dirty}
                className={adminButton('ghost', 'flex-1 sm:flex-none disabled:opacity-40')}
              >
                Hủy thay đổi
              </button>
              <button
                type="button"
                onClick={saveProfile}
                disabled={!canSave}
                 title={!dirty ? 'Chưa có thay đổi nào để gửi' : undefined}
                className={adminButton('primary', 'flex-1 sm:flex-none disabled:opacity-50')}
              >
                <span className={`${ICON} text-[18px]`}>save</span>
                {saving ? 'Đang lưu...' : 'Lưu thông tin cá nhân'}
              </button>
            </div>
          </div>
          {saveMsg && (
            <div className="px-space-lg md:px-space-xl py-space-sm border-t border-surface-container-high">
              <MessageRow kind={saveMsg.kind}>{saveMsg.text}</MessageRow>
            </div>
          )}
        </section>

        <section className="lg:col-span-5 rounded-xl bg-surface-container-lowest p-space-lg md:p-space-xl shadow-sm">
          <PasswordResetAction email={profile?.email ?? user?.email ?? ''} />
        </section>
      </div>

      {/* Phiên đăng nhập: GET /api/user/sessions — mỗi lần đăng nhập ghi một dòng user_session */}
      <section className="bg-surface-container-lowest rounded-xl shadow-sm border border-surface-container-high p-space-lg">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-space-sm mb-space-md">
          <div>
            <h3 className="text-ds-headline-sm text-on-surface font-bold flex items-center gap-2">
              <span className={`${ICON} text-[20px] text-primary`}>devices</span>
              Thiết bị đăng nhập hoạt động
            </h3>
            <p className="text-ds-body-sm text-on-surface-variant">
              Mỗi lần đăng nhập ghi một phiên; phiên hết hạn khi token làm mới hết hạn hoặc bị thu hồi.
            </p>
          </div>
          <div className="self-start sm:self-auto flex items-center gap-space-sm flex-wrap">
            <button
              type="button"
              onClick={() => logout()}
              className="inline-flex items-center gap-1.5 text-ds-label-md text-error font-semibold hover:underline border-0 bg-transparent cursor-pointer"
            >
              <span className={`${ICON} text-[18px]`}>logout</span>
              Đăng xuất khỏi thiết bị này
            </button>
          </div>
        </div>

        {sessionsError && <ErrorBlock message={sessionsError} onRetry={loadSessions} />}

        {sessionsLoading ? (
          !sessionsError && <LoadingBlock label="Đang tải danh sách thiết bị..." />
        ) : sessions.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-space-md">
            {sessions.map(s => {
              const device = s.deviceLabel ?? 'Thiết bị không xác định';
              const meta = [
                s.ipAddress ? `IP: ${s.ipAddress}` : null,
                s.lastSeenAt ? `hoạt động ${timeAgo(s.lastSeenAt)}` : null,
              ].filter(Boolean).join(' • ');
              return (
                <div
                  key={s.id}
                  className={`p-space-md rounded-lg bg-surface-container-low flex items-center justify-between gap-space-sm ${
                    s.current ? 'border border-primary/20' : 'border border-transparent'
                  }`}
                >
                  <div className="flex items-center gap-space-md min-w-0">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center shrink-0 ${
                      s.current ? 'bg-primary-fixed text-primary' : 'bg-surface-container-high text-on-surface-variant'
                    }`}>
                      <span className={`${ICON} text-[22px]`}>{deviceIconOf(device)}</span>
                    </div>
                    <div className="min-w-0">
                      <p className="text-ds-label-md text-on-surface font-semibold flex items-center gap-2 flex-wrap">
                        {device}
                        {s.current && (
                          <span className="px-2 py-0.5 rounded-full bg-secondary-fixed text-on-secondary-fixed-variant text-[11px] font-bold">Hiện tại</span>
                        )}
                      </p>
                      <p className="text-ds-body-sm text-on-surface-variant truncate">{meta || '—'}</p>
                    </div>
                  </div>
                  {s.current
                    ? <span className="text-ds-label-sm text-secondary-teal shrink-0">Đang hoạt động</span>
                    : (
                      <button
                        type="button"
                        disabled={revokingId !== null}
                        title={revokingId === s.id ? 'Đang thu hồi phiên này' : undefined}
                        onClick={() => void revokeDevice(s.id)}
                        className="text-ds-label-sm text-error font-semibold border-0 bg-transparent cursor-pointer hover:underline disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:no-underline"
                      >
                        {revokingId === s.id ? 'Đang thu hồi...' : 'Thu hồi'}
                      </button>
                    )}
                </div>
              );
            })}
          </div>
        ) : sessionsError ? null : (
          <p className="text-ds-body-sm text-on-surface-variant m-0">
            Chưa có phiên nào được ghi nhận. Phiên đăng nhập tạo trước khi hệ thống theo dõi thiết bị
            sẽ không có dòng ở đây — đăng xuất rồi đăng nhập lại để có phiên mới.
          </p>
        )}
      </section>
    </div>
  );
};

export default AdminAccountSettingsPage;
