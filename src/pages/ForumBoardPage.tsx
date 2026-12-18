import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import {
  CheckCircle2,
  ChevronRight,
  Crown,
  Film,
  Flame,
  Image as ImageIcon,
  Lock,
  Pin,
  Plus,
  Search,
  Trophy,
} from 'lucide-react';
import { apiFetch, formatNumber, timeAgo } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { UserAvatar, UsernameLink } from '../components/UserBadge';
import type { PrefixItem, ThreadListItem } from '../../shared/types';

export function ForumBoardPage() {
  const { slug } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, openAuthModal } = useAuth();

  const [data, setData] = useState<any>(null);
  const [restricted, setRestricted] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const page = Number(searchParams.get('page') || 1);
  const prefix = searchParams.get('prefix') || '';
  const sort = searchParams.get('sort') || 'latest';
  const hasMedia = searchParams.get('has_media') === '1';
  const solvedOnly = searchParams.get('solved') === '1';
  const q = searchParams.get('q') || '';
  const [qInput, setQInput] = useState(q);

  useEffect(() => {
    setLoading(true);
    setRestricted(null);
    const params = new URLSearchParams();
    params.set('page', String(page));
    if (prefix) params.set('prefix', prefix);
    if (sort) params.set('sort', sort);
    if (hasMedia) params.set('has_media', '1');
    if (solvedOnly) params.set('solved', '1');
    if (q) params.set('q', q);

    apiFetch(`/api/forums/${slug}?${params.toString()}`)
      .then((res) => {
        setData(res);
        if (res.forum?.min_role_read === 'guest' && res.forum.category_read === 'guest') {
          window.dispatchEvent(new CustomEvent('hb-public-page', { detail: '/f/' + slug }));
        }
      })
      .catch((err) => {
        if (err.status === 403) setRestricted(err.data);
        else setData(null);
      })
      .finally(() => setLoading(false));
  }, [slug, page, prefix, sort, hasMedia, solvedOnly, q, user?.id, user?.role]);

  const setParam = (key: string, val: string | null) => {
    const next = new URLSearchParams(searchParams);
    if (!val) next.delete(key);
    else next.set(key, val);
    next.delete('page');
    setSearchParams(next);
  };

  if (loading) {
    return <div className="h-96 rounded-xl bg-[#17171a] border border-[#2a2d38] animate-pulse" />;
  }

  if (restricted) {
    return (
      <div className="max-w-2xl mx-auto my-12 hb-card p-8 text-center space-y-4 border-sky-500/40">
        <div className="w-14 h-14 mx-auto rounded-2xl bg-sky-500/15 border border-sky-400/40 flex items-center justify-center text-sky-300">
          <Crown className="w-7 h-7" />
        </div>
        <h1 className="text-xl font-black text-white">{restricted.forum?.name || 'Restricted VIP Section'}</h1>
        <p className="text-sm text-slate-300">
          This private board is reserved for <strong className="text-sky-300">Jr. VIP, Executive VIP, and Staff</strong> members.
          See membership details to check your progress toward Jr. VIP.
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <Link
            to="/upgrades"
            className="rounded-lg bg-[#c2f538] px-5 py-2.5 text-xs font-black text-[#141518] hover:bg-[#d2ff57]"
          >
            View Jr. VIP Eligibility & Perks
          </Link>
          {!user && (
            <button
              onClick={() => openAuthModal('login')}
              className="rounded-lg border border-[#343849] bg-[#1e2029] px-5 py-2.5 text-xs font-bold text-white cursor-pointer"
            >
              Log In
            </button>
          )}
        </div>
      </div>
    );
  }

  if (!data) {
    return (
      <div className="hb-card p-10 text-center">
        <h1 className="text-lg font-bold text-white">Forum not found</h1>
        <Link to="/" className="text-xs text-[#c2f538] hover:underline mt-2 inline-block">
          ← Back to Forum Index
        </Link>
      </div>
    );
  }

  const { forum, threads, prefixes, pagination } = data as {
    forum: any;
    threads: ThreadListItem[];
    prefixes: PrefixItem[];
    pagination: { page: number; total_pages: number; total: number };
  };

  const pinnedThreads = threads.filter((t) => t.is_pinned);
  const normalThreads = threads.filter((t) => !t.is_pinned);

  const renderThreadRow = (t: ThreadListItem) => {
    const thumb =
      t.preview_media?.thumbnail_url ||
      (t.preview_media?.media_type === 'before_after'
        ? t.preview_media.secondary_url || t.preview_media.url
        : t.preview_media?.media_type === 'image' ? t.preview_media.url : null);

    return (
      <div
        key={t.id}
        className={`grid grid-cols-1 lg:grid-cols-12 gap-3 px-4 py-3.5 items-center hover:bg-[#1e202a] transition-colors ${
          t.is_pinned ? 'bg-[#c2f538]/[0.03]' : ''
        }`}
      >
        {/* Main Thread Info */}
        <div className="lg:col-span-7 flex items-start gap-3 min-w-0">
          <UserAvatar username={t.author.username} url={t.author.avatar_url} role={t.author.role} size="sm" isOnline={t.author.is_online} />
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-1.5 flex-wrap">
              {t.is_pinned && (
                <span title="Pinned Thread" className="text-[#c2f538]">
                  <Pin className="w-3.5 h-3.5" />
                </span>
              )}
              {t.is_locked && (
                <span title="Locked Thread" className="text-rose-400">
                  <Lock className="w-3.5 h-3.5" />
                </span>
              )}
              {t.is_solved && (
                <span className="inline-flex items-center gap-0.5 rounded bg-emerald-500/20 border border-emerald-400/40 px-1.5 py-0.5 text-[10px] font-bold text-emerald-300">
                  <CheckCircle2 className="w-3 h-3" /> SOLVED
                </span>
              )}
              {t.prefix && (
                <button
                  onClick={() => setParam('prefix', prefix === t.prefix!.slug ? null : t.prefix!.slug)}
                  className="rounded px-1.5 py-0.5 text-[10px] font-black uppercase tracking-wider cursor-pointer hover:brightness-110"
                  style={{ color: t.prefix.color, backgroundColor: t.prefix.bg_color }}
                >
                  {t.prefix.name}
                </button>
              )}
              <Link
                to={`/t/${t.slug}`}
                className="text-sm font-bold text-white hover:text-[#c2f538] transition-colors leading-snug"
              >
                {t.title}
              </Link>
            </div>

            {/* Secondary Meta Row */}
            <div className="mt-1 flex items-center flex-wrap gap-x-2.5 gap-y-1 text-xs text-slate-400">
              <span>
                by <UsernameLink username={t.author.username} role={t.author.role} isVerifiedDev={t.author.is_verified_dev} />
              </span>
              <span>•</span>
              <span>{timeAgo(t.created_at)}</span>
              {t.engine && (
                <span className="rounded bg-[#242733] border border-[#34394a] px-1.5 py-0.2 text-[10px] font-semibold text-slate-300">
                  {t.engine}
                </span>
              )}
              {t.bounty_points > 0 && (
                <span className="inline-flex items-center gap-1 rounded bg-amber-500/15 border border-amber-400/40 px-1.5 py-0.2 text-[10px] font-bold text-amber-300">
                  <Trophy className="w-2.5 h-2.5" /> {t.bounty_points} Bounty
                </span>
              )}
              {(t.image_count || 0) > 0 && (
                <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-sky-300">
                  <ImageIcon className="w-3 h-3" /> {t.image_count}
                </span>
              )}
              {(t.video_count || 0) > 0 && (
                <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-[#c2f538]">
                  <Film className="w-3 h-3" /> {t.video_count} video{(t.video_count || 0) > 1 ? 's' : ''}
                </span>
              )}
            </div>

            {/* Devlog Progress Pill */}
            {t.progress_pct !== null && (
              <div className="mt-1.5 flex items-center gap-2 max-w-xs">
                <div className="flex-1 h-1.5 rounded-full bg-[#101116] overflow-hidden">
                  <div className="h-full bg-[#c2f538]" style={{ width: `${t.progress_pct}%` }} />
                </div>
                <span className="text-[10px] font-bold text-[#c2f538]">{t.progress_pct}% shipped</span>
              </div>
            )}
          </div>

          {thumb && (
            <Link
              to={`/t/${t.slug}`}
              className="hidden sm:block w-20 h-13 rounded-md overflow-hidden border border-[#323646] shrink-0 bg-black"
            >
              <img src={thumb} alt="" className="w-full h-full object-cover" />
            </Link>
          )}
        </div>

        {/* Replies / Views / Reactions */}
        <div className="lg:col-span-2 flex lg:justify-center gap-4 text-xs">
          <div className="text-left lg:text-center">
            <div className="font-bold text-white">{formatNumber(t.reply_count)}</div>
            <div className="text-[10px] text-slate-500 uppercase">Replies</div>
          </div>
          <div className="text-left lg:text-center">
            <div className="font-bold text-slate-300">{formatNumber(t.view_count)}</div>
            <div className="text-[10px] text-slate-500 uppercase">Views</div>
          </div>
          <div className="text-left lg:text-center">
            <div className="font-bold text-[#c2f538]">{formatNumber(t.reaction_count)}</div>
            <div className="text-[10px] text-slate-500 uppercase">React</div>
          </div>
        </div>

        {/* Last Post */}
        <div className="lg:col-span-3 flex items-center lg:justify-end gap-2 text-xs text-slate-400">
          {t.last_poster && (
            <div className="text-left lg:text-right min-w-0">
              <div className="truncate">
                <UsernameLink username={t.last_poster.username} role={t.last_poster.role} />
              </div>
              <div className="text-[11px] text-slate-500">{timeAgo(t.last_post_at)}</div>
            </div>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      {/* Breadcrumb */}
      <div className="flex items-center gap-1.5 text-xs text-slate-400 flex-wrap">
        <Link to="/" className="hover:text-[#c2f538]">Forums</Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <span>{forum.category_name}</span>
        <ChevronRight className="w-3.5 h-3.5" />
        <span className="text-white font-semibold">{forum.name}</span>
      </div>

      {/* Board Header */}
      <div className="hb-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-black text-white">{forum.name}</h1>
          <p className="text-xs sm:text-sm text-slate-400 mt-1">{forum.description}</p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {forum.can_post ? (
            <Link
              to={`/new-thread?forum=${forum.id}`}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2f538] px-4 py-2 text-xs font-black text-[#141518] hover:bg-[#d2ff57]"
            >
              <Plus className="w-4 h-4" /> Post Thread
            </Link>
          ) : !user ? (
            <button
              onClick={() => openAuthModal('login')}
              className="rounded-lg bg-[#c2f538] px-4 py-2 text-xs font-black text-[#141518] cursor-pointer"
            >
              Log In to Post
            </button>
          ) : null}
        </div>
      </div>

      {/* Prefix Filter Pills + Sort Toolbar */}
      <div className="hb-card p-3 space-y-2.5">
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            onClick={() => setParam('prefix', null)}
            className={`rounded px-2 py-1 text-[11px] font-bold cursor-pointer ${
              !prefix ? 'bg-[#c2f538] text-[#141518]' : 'bg-[#222530] text-slate-300 hover:text-white'
            }`}
          >
            All Prefixes
          </button>
          {prefixes.slice(0, 12).map((p) => (
            <button
              key={p.id}
              onClick={() => setParam('prefix', prefix === p.slug ? null : p.slug)}
              className={`rounded px-2 py-1 text-[10px] font-black uppercase tracking-wider cursor-pointer transition-opacity ${
                prefix === p.slug ? 'ring-2 ring-white' : 'opacity-80 hover:opacity-100'
              }`}
              style={{ color: p.color, backgroundColor: p.bg_color }}
            >
              {p.name}
            </button>
          ))}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-2 border-t border-[#262a36]">
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={sort}
              onChange={(e) => setParam('sort', e.target.value)}
              className="rounded-md border border-[#323647] bg-[#121318] px-2.5 py-1.5 text-xs text-white focus:border-[#c2f538] focus:outline-none"
            >
              <option value="latest">Sort: Last Reply / Bumped</option>
              <option value="newest">Sort: Newest Threads</option>
              <option value="views">Sort: Most Views</option>
              <option value="replies">Sort: Most Replies</option>
              <option value="reactions">Sort: Most Reactions</option>
            </select>

            <button
              onClick={() => setParam('has_media', hasMedia ? null : '1')}
              className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                hasMedia
                  ? 'border-[#c2f538] bg-[#c2f538]/15 text-[#c2f538]'
                  : 'border-[#323647] bg-[#121318] text-slate-300'
              }`}
            >
              <Film className="w-3.5 h-3.5" /> Has Pics / Videos
            </button>

            <button
              onClick={() => setParam('solved', solvedOnly ? null : '1')}
              className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                solvedOnly
                  ? 'border-emerald-400 bg-emerald-500/15 text-emerald-300'
                  : 'border-[#323647] bg-[#121318] text-slate-300'
              }`}
            >
              <CheckCircle2 className="w-3.5 h-3.5" /> Solved Only
            </button>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              setParam('q', qInput.trim() || null);
            }}
            className="relative"
          >
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              value={qInput}
              onChange={(e) => setQInput(e.target.value)}
              placeholder="Filter this board..."
              className="rounded-md border border-[#323647] bg-[#121318] pl-8 pr-3 py-1.5 text-xs text-white focus:border-[#c2f538] focus:outline-none w-full sm:w-52"
            />
          </form>
        </div>
      </div>

      {/* Threads Table */}
      <div className="hb-card overflow-hidden">
        {pinnedThreads.length > 0 && (
          <>
            <div className="px-4 py-2 bg-[#1e212a] border-b border-[#2b2f3d] text-[11px] font-extrabold uppercase tracking-wider text-[#c2f538] flex items-center gap-1.5">
              <Pin className="w-3.5 h-3.5" /> Sticky / Pinned Threads
            </div>
            <div className="divide-y divide-[#252834]">{pinnedThreads.map(renderThreadRow)}</div>
          </>
        )}

        <div className="px-4 py-2 bg-[#1b1d25] border-y border-[#2b2f3d] text-[11px] font-extrabold uppercase tracking-wider text-slate-400 flex items-center justify-between">
          <span className="flex items-center gap-1.5">
            <Flame className="w-3.5 h-3.5 text-slate-400" /> Discussions ({pagination.total})
          </span>
          <span className="hidden lg:inline">Replies • Views • Last Post</span>
        </div>

        {normalThreads.length === 0 && pinnedThreads.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <div className="text-sm font-bold text-slate-200">No threads match these filters yet.</div>
            <Link
              to={`/new-thread?forum=${forum.id}`}
              className="inline-flex items-center gap-1 rounded-lg bg-[#c2f538] px-4 py-2 text-xs font-black text-[#141518]"
            >
              + Start the First Thread
            </Link>
          </div>
        ) : (
          <div className="divide-y divide-[#252834]">{normalThreads.map(renderThreadRow)}</div>
        )}
      </div>

      {/* Pagination */}
      {pagination.total_pages > 1 && (
        <div className="flex items-center justify-center gap-1.5">
          {Array.from({ length: pagination.total_pages }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              onClick={() => {
                const next = new URLSearchParams(searchParams);
                next.set('page', String(p));
                setSearchParams(next);
              }}
              className={`w-8 h-8 rounded-md text-xs font-bold cursor-pointer ${
                p === pagination.page
                  ? 'bg-[#c2f538] text-[#141518]'
                  : 'border border-[#323646] bg-[#17171a] text-slate-300 hover:border-[#c2f538]'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
