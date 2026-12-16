import { useEffect, useState, type FormEvent } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { signupStep } from '../lib/page-measurement';

const names = { google: 'Google', apple: 'Apple' } as const;
type Provider = keyof typeof names;
const messages: Record<string, string> = {
  expired: 'Your sign-in has expired. Please try again.',
  cancelled: 'Sign-in cancelled. Choose another option or try again.',
  email: 'We need a verified email address to create your account.',
  existing: 'This email already uses another sign-in method. Please use that method.',
  suspended: 'This account is suspended.',
  closed: 'New registrations are currently closed.',
  failed: 'We couldn’t confirm your sign-in. Please try again.',
};

export function SocialButtons({ divider = true }: { divider?: boolean }) {
  const { site } = useAuth();
  const providers = site.social_providers;
  if (!providers?.length) return null;
  const returnTo = encodeURIComponent(location.pathname + location.search + location.hash);
  return (
    <div className="space-y-3">
      {providers.map((provider) => (
        <a
          key={provider}
          onClick={() => signupStep(provider)}
          href={`/api/auth/social/${provider}/start?returnTo=${returnTo}`}
          className={`flex min-h-[48px] items-center justify-center gap-3 rounded-lg border border-[#747775] text-sm font-semibold hover:brightness-90 ${provider === 'google' ? 'bg-white text-[#1f1f1f]' : 'bg-black text-white'}`}
        >
          <img src={`/brand/${provider}.svg`} width="20" height="20" alt="" />
          Continue with {names[provider]}
        </a>
      ))}
      {divider && (
        <div className="flex items-center gap-3 py-1 text-xs text-slate-400">
          <hr className="grow border-[#343740]" />or use email<hr className="grow border-[#343740]" />
        </div>
      )}
    </div>
  );
}

// Only the server can confirm a pending sign-in. The URL is a hint to reopen the dialog.
export function useSocialReturn() {
  const { openAuthModal, authModalOpen } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [step, setStep] = useState<Provider | null>(null);
  const [message, setMessage] = useState('');
  useEffect(() => {
    const search = new URLSearchParams(location.search);
    const value = search.get('hbAuth');
    if (!value) return;
    search.delete('hbAuth');
    navigate({ pathname: location.pathname, search: search.toString(), hash: location.hash }, { replace: true });
    openAuthModal('login');
    if (value === 'google' || value === 'apple') setStep(value);
    else setMessage(Object.hasOwn(messages, value) ? messages[value] : messages.failed);
  }, [location, navigate, openAuthModal]);
  useEffect(() => {
    if (!authModalOpen && !new URLSearchParams(location.search).has('hbAuth')) {
      setStep(null);
      setMessage('');
    }
  }, [authModalOpen, location.search]);
  return { step, message, reset: () => { setStep(null); setMessage(''); } };
}

export function FinishSocialAuth({ provider, cancel }: { provider: Provider; cancel: () => void }) {
  const { refreshMe, closeAuthModal, toast } = useAuth();
  const [linking, setLinking] = useState<boolean>();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const endpoint = '/api/auth/social/' + provider + '/finish';
  useEffect(() => {
    const controller = new AbortController();
    apiFetch<{ linking: boolean }>(endpoint, { signal: controller.signal })
      .then((result) => setLinking(result.linking))
      .catch((err) => { if (!controller.signal.aborted) setError(err.message); });
    return () => controller.abort();
  }, [endpoint]);

  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      const fields = new FormData(e.currentTarget);
      if (linking === false) signupStep('submitted');
      await apiFetch(endpoint, { method: 'POST', body: JSON.stringify(Object.fromEntries(fields)) });
      if (linking === false) signupStep('created');
      await refreshMe();
      closeAuthModal();
      toast(linking ? names[provider] + ' connected.' : 'Welcome to Homebrewt!', 'success');
    } catch (err) {
      if (linking === false) signupStep('error');
      setError(err instanceof Error ? err.message : messages.failed);
    } finally {
      setSaving(false);
    }
  }

  return (
    <form className="p-5 space-y-4" onSubmit={submit}>
      {error && <p role="alert" className="text-sm text-rose-200">{error}</p>}
      {linking === undefined ? (!error && <p role="status">Confirming sign-in…</p>) : (
        <>
          <h2 className="text-xl font-bold">{linking ? 'Connect your existing account' : 'Choose your username'}</h2>
          <p className="text-sm text-slate-300">
            {linking
              ? `An account already uses this email. Enter your Homebrewt password to connect ${names[provider]} and sign in.`
              : 'This is the public name on your posts. Use 3–24 letters, numbers, hyphens or underscores.'}
          </p>
          <input
            aria-label={linking ? 'Current Homebrewt password' : 'Username'}
            name={linking ? 'password' : 'username'}
            type={linking ? 'password' : 'text'}
            autoComplete={linking ? 'current-password' : 'username'}
            placeholder={linking ? 'Homebrewt password' : 'Username'}
            maxLength={linking ? undefined : 24}
            minLength={linking ? undefined : 3}
            required
            className="w-full rounded-lg border border-[#343740] bg-[#101217] px-3 py-3 text-base text-white"
          />
          <button disabled={saving} className="w-full bg-[#c2f538] rounded-lg py-3 font-bold text-[#15180d]">
            {saving ? 'Please wait…' : linking ? 'Connect ' + names[provider] + ' and sign in' : 'Create account'}
          </button>
        </>
      )}
      <button type="button" onClick={cancel} className="w-full text-sm text-slate-300">Use a different method</button>
    </form>
  );
}
