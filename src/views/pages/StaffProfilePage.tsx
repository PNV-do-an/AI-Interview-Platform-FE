import React, { FormEvent, useCallback, useEffect, useState } from 'react';
import AuthService from '../../services/auth.service';
import { StaffProfile } from '../../models/Api.model';
import { adminButton, adminInputClass, errorText, LoadingBlock } from '../components/adminKit';

const StaffProfilePage: React.FC = () => {
  const [profile, setProfile] = useState<StaffProfile | null>(null);
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const roleLabel = profile?.role === 'ROLE_STAFF' ? 'Nhân viên vận hành' : profile?.role ?? '';

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const response = await AuthService.getSelfProfile();
      const data = response.data;
      const staffProfile: StaffProfile = {
        email: data.email,
        fullName: data.fullName,
        phone: data.phone,
        role: data.role,
      };
      setProfile(staffProfile);
      setFullName(staffProfile.fullName ?? '');
      setPhone(staffProfile.phone ?? '');
    } catch (err) {
      setError(errorText(err, 'Không tải được hồ sơ cá nhân.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmedName = fullName.trim();
    if (!trimmedName) {
      setError('Vui lòng nhập họ và tên.');
      setNotice('');
      return;
    }

    setSaving(true);
    setError('');
    setNotice('');
    try {
      const response = await AuthService.updateStaffProfile({
        fullName: trimmedName,
        phone: phone.trim() || null,
      });
      setProfile(response.data);
      setFullName(response.data.fullName);
      setPhone(response.data.phone ?? '');
      setNotice('Đã cập nhật hồ sơ cá nhân.');
    } catch (err) {
      setError(errorText(err, 'Không cập nhật được hồ sơ cá nhân.'));
    } finally {
      setSaving(false);
    }
  };

  if (loading) return <LoadingBlock label="Đang tải hồ sơ cá nhân..." />;
  if (error && !profile) {
    return (
      <div className="mx-auto max-w-3xl py-space-xl">
        <div role="alert" className="rounded-xl bg-error-container px-space-lg py-space-md text-ds-body-md text-on-surface">
          {error}
          <button type="button" onClick={() => void load()} className={`${adminButton('soft', 'ml-3')}`}>Thử lại</button>
        </div>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-4xl space-y-space-lg py-space-xl">
      <header>
        <p className="m-0 text-ds-label-sm font-semibold uppercase tracking-widest text-primary">Tài khoản Staff</p>
        <h1 className="mt-1 text-ds-headline-lg font-bold text-on-surface">Hồ sơ cá nhân</h1>
        <p className="mt-1 text-ds-body-md text-on-surface-variant">Xem và cập nhật thông tin liên hệ của bạn.</p>
      </header>

      <section className="rounded-2xl bg-surface-container-lowest p-space-lg shadow-sm sm:p-space-xl" aria-labelledby="staff-profile-heading">
        <div className="mb-space-lg flex items-center gap-space-md border-b border-outline-variant pb-space-md">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary-container text-on-primary">
            <span className="material-symbols-outlined" aria-hidden="true">person</span>
          </div>
          <div>
            <h2 id="staff-profile-heading" className="m-0 text-ds-headline-sm font-semibold text-on-surface">Thông tin tài khoản</h2>
            <p className="m-0 mt-1 text-ds-body-sm text-on-surface-variant">Email và vai trò chỉ hiển thị, không thể chỉnh sửa tại đây.</p>
          </div>
        </div>

        {error && <p role="alert" className="mb-space-md rounded-lg bg-error-container px-space-md py-space-sm text-ds-body-sm text-on-surface">{error}</p>}
        {notice && <p role="status" className="mb-space-md rounded-lg bg-secondary-container/50 px-space-md py-space-sm text-ds-body-sm text-on-surface">{notice}</p>}

        <form onSubmit={submit} className="space-y-space-md">
          <div className="grid gap-space-md sm:grid-cols-2">
            <label className="block space-y-1.5">
              <span className="text-ds-label-md font-semibold text-on-surface">Email</span>
              <input className={adminInputClass} type="email" value={profile?.email ?? ''} readOnly aria-readonly="true" />
            </label>
            <label className="block space-y-1.5">
              <span className="text-ds-label-md font-semibold text-on-surface">Vai trò</span>
              <input className={adminInputClass} value={roleLabel} readOnly aria-readonly="true" />
            </label>
            <label className="block space-y-1.5">
              <span className="text-ds-label-md font-semibold text-on-surface">Họ và tên <span className="text-error">*</span></span>
              <input
                className={adminInputClass}
                value={fullName}
                onChange={(event) => setFullName(event.target.value)}
                maxLength={200}
                autoComplete="name"
                disabled={saving}
                required
              />
            </label>
            <label className="block space-y-1.5">
              <span className="text-ds-label-md font-semibold text-on-surface">Số điện thoại</span>
              <input
                className={adminInputClass}
                type="tel"
                value={phone}
                onChange={(event) => setPhone(event.target.value)}
                maxLength={20}
                autoComplete="tel"
                disabled={saving}
                aria-describedby="staff-phone-hint"
              />
              <span id="staff-phone-hint" className="block text-ds-body-sm text-on-surface-variant">Tối đa 20 ký tự. Để trống rồi lưu để xóa số điện thoại.</span>
            </label>
          </div>

          <div className="flex flex-wrap items-center gap-space-sm border-t border-outline-variant pt-space-md">
            <button type="submit" disabled={saving} className={adminButton('primary', 'disabled:cursor-not-allowed disabled:opacity-60')}>
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">save</span>
              {saving ? 'Đang lưu...' : 'Lưu thay đổi'}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
};

export default StaffProfilePage;
