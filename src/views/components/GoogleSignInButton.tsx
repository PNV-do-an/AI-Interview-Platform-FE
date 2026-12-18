import React, { useEffect, useRef, useState } from 'react';

declare global {
  interface Window {
    google?: any;
  }
}

let gsiScript: Promise<void> | null = null;

const loadGsiScript = (): Promise<void> => {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (!gsiScript) {
    gsiScript = new Promise<void>((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.onload = () => window.google?.accounts?.id
        ? resolve()
        : reject(new Error('Google Identity Services unavailable'));
      script.onerror = () => reject(new Error('Google Identity Services could not load'));
      document.head.appendChild(script);
    }).catch((error) => {
      gsiScript = null;
      throw error;
    });
  }
  return gsiScript;
};

const GoogleIcon: React.FC = () => (
  <svg className="h-[18px] w-[18px] shrink-0" viewBox="0 0 24 24" aria-hidden="true">
    <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#4285F4" />
    <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#34A853" />
    <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#FBBC05" />
    <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" fill="#EA4335" />
  </svg>
);

interface Props {
  clientId: string;
  label: string;
  onCredential: (credential: string) => void;
  onUnavailable: () => void;
}

const GoogleSignInButton: React.FC<Props> = ({ clientId, label, onCredential, onUnavailable }) => {
  const mountRef = useRef<HTMLDivElement>(null);
  const credentialRef = useRef(onCredential);
  credentialRef.current = onCredential;
  const [state, setState] = useState<'loading' | 'ready' | 'unavailable'>('loading');

  useEffect(() => {
    if (!clientId) {
      setState('unavailable');
      return;
    }
    let alive = true;
    let observer: MutationObserver | null = null;
    let timedOut = false;
    const timeout = window.setTimeout(() => {
      timedOut = true;
      observer?.disconnect();
      if (alive) setState('unavailable');
    }, 8000);
    setState('loading');
    loadGsiScript()
      .then(() => {
        if (!alive || timedOut || !mountRef.current) return;
        window.google.accounts.id.initialize({
          client_id: clientId,
          auto_select: false,
          callback: (response: { credential: string }) => credentialRef.current(response.credential),
        });
        window.google.accounts.id.renderButton(mountRef.current, {
          theme: 'outline',
          size: 'large',
          text: 'continue_with',
          shape: 'rectangular',
          width: Math.min(400, Math.max(50, mountRef.current.offsetWidth)),
          locale: 'vi',
        });
        const showButton = () => {
          if (!alive || timedOut || !mountRef.current?.querySelector('iframe')) return;
          observer?.disconnect();
          window.clearTimeout(timeout);
          setState('ready');
        };
        observer = new MutationObserver(showButton);
        observer.observe(mountRef.current, { childList: true, subtree: true });
        showButton();
      })
      .catch(() => {
        if (alive) setState('unavailable');
      });
    return () => {
      alive = false;
      observer?.disconnect();
      window.clearTimeout(timeout);
    };
  }, [clientId]);

  return (
    <div className="relative flex min-h-11 w-full justify-center">
      {state !== 'ready' && (
        <button
          type="button"
          className="flex h-11 w-full items-center justify-center gap-2.5 rounded-xl border border-outline bg-card text-body-md font-semibold text-ink shadow-sm disabled:cursor-wait"
          disabled={state === 'loading'}
          onClick={onUnavailable}
        >
          <GoogleIcon />
          <span>{state === 'loading' ? 'Đang tải Google...' : label}</span>
        </button>
      )}
      <div
        ref={mountRef}
        className={`w-full max-w-[400px] [&_iframe]:max-w-full ${state === 'ready' ? '' : 'invisible absolute'}`}
      />
    </div>
  );
};

export default GoogleSignInButton;
