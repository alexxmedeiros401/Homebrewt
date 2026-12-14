import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronDown,
  ChevronRight,
  Crown,
  Film,
  Flame,
  Image as ImageIcon,
  Layers,
  Lock,
  MessageSquare,
  Play,
  Plus,
  Sparkles,
  TrendingUp,
  Users,
} from 'lucide-react';
import { apiFetch, formatNumber, timeAgo } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { ForumIcon } from '../components/ForumIcon';
import { RolePill, UserAvatar, UsernameLink } from '../components/UserBadge';
import { MediaLightbox } from '../components/MediaLightbox';
import type { CategoryGroup, MediaItem, ThreadListItem, UserSummary } from '../../shared/types';

export function ForumHomePage() {
  const { user, openAuthModal } = useAuth();
  const [data, setData] = useState<{
    categories: CategoryGroup[];
    featured_threads: ThreadListItem[];
    latest_threads: ThreadListItem[];
    latest_media: MediaItem[];
    online_users: UserSummary[];
    profile_posts: any[];
    stats: any;
    marketplace_live: boolean;
  } | null>(null);
  const [loading, setLoading] = useState(true);
  const [collapsed, setCollapsed] = useState<Record<number, boolean>>({});
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  useEffect(() => {
    setLoading(true);
    apiFetch('/api/forums')
      .then((res) => setData(res))
      .finally(() => setLoading(false));
  }, [user?.id, user?.role]);

  if (loading || !data) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-36 rounded-xl bg-[#17171a] border border-[#2a2d38]" />
        <div className="h-64 rounded-xl bg-[#17171a] border border-[#2a2d38]" />
        <div className="h-64 rounded-xl bg-[#17171a] border border-[#2a2d38]" />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Top Brand Welcome & Quick Launch Bar */}
      <section className="rounded-xl border border-[#2f3342] bg-gradient-to-r from-[#17171a] via-[#1a1c23] to-[#171c16] p-4 sm:p-5 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-4">
          <img
            src="/brand/hb-icon.png"
            alt="Homebrewt Icon"
            className="w-14 h-14 rounded-xl border border-[#c2f538]/40 shadow-lg shrink-0"
          />
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg sm:text-xl font-black tracking-tight text-white">
                Homebrewt.com
              </h1>
              <span className="rounded bg-[#c2f538] px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#141518]">
                #1 AI-First Game Dev Forum
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
              Long-form AI game journeys, playable demos, 3D/2D/Audio pipelines, local-LLM NPCs, copyable Prompt Blueprints, and Steam growth teardowns — built like a true power forum.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <Link
            to="/new-thread"
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2f538] px-4 py-2 text-xs font-black text-[#141518] hover:bg-[#d2ff57]"
          >
            <Plus className="w-4 h-4" /> Start Thread / Devlog
          </Link>
          <Link
            to="/media"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#343849] bg-[#1e2029] px-3.5 py-2 text-xs font-bold text-white hover:border-[#c2f538]/60"
          >
            <Film className="w-4 h-4 text-[#c2f538]" /> Media Showcase
          </Link>
          <Link
            to="/blueprints"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#343849] bg-[#1e2029] px-3.5 py-2 text-xs font-bold text-white hover:border-[#c2f538]/60"
          >
            <Sparkles className="w-4 h-4 text-[#c2f538]" /> Prompt Library
          </Link>
        </div>
      </section>

      {/* Featured Visual Showcases Strip (Quick-Jump into Rich Media Threads!) */}
      {data.featured_threads.length > 0 && (
        <section>
          <div className="flex items-center justify-between mb-2">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5 text-[#c2f538]" /> Featured Builds, Pipelines & Journeys
            </h2>
            <Link to="/whats-new?tab=trending" className="text-xs font-semibold text-[#c2f538] hover:underline">
              View All Trending →
            </Link>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {data.featured_threads.slice(0, 4).map((t) => {
              const thumb =
                t.preview_media?.thumbnail_url ||
                (t.preview_media?.media_type === 'before_after'
                  ? t.preview_media.secondary_url || t.preview_media.url
                  : t.preview_media?.url);
              return (
                <Link
                  key={t.id}
                  to={`/t/${t.slug}`}
                  className="group rounded-xl border border-[#2c303e] bg-[#17171a] overflow-hidden hover:border-[#c2f538]/60 transition-all flex flex-col"
                >
                  <div className="relative h-32 bg-[#111319] overflow-hidden">
                    {thumb ? (
                      <img
                        src={thumb}
                        alt={t.title}
                        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#1b1f1a] to-[#14161e]">
                        <img src="/brand/hb-icon-cutout.png" alt="" className="h-10 opacity-40" />
                      </div>
                    )}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/15 to-transparent" />
                    <div className="absolute top-2 left-2 flex items-center gap-1">
                      {t.prefix && (
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider"
                          style={{ color: t.prefix.color, backgroundColor: t.prefix.bg_color }}
                        >
                          {t.prefix.name}
                        </span>
                      )}
                      {t.video_count ? (
                        <span className="rounded bg-black/80 border border-[#c2f538]/50 px-1.5 py-0.5 text-[10px] font-bold text-[#c2f538] inline-flex items-center gap-0.5">
                          <Play className="w-2.5 h-2.5 fill-current" /> Video
                        </span>
                      ) : null}
                    </div>
                    {t.progress_pct !== null && (
                      <div className="absolute bottom-2 left-2 right-2">
                        <div className="flex justify-between text-[10px] font-bold text-white mb-0.5">
                          <span>Devlog Progress</span>
                          <span className="text-[#c2f538]">{t.progress_pct}%</span>
                        </div>
                        <div className="h-1.5 rounded-full bg-black/70 overflow-hidden">
                          <div className="h-full bg-[#c2f538]" style={{ width: `${t.progress_pct}%` }} />
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="p-3 flex-1 flex flex-col justify-between gap-2">
                    <h3 className="text-xs font-bold text-white group-hover:text-[#c2f538] line-clamp-2 leading-snug">
                      {t.title}
                    </h3>
                    <div className="flex items-center justify-between text-[11px] text-slate-400">
                      <span className="truncate">by {t.author.username}</span>
                      <span className="shrink-0">
                        {formatNumber(t.view_count)} views • {t.reply_count} replies
                      </span>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}

      {/* Main 2-Column Classic Forum Grid (Categories Left + Live Widgets Sidebar Right) */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-start">
        {/* LEFT: Categorized Forum Tree (Classic BHW / XenForo Node List) */}
        <div className="xl:col-span-9 space-y-4">
          {data.categories.map((cat) => {
            const isCollapsed = Boolean(collapsed[cat.id]);
            const isVipCat = cat.min_role_read === 'jr_vip';
            return (
              <div
                key={cat.id}
                className={`rounded-xl border overflow-hidden ${
                  cat.is_marketplace
                    ? 'border-amber-500/35 bg-[#17171a]'
                    : isVipCat
                      ? 'border-sky-500/35 bg-[#17171a]'
                      : 'border-[#2c303e] bg-[#17171a]'
                }`}
              >
                {/* Category Header */}
                <button
                  onClick={() => setCollapsed((p) => ({ ...p, [cat.id]: !p[cat.id] }))}
                  className={`w-full flex items-center justify-between gap-3 px-4 py-3 text-left border-b cursor-pointer ${
                    cat.is_marketplace
                      ? 'bg-gradient-to-r from-amber-500/15 via-[#1c1a16] to-[#17171a] border-amber-500/25'
                      : isVipCat
                        ? 'bg-gradient-to-r from-sky-500/15 via-[#161b24] to-[#17171a] border-sky-500/25'
                        : 'bg-[#1d1f28] border-[#2b2f3d]'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h2 className="text-sm font-black uppercase tracking-wider text-white">{cat.name}</h2>
                      {cat.is_marketplace && !data.marketplace_live && (
                        <span className="rounded bg-amber-500/20 border border-amber-400/50 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-300">
                          Built • Not Live Yet (Pre-Launch Vault)
                        </span>
                      )}
                      {isVipCat && (
                        <span className="rounded bg-sky-500/20 border border-sky-400/50 px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-sky-300 inline-flex items-center gap-1">
                          <Crown className="w-3 h-3" /> Jr. VIP+
                        </span>
                      )}
                    </div>
                    {cat.description && (
                      <p className="text-xs text-slate-400 mt-0.5 truncate">{cat.description}</p>
                    )}
                  </div>
                  <span className="text-slate-400 shrink-0">
                    {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </span>
                </button>

                {/* Marketplace Pre-Launch Banner Inside Category */}
                {!isCollapsed && cat.is_marketplace && !data.marketplace_live && (
                  <div className="px-4 py-2.5 bg-amber-500/[0.06] border-b border-amber-500/20 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
                    <div className="text-amber-200 flex items-center gap-2">
                      <Lock className="w-4 h-4 text-amber-400 shrink-0" />
                      <span>
                        <strong>Marketplace is staged & locked before public launch.</strong>{' '}
                        {data.stats.staged_listings} seller listings are pre-staged in our staff review vault.
                      </span>
                    </div>
                    <Link
                      to="/marketplace"
                      className="rounded-md bg-amber-400 px-3 py-1 text-[11px] font-black text-[#141518] hover:bg-amber-300 shrink-0 text-center"
                    >
                      Open Pre-Launch Vault →
                    </Link>
                  </div>
                )}

                {/* Forum Boards List */}
                {!isCollapsed && (
                  <div className="divide-y divide-[#242733]">
                    {cat.forums.map((f) => {
                      const targetHref = f.is_marketplace && !data.marketplace_live ? '/marketplace' : `/f/${f.slug}`;
                      return (
                        <div
                          key={f.id}
                          className="grid grid-cols-1 md:grid-cols-12 gap-3 px-4 py-3.5 hover:bg-[#1d1f28]/80 transition-colors items-center"
                        >
                          {/* Icon + Board Title & Description */}
                          <div className="md:col-span-6 flex items-start gap-3 min-w-0">
                            <div
                              className={`w-10 h-10 rounded-lg border flex items-center justify-center shrink-0 mt-0.5 ${
                                !f.can_read
                                  ? 'border-sky-500/35 bg-sky-500/10 text-sky-400'
                                  : f.is_marketplace
                                    ? 'border-amber-500/35 bg-amber-500/10 text-amber-300'
                                    : 'border-[#c2f538]/25 bg-[#c2f538]/10 text-[#c2f538]'
                              }`}
                            >
                              {!f.can_read ? <Lock className="w-5 h-5" /> : <ForumIcon name={f.icon} className="w-5 h-5" />}
                            </div>
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-2 flex-wrap">
                                <Link
                                  to={targetHref}
                                  className="text-sm font-bold text-white hover:text-[#c2f538] transition-colors"
                                >
                                  {f.name}
                                </Link>
                                {!f.can_read && (
                                  <span className="rounded border border-sky-400/40 bg-sky-500/15 px-1.5 py-0.5 text-[10px] font-bold text-sky-300">
                                    Locked • {f.min_role_read.replace('_', ' ').toUpperCase()}
                                  </span>
                                )}
                                {f.is_marketplace && !data.marketplace_live && (
                                  <span className="rounded border border-amber-400/40 bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-bold text-amber-300">
                                    Pre-Launch
                                  </span>
                                )}
                              </div>
                              <p className="text-xs text-slate-400 mt-0.5 line-clamp-2 leading-relaxed">
                                {f.description}
                              </p>
                            </div>
                          </div>

                          {/* Threads & Messages Counters */}
                          <div className="md:col-span-2 flex md:justify-center gap-5 text-xs">
                            <div className="text-left md:text-center">
                              <div className="font-bold text-white">{formatNumber(f.thread_count)}</div>
                              <div className="text-[10px] uppercase tracking-wider text-slate-500">Threads</div>
                            </div>
                            <div className="text-left md:text-center">
                              <div className="font-bold text-slate-200">{formatNumber(f.post_count)}</div>
                              <div className="text-[10px] uppercase tracking-wider text-slate-500">Posts</div>
                            </div>
                          </div>

                          {/* Latest Post Column (Classic BHW Node Stat) */}
                          <div className="md:col-span-4 min-w-0">
                            {!f.can_read ? (
                              <div className="rounded-lg border border-sky-500/20 bg-sky-950/20 px-3 py-2 text-xs text-sky-300 flex items-center justify-between gap-2">
                                <span>Private VIP discussions</span>
                                <Link to="/upgrades" className="font-bold underline hover:text-white shrink-0">
                                  Unlock →
                                </Link>
                              </div>
                            ) : f.is_marketplace && !data.marketplace_live ? (
                              <div className="rounded-lg border border-amber-500/20 bg-amber-950/15 px-3 py-2 text-xs text-amber-200/80">
                                Staged for Launch • Apply to be a Founding Seller
                              </div>
                            ) : f.last_post ? (
                              <div className="flex items-center gap-2.5 min-w-0">
                                <UserAvatar
                                  username={f.last_post.author_username}
                                  role={f.last_post.author_role}
                                  size="sm"
                                />
                                <div className="min-w-0 flex-1">
                                  <Link
                                    to={`/t/${f.last_post.thread_slug}`}
                                    className="block text-xs font-semibold text-slate-100 hover:text-[#c2f538] truncate"
                                    title={f.last_post.thread_title}
                                  >
                                    {f.last_post.prefix_name && (
                                      <span
                                        className="inline-block mr-1.5 rounded px-1 py-0.2 text-[9px] font-black uppercase align-middle"
                                        style={{
                                          color: f.last_post.prefix_color || '#141518',
                                          backgroundColor: f.last_post.prefix_bg || '#c2f538',
                                        }}
                                      >
                                        {f.last_post.prefix_name}
                                      </span>
                                    )}
                                    {f.last_post.thread_title}
                                  </Link>
                                  <div className="text-[11px] text-slate-400 flex items-center gap-1.5 mt-0.5 truncate">
                                    <UsernameLink
                                      username={f.last_post.author_username}
                                      role={f.last_post.author_role}
                                    />
                                    <span>•</span>
                                    <span>{timeAgo(f.last_post.created_at)}</span>
                                  </div>
                                </div>
                              </div>
                            ) : (
                              <div className="text-xs text-slate-500 italic">No threads yet — start the first one!</div>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* RIGHT SIDEBAR: Live Stats, Member Progress, Latest Media, Latest Posts, Online Now */}
        <aside className="xl:col-span-3 space-y-4">
          {/* Logged-in User Rank & Jr. VIP Progress Card OR Guest CTA */}
          {user ? (
            <div className="hb-card p-4 space-y-3">
              <div className="flex items-center gap-3">
                <UserAvatar username={user.username} role={user.role} size="md" isOnline />
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <UsernameLink username={user.username} role={user.role} isVerifiedDev={user.is_verified_dev} />
                    <RolePill role={user.role} compact />
                  </div>
                  <div className="text-xs text-slate-400">{user.rank.title} • Level {user.rank.level}</div>
                </div>
              </div>

              <div className="grid grid-cols-4 gap-1.5 text-center">
                <div className="rounded-md bg-[#121318] border border-[#272a36] py-1.5">
                  <div className="text-xs font-extrabold text-white">{user.post_count}</div>
                  <div className="text-[9px] text-slate-500 uppercase">Posts</div>
                </div>
                <div className="rounded-md bg-[#121318] border border-[#272a36] py-1.5">
                  <div className="text-xs font-extrabold text-[#c2f538]">{user.reaction_score}</div>
                  <div className="text-[9px] text-slate-500 uppercase">React</div>
                </div>
                <div className="rounded-md bg-[#121318] border border-[#272a36] py-1.5">
                  <div className="text-xs font-extrabold text-sky-300">+{user.reputation_score}</div>
                  <div className="text-[9px] text-slate-500 uppercase">Rep</div>
                </div>
                <div className="rounded-md bg-[#121318] border border-[#272a36] py-1.5">
                  <div className="text-xs font-extrabold text-amber-300">{user.trophy_points}</div>
                  <div className="text-[9px] text-slate-500 uppercase">Pts</div>
                </div>
              </div>

              {user.rank.nextTitle && (
                <div>
                  <div className="flex justify-between text-[11px] mb-1">
                    <span className="text-slate-400">Next Rank: <strong className="text-white">{user.rank.nextTitle}</strong></span>
                    <span className="font-bold text-[#c2f538]">{user.rank.progressPct}%</span>
                  </div>
                  <div className="h-1.5 rounded-full bg-[#101116] overflow-hidden">
                    <div className="h-full bg-[#c2f538]" style={{ width: `${user.rank.progressPct}%` }} />
                  </div>
                </div>
              )}

              <Link
                to="/upgrades"
                className="block text-center rounded-lg border border-sky-400/40 bg-sky-500/10 py-1.5 text-xs font-bold text-sky-300 hover:bg-sky-500/20"
              >
                {user.role_meta.canAccessJrVip ? 'VIP Perks & Rank Ladder →' : 'Track Jr. VIP Eligibility →'}
              </Link>
            </div>
          ) : (
            <div className="hb-card p-4 space-y-3 border-[#c2f538]/35 bg-gradient-to-b from-[#1a1f16] to-[#17171a]">
              <h3 className="text-sm font-black text-white">Join Homebrewt.com</h3>
              <p className="text-xs text-slate-300 leading-relaxed">
                Track your posts & reputation, share AI game devlogs with videos, copy Prompt Blueprints, and unlock Jr. VIP perks.
              </p>
              <div className="flex gap-2">
                <button
                  onClick={() => openAuthModal('register')}
                  className="flex-1 rounded-lg bg-[#c2f538] py-2 text-xs font-black text-[#141518] hover:bg-[#d2ff57] cursor-pointer"
                >
                  Register Free
                </button>
                <button
                  onClick={() => openAuthModal('login')}
                  className="flex-1 rounded-lg border border-[#343849] bg-[#1f212b] py-2 text-xs font-bold text-white hover:bg-[#272a37] cursor-pointer"
                >
                  Log In
                </button>
              </div>
            </div>
          )}

          {/* Latest Showcase Media Strip (Click straight into Lightbox!) */}
          <div className="hb-card overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-[#282b37] bg-[#1c1e26] flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-white flex items-center gap-1.5">
                <Film className="w-3.5 h-3.5 text-[#c2f538]" /> Hot Media Clips
              </span>
              <Link to="/media" className="text-[11px] font-semibold text-[#c2f538] hover:underline">
                All ({data.stats.media})
              </Link>
            </div>
            <div className="p-2.5 grid grid-cols-2 gap-2">
              {data.latest_media.slice(0, 4).map((m, idx) => {
                const thumb = m.thumbnail_url || (m.media_type === 'before_after' ? m.secondary_url || m.url : m.url);
                return (
                  <button
                    key={m.id}
                    onClick={() => setLightboxIdx(idx)}
                    className="group relative aspect-video rounded-lg overflow-hidden border border-[#2e3240] bg-black cursor-pointer text-left"
                  >
                    <img
                      src={thumb}
                      alt={m.title || ''}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                    <span className="absolute top-1 right-1 rounded bg-black/75 p-1 text-[#c2f538]">
                      {m.media_type === 'video' ? (
                        <Play className="w-2.5 h-2.5 fill-current" />
                      ) : m.media_type === 'before_after' ? (
                        <Layers className="w-2.5 h-2.5" />
                      ) : (
                        <ImageIcon className="w-2.5 h-2.5" />
                      )}
                    </span>
                    <div className="absolute bottom-1 left-1.5 right-1.5 text-[10px] font-semibold text-white truncate">
                      {m.title || m.thread_title}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Latest Active Threads */}
          <div className="hb-card overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-[#282b37] bg-[#1c1e26] flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-white flex items-center gap-1.5">
                <TrendingUp className="w-3.5 h-3.5 text-[#c2f538]" /> Latest Activity
              </span>
              <Link to="/whats-new" className="text-[11px] font-semibold text-[#c2f538] hover:underline">
                More
              </Link>
            </div>
            <div className="divide-y divide-[#252834]">
              {data.latest_threads.slice(0, 6).map((t) => (
                <div key={t.id} className="px-3.5 py-2.5 hover:bg-[#1d1f28]">
                  <Link
                    to={`/t/${t.slug}`}
                    className="text-xs font-semibold text-slate-100 hover:text-[#c2f538] line-clamp-2 leading-snug"
                  >
                    {t.title}
                  </Link>
                  <div className="mt-1 flex items-center justify-between text-[11px] text-slate-500">
                    <span>{t.last_poster?.username || t.author.username}</span>
                    <span>{timeAgo(t.last_post_at)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Latest Profile Status Posts (Classic XenForo/BHW Widget) */}
          <div className="hb-card overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-[#282b37] bg-[#1c1e26]">
              <span className="text-xs font-extrabold uppercase tracking-wider text-white flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-[#c2f538]" /> Latest Status Posts
              </span>
            </div>
            <div className="divide-y divide-[#252834]">
              {data.profile_posts.map((pp) => (
                <div key={pp.id} className="px-3.5 py-2.5 text-xs">
                  <div className="flex items-center gap-1 flex-wrap">
                    <UsernameLink username={pp.author_username} role={pp.author_role} />
                    {pp.author_username !== pp.target_username && (
                      <>
                        <span className="text-slate-500">→</span>
                        <UsernameLink username={pp.target_username} role={pp.target_role} />
                      </>
                    )}
                    <span className="text-[10px] text-slate-500 ml-auto">{timeAgo(pp.created_at)}</span>
                  </div>
                  <p className="text-slate-300 mt-1 leading-relaxed">{pp.content}</p>
                </div>
              ))}
            </div>
          </div>

          {/* Members Online Now */}
          <div className="hb-card overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-[#282b37] bg-[#1c1e26] flex items-center justify-between">
              <span className="text-xs font-extrabold uppercase tracking-wider text-white flex items-center gap-1.5">
                <Users className="w-3.5 h-3.5 text-[#c2f538]" /> Members Online
              </span>
              <span className="text-[11px] font-bold text-[#c2f538]">
                {data.stats.online_count} + {data.stats.guest_count} guests
              </span>
            </div>
            <div className="p-3.5 flex flex-wrap gap-x-2.5 gap-y-1 text-xs leading-relaxed">
              {data.online_users.map((u) => (
                <UsernameLink key={u.id} username={u.username} role={u.role} />
              ))}
            </div>
          </div>

          {/* Forum Statistics */}
          <div className="hb-card overflow-hidden">
            <div className="px-3.5 py-2.5 border-b border-[#282b37] bg-[#1c1e26]">
              <span className="text-xs font-extrabold uppercase tracking-wider text-white">Forum Statistics</span>
            </div>
            <div className="p-3.5 space-y-2 text-xs">
              <div className="flex justify-between">
                <span className="text-slate-400">Threads</span>
                <span className="font-bold text-white">{formatNumber(data.stats.threads)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Messages / Posts</span>
                <span className="font-bold text-white">{formatNumber(data.stats.posts)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Members</span>
                <span className="font-bold text-white">{formatNumber(data.stats.members)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Media Showcases</span>
                <span className="font-bold text-[#c2f538]">{formatNumber(data.stats.media)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-400">Prompt Blueprints</span>
                <span className="font-bold text-[#c2f538]">{formatNumber(data.stats.blueprints)}</span>
              </div>
              {data.stats.newest_member && (
                <div className="flex justify-between pt-2 border-t border-[#262a36]">
                  <span className="text-slate-400">Newest Brewer</span>
                  <UsernameLink
                    username={data.stats.newest_member.username}
                    role={data.stats.newest_member.role}
                  />
                </div>
              )}
            </div>
          </div>
        </aside>
      </div>

      {lightboxIdx !== null && (
        <MediaLightbox
          items={data.latest_media}
          index={lightboxIdx}
          onClose={() => setLightboxIdx(null)}
          onChangeIndex={(i) => setLightboxIdx(i)}
        />
      )}
    </div>
  );
}
