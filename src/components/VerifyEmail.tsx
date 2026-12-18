import { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../lib/api';

interface Challenge {
  render: (node: HTMLElement, options: Record<string, unknown>) => string;
  remove: (id: string) => void;
  reset: (id: string) => void;
}
declare global {
  interface Window {
    turnstile?: Challenge;
  }
}

export function VerifyEmail({
  sitekey,
  email,
  code,
  onCode,
}: {
  sitekey: string;
  email: string;
  code: string;
  onCode: (code: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const widget = useRef<string>('');
  const [token, setToken] = useState('');
  const [sending, setSending] = useState(false);
  const [message, setMessage] = useState('');
  useEffect(() => {
    const script =
      document.querySelector<HTMLScriptElement>('script[data-hb-challenge]') || document.createElement('script');
    function show() {
      if (!box.current || !window.turnstile) return;
      widget.current = window.turnstile.render(box.current, {
        sitekey,
        action: 'register',
        theme: 'dark',
        size: 'flexible',
        callback: setToken,
        'expired-callback': () => setToken(''),
        'error-callback': () => setToken(''),
      });
    }
    const unavailable = () => setMessage('Security check could not load. Refresh or use Google or Apple.');
    if (window.turnstile) show();
    else {
      script.addEventListener('load', show);
      script.addEventListener('error', unavailable);
      if (!script.src) {
        script.dataset.hbChallenge = 'true';
        script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
        document.head.append(script);
      }
    }
    return () => {
      script.removeEventListener('load', show);
      script.removeEventListener('error', unavailable);
      if (widget.current) window.turnstile?.remove(widget.current);
    };
  }, [sitekey]);
  async function send() {
    setSending(true);
    try {
      await apiFetch('/api/auth/verification-code', {
        method: 'POST',
        body: JSON.stringify({ email, turnstile: token }),
      });
      onCode('');
      setMessage('Check ' + email + ' for a six-digit code. It expires in 10 minutes.');
    } catch (e) {
      setMessage((e as Error).message);
    } finally {
      setSending(false);
      setToken('');
      if (widget.current) window.turnstile?.reset(widget.current);
    }
  }
  return (
    <section className="space-y-2 text-xs">
      <div ref={box} />
      <button
        type="button"
        disabled={!token || sending || !email.includes('@')}
        onClick={send}
        className="font-bold text-[#c2f538] py-2 disabled:opacity-50"
      >
        {sending ? 'Sending...' : 'Email me a verification code'}
      </button>
      <p role="status" className="break-words text-slate-300">
        {message}
      </p>
      <input
        required
        aria-label="Verification code"
        inputMode="numeric"
        autoComplete="one-time-code"
        pattern="[0-9]{6}"
        value={code}
        onChange={(e) => onCode(e.target.value)}
        placeholder="6-digit email code"
        className="w-full rounded-lg border border-[#323646] bg-[#111217] px-3 py-2 text-sm text-white"
      />
    </section>
  );
}
