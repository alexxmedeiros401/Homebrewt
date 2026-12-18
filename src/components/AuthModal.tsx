import React, { useState } from 'react';
import { Crown, ShieldCheck, UserPlus, X, Zap } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';
import { FinishSocialAuth, SocialButtons, useSocialReturn } from './SocialAuth';
import { signupStep } from '../lib/page-measurement';
import { VerifyEmail } from './VerifyEmail';

const ENGINES = ['Unreal Engine 5', 'Godot 4', 'Unity 6', 'Bevy / Rust', 'Three.js / WebGPU'];
const AI_STACKS = ['Claude Code', 'Cursor', 'ComfyUI', 'Flux.1', 'Tripo3D', 'Meshy', 'Suno v4', 'ElevenLabs', 'Local LLMs'];

export function AuthModal() {
  const { authModalOpen, authModalTab, closeAuthModal, site } = useAuth();
  const social = useSocialReturn();
  const [mode, setMode] = useState(authModalTab);
  React.useEffect(() => {
    setMode(authModalTab);
  }, [authModalTab, authModalOpen]);
  if (!authModalOpen) return null;
  const tab = site.registration_open ? mode : 'login';

  return (
    <div role="dialog" aria-modal="true" aria-label="Member login and registration" className="fixed inset-0 z-[95] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg max-h-[90dvh] overflow-y-auto rounded-xl border border-[#323646] bg-[#17171a] shadow-2xl">
        <div className="flex items-center justify-between px-5 py-4 border-b border-[#292c38] bg-[#121318]">
          <div className="flex items-center gap-2.5">
            <img src="/brand/hb-icon-cutout.png" alt="Hb." className="h-6 w-auto" />
            <span className="text-base font-extrabold text-white">
              {social.step ? 'Finish signing in' : tab === 'login' ? 'Sign in to Homebrewt' : 'Join Homebrewt'}
            </span>
          </div>
          <button aria-label="Close" onClick={closeAuthModal} className="text-slate-400 hover:text-white cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>
        {social.step ? (
          <FinishSocialAuth key={social.step} provider={social.step} cancel={social.reset} />
        ) : (
          <MemberForm key={tab} tab={tab} setTab={setMode} message={social.message} />
        )}
      </div>
    </div>
  );
}

type AuthTab = 'login' | 'register';
function MemberForm({ tab, setTab, message }: { tab: AuthTab; setTab: (tab: AuthTab) => void; message: string }) {
  const { closeAuthModal, refreshMe, demoLogin, toast, site } = useAuth();
  const [identifier, setIdentifier] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [password, setPassword] = useState('');
  const [engines, setEngines] = useState<string[]>(['Godot 4']);
  const [stacks, setStacks] = useState<string[]>(['Claude Code', 'ComfyUI']);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  React.useEffect(() => {
    if (tab === 'register') signupStep('opened');
  }, [tab]);

  const toggleArr = (arr: string[], val: string, setFn: (v: string[]) => void) => {
    setFn(arr.includes(val) ? arr.filter((x) => x !== val) : [...arr, val]);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      if (tab === 'login') {
        await apiFetch('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ identifier, password }),
        });
        toast('Welcome back to Homebrewt.com!', 'success');
      } else {
        signupStep('submitted');
        await apiFetch('/api/auth/register', {
          method: 'POST',
          body: JSON.stringify({
            username,
            email,
            code,
            password,
            engine_tags: engines,
            ai_stack_tags: stacks,
          }),
        });
        signupStep('created');
        toast(`Account created! Welcome to Homebrewt, ${username}!`, 'success');
      }
      await refreshMe();
      closeAuthModal();
    } catch (err: any) {
      if (tab === 'register') signupStep('error');
      setError(err.message || 'Authentication failed');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <>
        {site.registration_open && (
        <div className="grid grid-cols-2 border-b border-[#292c38] text-xs font-bold uppercase tracking-wider">
          <button
            onClick={() => setTab('login')}
            className={`py-3 cursor-pointer ${
              tab === 'login' ? 'text-[#c2f538] border-b-2 border-[#c2f538] bg-[#1d1f27]' : 'text-slate-400 hover:text-white'
            }`}
          >
            Sign in
          </button>
          <button
            onClick={() => setTab('register')}
            className={`py-3 cursor-pointer ${
              tab === 'register' ? 'text-[#c2f538] border-b-2 border-[#c2f538] bg-[#1d1f27]' : 'text-slate-400 hover:text-white'
            }`}
          >
            Create Account
          </button>
        </div>)}

        <form onSubmit={handleSubmit} className="p-5 space-y-4">
          {new URLSearchParams(window.location.search).get('order') === 'following' && (
            <p className="text-sm text-slate-300">See the latest threads from developers you follow.</p>
          )}
          {message && <p role="alert" className="text-sm text-rose-200">{message}</p>}
          <SocialButtons />
          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-950/40 px-3 py-2 text-xs text-rose-200">
              {error}
            </div>
          )}

          {tab === 'register' && site.email_signup===false ? (
            <p className="text-sm text-slate-300">Use Google or Apple to join while email verification is unavailable.</p>
          ) : tab === 'login' ? (
            <>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Username or Email</label>
                <input
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Username or email"
                  className="w-full rounded-lg border border-[#323646] bg-[#111217] px-3 py-2 text-sm text-white focus:border-[#c2f538] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Password</label>
                <input
                  required
                  type="password"
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-lg border border-[#323646] bg-[#111217] px-3 py-2 text-sm text-white focus:border-[#c2f538] focus:outline-none"
                />
              </div>
            </>
          ) : (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Username</label>
                  <input
                    required
                    autoComplete="username"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="ShaderNinja"
                    className="w-full rounded-lg border border-[#323646] bg-[#111217] px-3 py-2 text-sm text-white focus:border-[#c2f538] focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-300 mb-1">Email</label>
                  <input
                    required
                    type="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => {setEmail(e.target.value);setCode('');}}
                    placeholder="you@studio.dev"
                    className="w-full rounded-lg border border-[#323646] bg-[#111217] px-3 py-2 text-sm text-white focus:border-[#c2f538] focus:outline-none"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1">Password (6+ chars)</label>
                <input
                  required
                  type="password"
                  autoComplete="new-password"
                  minLength={6}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Create a strong password"
                  className="w-full rounded-lg border border-[#323646] bg-[#111217] px-3 py-2 text-sm text-white focus:border-[#c2f538] focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Your Engines (shown on Postbit)</label>
                <div className="flex flex-wrap gap-1.5">
                  {ENGINES.map((en) => (
                    <button
                      type="button"
                      key={en}
                      onClick={() => toggleArr(engines, en, setEngines)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold border cursor-pointer ${
                        engines.includes(en)
                          ? 'border-[#c2f538] bg-[#c2f538]/15 text-[#c2f538]'
                          : 'border-[#303445] bg-[#12141a] text-slate-400'
                      }`}
                    >
                      {en}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Your AI Stack</label>
                <div className="flex flex-wrap gap-1.5">
                  {AI_STACKS.map((st) => (
                    <button
                      type="button"
                      key={st}
                      onClick={() => toggleArr(stacks, st, setStacks)}
                      className={`rounded-md px-2.5 py-1 text-[11px] font-semibold border cursor-pointer ${
                        stacks.includes(st)
                          ? 'border-sky-400 bg-sky-400/15 text-sky-300'
                          : 'border-[#303445] bg-[#12141a] text-slate-400'
                      }`}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>
            </>
          )}

          {tab==='register' && site.email_signup && site.turnstile_key &&
            <VerifyEmail sitekey={site.turnstile_key} email={email} code={code} onCode={setCode} />}
          <button
            hidden={tab==='register' && site.email_signup===false}
            disabled={submitting || (tab==='register' && site.email_signup===false)}
            type="submit"
            className="w-full rounded-lg bg-[#c2f538] py-2.5 text-sm font-black text-[#141518] hover:bg-[#d2ff57] disabled:opacity-60 cursor-pointer"
          >
            {submitting ? 'Please wait…' : tab === 'login' ? 'Sign in' : 'Create account'}
          </button>
        </form>

        {import.meta.env.DEV && (
        <div className="px-5 py-4 border-t border-[#292c38] bg-[#121318]">
          <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2 flex items-center gap-1.5">
            <Zap className="w-3.5 h-3.5 text-[#c2f538]" /> Instant Test Accounts (Password: Password123!)
          </div>
          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => demoLogin('FounderAlex')}
              className="rounded-lg border border-rose-500/35 bg-rose-500/10 p-2 text-left hover:bg-rose-500/20 cursor-pointer"
            >
              <div className="flex items-center gap-1 text-xs font-bold text-rose-300">
                <ShieldCheck className="w-3.5 h-3.5" /> Admin
              </div>
              <div className="text-[11px] text-slate-300 truncate">FounderAlex</div>
              <div className="text-[10px] text-slate-500">Admin control panel</div>
            </button>
            <button
              type="button"
              onClick={() => demoLogin('VoxelAlchemist')}
              className="rounded-lg border border-sky-500/35 bg-sky-500/10 p-2 text-left hover:bg-sky-500/20 cursor-pointer"
            >
              <div className="flex items-center gap-1 text-xs font-bold text-sky-300">
                <Crown className="w-3.5 h-3.5" /> Jr. VIP
              </div>
              <div className="text-[11px] text-slate-300 truncate">VoxelAlchemist</div>
              <div className="text-[10px] text-slate-500">VIP Lounge + Sig</div>
            </button>
            <button
              type="button"
              onClick={() => demoLogin('FreshBrewer')}
              className="rounded-lg border border-slate-500/35 bg-slate-500/10 p-2 text-left hover:bg-slate-500/20 cursor-pointer"
            >
              <div className="flex items-center gap-1 text-xs font-bold text-slate-200">
                <UserPlus className="w-3.5 h-3.5" /> Newbie
              </div>
              <div className="text-[11px] text-slate-300 truncate">FreshBrewer</div>
              <div className="text-[10px] text-slate-500">6 Posts • Tier 2</div>
            </button>
          </div>
        </div>)}
    </>
  );
}
