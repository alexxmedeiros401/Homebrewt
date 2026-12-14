import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, CheckCircle2, Crown, Lock, ShieldCheck, Sparkles, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch } from '../lib/api';

const RANK_LADDER = [
  { level: 1, title: 'Lurker', posts: 0, reactions: 0, color: '#9ca3af', perk: 'Read public boards, bookmark threads, copy Blueprints' },
  { level: 2, title: 'Newbie Brewer', posts: 5, reactions: 0, color: '#d4d4d8', perk: 'Vote in polls, submit Playtest Scorecards, rate AI Radar tools' },
  { level: 3, title: 'Apprentice Dev', posts: 15, reactions: 5, color: '#34d399', perk: 'Unlock Profile Status updates & 25MB video/image uploads' },
  { level: 4, title: 'Indie Builder', posts: 40, reactions: 15, color: '#2dd4bf', perk: 'Give ±1 Reputation & host official Playtest Lab threads' },
  { level: 5, title: 'Pipeline Architect', posts: 100, reactions: 40, color: '#60a5fa', perk: 'Eligible for Jr. VIP upgrade & Founding Marketplace Seller track' },
  { level: 6, title: 'Master Brewer', posts: 250, reactions: 120, color: '#a78bfa', perk: 'Priority showcase features & Community Review Copy priority' },
  { level: 7, title: 'AI Game Legend', posts: 500, reactions: 300, color: '#c2f538', perk: 'Hall of Fame title & Executive VIP nomination eligibility' },
];

export function UpgradesPage() {
  const { user, openAuthModal, refreshMe, toast } = useAuth();
  const [upgrading, setUpgrading] = useState(false);

  const elig = user?.jr_vip_eligibility;

  const handleClaimJrVip = async () => {
    setUpgrading(true);
    try {
      const res = await apiFetch('/api/auth/upgrade-jrvip', { method: 'POST' });
      toast(res.message, 'success');
      await refreshMe();
    } catch (e: any) {
      toast(e.message, 'error');
    } finally {
      setUpgrading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <section className="rounded-2xl border border-sky-500/35 bg-gradient-to-r from-[#131a24] via-[#17171a] to-[#191f16] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="space-y-2 max-w-2xl">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-400/15 border border-sky-400/40 px-3 py-1 text-xs font-black uppercase tracking-wider text-sky-300">
            <Crown className="w-3.5 h-3.5" /> True Forum Progression
          </span>
          <h1 className="text-2xl sm:text-3xl font-black text-white">
            Membership Levels, Automatic Ranks & Jr. VIP
          </h1>
          <p className="text-sm text-slate-300 leading-relaxed">
            Just like classic BlackHatWorld, your reputation on Homebrewt.com is earned through real posts, helpful reactions, and shipped devlogs — never pay-to-spam.
          </p>
        </div>

        {user && (
          <div className="rounded-xl border border-[#2f3445] bg-[#12141b] p-4 min-w-[260px] space-y-2">
            <div className="text-xs text-slate-400">Your Current Standing</div>
            <div className="flex items-center justify-between">
              <span className="text-base font-black text-white">{user.rank.title}</span>
              <span className="text-xs font-bold text-[#c2f538]">Level {user.rank.level}/7</span>
            </div>
            <div className="h-2 rounded-full bg-[#1e212c] overflow-hidden">
              <div className="h-full bg-[#c2f538]" style={{ width: `${user.rank.progressPct}%` }} />
            </div>
            <div className="text-[11px] text-slate-400 flex justify-between">
              <span>{user.post_count} posts</span>
              <span>{user.rank.nextTitle ? `Next: ${user.rank.nextTitle}` : 'Max Activity Rank!'}</span>
            </div>
          </div>
        )}
      </section>

      {/* Jr. VIP Eligibility Tracker */}
      <section className="hb-card p-5 border-sky-500/35 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-white flex items-center gap-2">
              <Crown className="w-5 h-5 text-sky-400" /> Jr. VIP Qualification Checklist
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Unlocks the private Jr. VIP Lounge, Pipeline Vault, Signature Banners, 100MB Video Uploads, Thread Bump, ±2 Rep Power, and Marketplace Seller Eligibility.
            </p>
          </div>

          {user ? (
            elig?.alreadyVip ? (
              <Link
                to="/f/jr-vip-lounge"
                className="rounded-lg bg-sky-400 px-4 py-2 text-xs font-black text-[#111318] hover:bg-sky-300 shrink-0"
              >
                Enter Jr. VIP Lounge →
              </Link>
            ) : elig?.eligible ? (
              <button
                onClick={handleClaimJrVip}
                disabled={upgrading}
                className="rounded-lg bg-[#c2f538] px-4 py-2 text-xs font-black text-[#141518] hover:bg-[#d2ff57] cursor-pointer shrink-0"
              >
                {upgrading ? 'Upgrading...' : 'Unlock Jr. VIP Now!'}
              </button>
            ) : (
              <span className="rounded-lg border border-sky-500/30 bg-sky-500/10 px-3 py-2 text-xs font-bold text-sky-300 shrink-0">
                Keep Brewing to Qualify
              </span>
            )
          ) : (
            <button
              onClick={() => openAuthModal('register')}
              className="rounded-lg bg-[#c2f538] px-4 py-2 text-xs font-black text-[#141518] cursor-pointer"
            >
              Register to Track Progress
            </button>
          )}
        </div>

        {elig && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
            {[
              {
                label: 'Forum Messages',
                cur: elig.postsCurrent,
                req: elig.postsRequired,
                ok: elig.postsCurrent >= elig.postsRequired,
              },
              {
                label: 'Reaction Score',
                cur: elig.reactionsCurrent,
                req: elig.reactionsRequired,
                ok: elig.reactionsCurrent >= elig.reactionsRequired,
              },
              {
                label: 'Account Age (Days)',
                cur: elig.daysCurrent,
                req: elig.daysRequired,
                ok: elig.daysCurrent >= elig.daysRequired,
              },
              {
                label: 'Active Warnings',
                cur: elig.warningsCurrent,
                req: elig.maxWarningsAllowed,
                ok: elig.warningsCurrent <= elig.maxWarningsAllowed,
                invert: true,
              },
            ].map((item) => (
              <div
                key={item.label}
                className={`rounded-xl border p-3.5 ${
                  item.ok ? 'border-emerald-500/40 bg-emerald-500/[0.06]' : 'border-[#2f3444] bg-[#13151c]'
                }`}
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-slate-400 font-semibold">{item.label}</span>
                  {item.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                  ) : (
                    <XCircle className="w-4 h-4 text-slate-500" />
                  )}
                </div>
                <div className="text-lg font-black text-white">
                  {item.cur}{' '}
                  <span className="text-xs font-normal text-slate-500">
                    / {item.invert ? `max ${item.req}` : item.req}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Tier Comparison Cards */}
      <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {[
          {
            name: 'Standard Member',
            badge: 'Free • Auto-Ranked',
            color: '#d4d8e8',
            border: 'border-[#2f3444]',
            features: [
              'All public AI Game Dev boards',
              '25MB image & gameplay video uploads',
              '±1 Reputation voting power',
              'Full Prompt Blueprint copying & bookmarks',
              'Automatic 7-tier post rank progression',
            ],
          },
          {
            name: 'Verified Studio',
            badge: 'Indie Teams & Toolmakers',
            color: '#c2f538',
            border: 'border-[#c2f538]/40',
            features: [
              'Electric Lime username & Studio badge',
              'Signature links to your Steam/Itch page',
              '75MB video uploads & Thread Bump',
              '±2 Reputation voting power',
              'Eligible to list official Studio tools on Marketplace launch',
            ],
          },
          {
            name: 'Jr. VIP',
            badge: '100+ Posts & 60+ Days',
            color: '#38bdf8',
            border: 'border-sky-400/50',
            highlight: true,
            features: [
              'Iconic Cyan Jr. VIP username & banner',
              'Access to private Jr. VIP Lounge & Pipeline Vault',
              'Full Signature links & Custom User Title',
              '100MB 4K clip uploads & 24h Thread Bump',
              '±2 Rep Power + Marketplace BST Seller Rights',
            ],
          },
          {
            name: 'Executive VIP',
            badge: 'Invite / Merit Elite',
            color: '#fbbf24',
            border: 'border-amber-400/50',
            features: [
              'Gold Executive VIP badge & priority support',
              'All private VIP Vaults & Beta Test rooms',
              '200MB high-bitrate gameplay video uploads',
              '±3 Reputation voting power',
              'Direct feature & roadmap council access',
            ],
          },
        ].map((tier) => (
          <div
            key={tier.name}
            className={`hb-card p-5 flex flex-col justify-between space-y-4 ${tier.border} ${
              tier.highlight ? 'bg-gradient-to-b from-sky-950/25 to-[#17171a]' : ''
            }`}
          >
            <div className="space-y-3">
              <div>
                <span
                  className="text-[10px] font-black uppercase tracking-wider"
                  style={{ color: tier.color }}
                >
                  {tier.badge}
                </span>
                <h3 className="text-lg font-black text-white mt-0.5">{tier.name}</h3>
              </div>
              <ul className="space-y-2 text-xs text-slate-300">
                {tier.features.map((f) => (
                  <li key={f} className="flex items-start gap-2">
                    <Sparkles className="w-3.5 h-3.5 shrink-0 mt-0.5" style={{ color: tier.color }} />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>
            <div className="pt-3 border-t border-[#262a36] text-[11px] text-slate-400 flex items-center gap-1.5">
              {tier.name === 'Executive VIP' ? <Lock className="w-3.5 h-3.5 text-amber-400" /> : <ShieldCheck className="w-3.5 h-3.5 text-[#c2f538]" />}
              {tier.name === 'Executive VIP'
                ? 'Awarded by Staff & Executive Council vote'
                : 'Tracked automatically on your Member Profile'}
            </div>
          </div>
        ))}
      </section>

      {/* 7-Tier Automatic Post Rank Ladder */}
      <section className="hb-card overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#292d3a] bg-[#1c1f28] flex items-center gap-2">
          <Award className="w-4 h-4 text-[#c2f538]" />
          <h2 className="text-sm font-black uppercase tracking-wider text-white">
            Automatic Activity Rank Ladder (Post & Reaction Tracking)
          </h2>
        </div>
        <div className="divide-y divide-[#252834]">
          {RANK_LADDER.map((r) => {
            const reached = user && user.rank.level >= r.level;
            return (
              <div
                key={r.level}
                className={`grid grid-cols-1 md:grid-cols-12 gap-3 px-5 py-3.5 items-center text-xs ${
                  reached ? 'bg-[#c2f538]/[0.04]' : ''
                }`}
              >
                <div className="md:col-span-3 flex items-center gap-2.5">
                  <span className="w-7 h-7 rounded-md bg-[#12141b] border border-[#2f3444] flex items-center justify-center font-mono font-black text-slate-300">
                    L{r.level}
                  </span>
                  <span className="font-black text-sm" style={{ color: r.color }}>
                    {r.title}
                  </span>
                </div>
                <div className="md:col-span-3 font-mono text-slate-300">
                  {r.posts}+ posts • {r.reactions}+ reactions
                </div>
                <div className="md:col-span-5 text-slate-400">{r.perk}</div>
                <div className="md:col-span-1 text-right">
                  {reached ? (
                    <span className="text-[11px] font-bold text-[#c2f538]">Unlocked</span>
                  ) : (
                    <span className="text-[11px] text-slate-600">—</span>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
