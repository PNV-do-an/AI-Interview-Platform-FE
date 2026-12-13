import React, { useEffect, useRef, useState } from 'react';
import AuthService from '../../services/auth.service';
import { adminButton, errorText } from './adminKit';

/** Reusable self-service password reset action; sends mail only after a click. */
const PasswordResetAction: React.FC<{ email: string }> = ({ email }) => {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const inFlight = useRef(false);
  const alive = useRef(true);
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);
  useEffect(() => { setMessage(null); }, [email]);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setTimeout(() => setCooldown(value => Math.max(0, value - 1)), 1000);
    return () => window.clearTimeout(timer);
  }, [cooldown]);

  const sendResetLink = async () => {
    if (inFlight.current || cooldown > 0 || !email.trim()) return;
    inFlight.current = true;
    setBusy(true);
    setMessage(null);
    try {
      const response = await AuthService.forgotPassword(email.trim());
      if (alive.current) setCooldown(60);
      if (alive.current) setMessage({
        kind: 'success',
        text: response.data.message || 'Yêu cầu đã được tiếp nhận. Hãy kiểm tra email để đặt lại mật khẩu.',
      });
    } catch (error) {
      if (alive.current) setMessage({ kind: 'error', text: errorText(error, 'Không gửi được yêu cầu. Vui lòng thử lại.') });
    } finally {
      inFlight.current = false;
      if (alive.current) setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-space-md" aria-busy={busy}>
      <div>
        <h3 className="text-ds-headline-sm font-semibold text-on-surface">Mật khẩu tài khoản</h3>
        <p className="mt-2 text-ds-body-md text-on-surface-variant">
          Gửi liên kết đến email tài khoản để đặt mật khẩu mới.
        </p>
        {email && <p className="mt-1 break-all text-ds-body-sm text-on-surface-variant">{email}</p>}
      </div>
      <button type="button" onClick={() => void sendResetLink()} disabled={busy || cooldown > 0 || !email.trim()}
        className={adminButton('primary', 'min-h-11 self-start')}>
        {cooldown > 0 ? `G\u1eedi l\u1ea1i sau ${cooldown}s` : busy ? 'Đang gửi liên kết...' : 'Đặt lại mật khẩu'}
      </button>
      {!email.trim() && <p role="status" className="text-ds-body-sm text-on-surface-variant">Chưa tải được email tài khoản.</p>}
      {message && <p role={message.kind === 'error' ? 'alert' : 'status'}
        className={`rounded-lg p-3 text-ds-body-sm ${message.kind === 'error' ? 'bg-red-100 text-red-700' : 'bg-teal-50 text-teal-700'}`}>
        {message.text}
      </p>}
    </div>
  );
};

export default PasswordResetAction;

