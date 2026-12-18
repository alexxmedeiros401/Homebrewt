import React, { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { CheckCircle2, Film, Flame, Search, Sparkles } from 'lucide-react';
import { apiFetch, formatNumber, timeAgo } from '../lib/api';
import { BlueprintCard } from '../components/BlueprintCard';
import { RolePill, UserAvatar, UsernameLink } from '../components/UserBadge';
import type { ThreadListItem } from '../../shared/types';

export function WhatsNewPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab = searchParams.get('tab') || 'latest';
  const [data, setData] = useState<{ threads: ThreadListItem[]; profile_posts: any[] } | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    apiFetch(`/api/whats-new?tab=${tab}`)
      .then((res) => setData(res))
      .finally(() => setLoading(false));
  }, [tab]);

  const tabs = [
    ['latest', 'Latest Posts'],
    ['trending', 'Trending · 24h'],
    ['devlogs', 'AI Game Journeys'],
    ['media_threads', 'Pics & Videos'],
    ['playtests', 'Playtest Lab'],
    ['bounties', 'Bounties'],
    ['unanswered', 'Unanswered'],
  ];

  return (
    <div className="space-y-5">
      <div className="hb-card p-5 space-y-3">
        <h1 className="text-xl font-black text-white flex items-center gap-2">
          <Sparkles className="w-5 h-5 text-[#c2f538]" /> What's New on Homebrewt.com
        </h1>
        <div className="flex flex-wrap gap-1.5">
          {tabs.map(([id, label]) => (
            <button
              key={id}
              onClick={() => setSearchParams({ tab: id })}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                tab === id
                  ? 'bg-[#c2f538] text-[#141518]'
                  : 'border border-[#2f3342] bg-[#14161d] text-slate-300 hover:text-white'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {loading || !data ? (
        <div className="h-80 rounded-xl bg-[#17171a] animate-pulse" />
      ) : (
        <div className="hb-card divide-y divide-[#252834]">
          {data.threads.length === 0 ? (
            <div className="p-10 text-center text-sm text-slate-400">No threads in this feed right now.</div>
          ) : (
            data.threads.map((t) => (
              <div
                key={t.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#1e202a]"
              >
                <div className="flex items-start gap-3 min-w-0">
                  <UserAvatar username={t.author.username} url={t.author.avatar_url} role={t.author.role} size="sm" />
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {t.prefix && (
                        <span
                          className="rounded px-1.5 py-0.5 text-[10px] font-black uppercase"
                          style={{ color: t.prefix.color, backgroundColor: t.prefix.bg_color }}
                        >
                          {t.prefix.name}
                        </span>
                      )}
                      {t.is_solved && (
                        <span className="text-emerald-300 text-[10px] font-bold inline-flex items-center gap-0.5">
                          <CheckCircle2 className="w-3 h-3" /> SOLVED
                        </span>
                      )}
                      <Link to={`/t/${t.slug}`} className="text-sm font-bold text-white hover:text-[#c2f538]">
                        {t.title}
                      </Link>
                    </div>
                    <div className="text-xs text-slate-400 mt-1 flex items-center gap-2 flex-wrap">
                      <UsernameLink username={t.author.username} role={t.author.role} />
                      <span>in</span>
                      <Link to={`/f/${t.forum_slug}`} className="text-slate-300 hover:text-[#c2f538]">
                        {t.forum_name}
                      </Link>
                      <span>• {timeAgo(t.last_post_at)}</span>
                      {t.media_count > 0 && (
                        <span className="text-[#c2f538] inline-flex items-center gap-0.5 font-semibold">
                          <Film className="w-3 h-3" /> {t.media_count} media
                        </span>
                      )}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-4 text-xs text-slate-400 shrink-0">
                  <span><strong className="text-white">{t.reply_count}</strong> replies</span>
                  <span><strong className="text-slate-300">{formatNumber(t.view_count)}</strong> views</span>
                  <span className="text-[#c2f538] font-bold inline-flex items-center gap-0.5">
                    <Flame className="w-3.5 h-3.5" /> {t.reaction_count}
                  </span>
                </div>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
}

export function SearchPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [q, setQ] = useState(searchParams.get('q') || '');
  const [author, setAuthor] = useState(searchParams.get('author') || '');
  const [hasMedia, setHasMedia] = useState(searchParams.get('has_media') === '1');
  const [solved, setSolved] = useState(searchParams.get('solved') === '1');
  const [res, setRes] = useState<any>(null);
  const [loading, setLoading] = useState(false);

  const runSearch = (queryStr: string, authStr: string, mediaFlag: boolean, solvedFlag: boolean) => {
    setLoading(true);
    const params = new URLSearchParams();
    if (queryStr) params.set('q', queryStr);
    if (authStr) params.set('author', authStr);
    if (mediaFlag) params.set('has_media', '1');
    if (solvedFlag) params.set('solved', '1');
    apiFetch(`/api/search?${params.toString()}`)
      .then((d) => setRes(d))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    const initialQ = searchParams.get('q') || '';
    setQ(initialQ);
    runSearch(initialQ, searchParams.get('author') || '', searchParams.get('has_media') === '1', searchParams.get('solved') === '1');
  }, [searchParams]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const next: Record<string, string> = {};
    if (q.trim()) next.q = q.trim();
    if (author.trim()) next.author = author.trim();
    if (hasMedia) next.has_media = '1';
    if (solved) next.solved = '1';
    setSearchParams(next);
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleSubmit} className="hb-card p-5 space-y-3">
        <h1 className="text-lg font-black text-white flex items-center gap-2">
          <Search className="w-5 h-5 text-[#c2f538]" /> Advanced Forum Search
        </h1>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Keywords (e.g. Tripo3D, Steam wishlists, Godot, Qwen...)"
            className="sm:col-span-2 rounded-lg border border-[#323646] bg-[#111218] px-3.5 py-2 text-xs text-white focus:border-[#c2f538] focus:outline-none"
          />
          <input
            value={author}
            onChange={(e) => setAuthor(e.target.value)}
            placeholder="Filter by author username..."
            className="rounded-lg border border-[#323646] bg-[#111218] px-3.5 py-2 text-xs text-white focus:border-[#c2f538] focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-4 text-xs text-slate-300">
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={hasMedia} onChange={(e) => setHasMedia(e.target.checked)} className="accent-[#c2f538]" />
              Has Pics / Videos
            </label>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input type="checkbox" checked={solved} onChange={(e) => setSolved(e.target.checked)} className="accent-[#c2f538]" />
              Solved Threads Only
            </label>
          </div>
          <button type="submit" className="rounded-lg bg-[#c2f538] px-5 py-2 text-xs font-black text-[#141518] cursor-pointer">
            Search Everything
          </button>
        </div>
      </form>

      {loading ? (
        <div className="h-56 rounded-xl bg-[#17171a] animate-pulse" />
      ) : res ? (
        <div className="space-y-5">
          {/* Threads */}
          <div className="hb-card overflow-hidden">
            <div className="px-4 py-2.5 border-b border-[#292d3a] bg-[#1c1f28] text-xs font-black uppercase text-white">
              Matching Threads ({res.threads.length})
            </div>
            <div className="divide-y divide-[#252834]">
              {res.threads.length === 0 ? (
                <div className="p-6 text-center text-xs text-slate-400">No matching threads found.</div>
              ) : (
                res.threads.map((t: ThreadListItem) => (
                  <div key={t.id} className="p-3.5 flex items-center justify-between gap-3 hover:bg-[#1e202a]">
                    <div className="min-w-0">
                      <Link to={`/t/${t.slug}`} className="text-sm font-bold text-white hover:text-[#c2f538]">
                        {t.title}
                      </Link>
                      <div className="text-xs text-slate-400 mt-0.5">
                        by {t.author.username} in {t.forum_name} • {timeAgo(t.last_post_at)}
                      </div>
                    </div>
                    <span className="text-xs text-slate-400 shrink-0">{t.reply_count} replies</span>
                  </div>
                ))
              )}
            </div>
          </div>

          {/* Matching Prompt Blueprints */}
          {res.blueprints?.length > 0 && (
            <div className="space-y-2">
              <h2 className="text-xs font-black uppercase tracking-wider text-slate-400">
                Matching Prompt Blueprints ({res.blueprints.length})
              </h2>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                {res.blueprints.map((bp: any) => (
                  <BlueprintCard key={bp.id} blueprint={bp} showThreadLink />
                ))}
              </div>
            </div>
          )}

          {/* Matching Members */}
          {res.members?.length > 0 && (
            <div className="hb-card p-4 space-y-3">
              <h2 className="text-xs font-black uppercase tracking-wider text-slate-400">
                Matching Members ({res.members.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {res.members.map((m: any) => (
                  <Link
                    key={m.id}
                    to={`/u/${m.username}`}
                    className="rounded-lg border border-[#2d3140] bg-[#13151c] p-3 flex items-center gap-3 hover:border-[#c2f538]/50"
                  >
                    <UserAvatar username={m.username} url={m.avatar_url} role={m.role} size="sm" />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <span className="text-xs font-bold text-white truncate">{m.username}</span>
                        <RolePill role={m.role} compact />
                      </div>
                      <div className="text-[11px] text-slate-400">{m.post_count} posts • {m.rank.title}</div>
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}
