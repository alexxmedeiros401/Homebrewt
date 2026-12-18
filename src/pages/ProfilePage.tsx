import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  Award,
  ExternalLink,
  Film,
  Globe,
  Mail,
  MapPin,
  MessageSquare,
  Send,
  Trophy,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { apiFetch, formatJoinDate, timeAgo } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { RolePill, UserAvatar, UsernameLink } from '../components/UserBadge';
import { MediaLightbox } from '../components/MediaLightbox';
import { mediaThumbnail } from '../components/ForumVideo';

export function ProfilePage() {
  const { username } = useParams();
  const { user: me, openAuthModal, toast } = useAuth();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'wall' | 'threads' | 'posts' | 'media' | 'rep' | 'trophies'>('wall');
  const [wallInput, setWallInput] = useState('');
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const load = () => {
    setLoading(true);
    apiFetch(`/api/users/${username}`)
      .then((res) => setData(res))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [username, me?.id]);

  if (loading) return <div className="h-96 rounded-xl bg-[#17171a] animate-pulse" />;
  if (!data) {
    return (
      <div className="hb-card p-10 text-center">
        <h1 className="text-lg font-bold text-white">Member not found</h1>
      </div>
    );
  }

  const { user, trophies, started_threads, recent_posts, media, reputation_log, profile_posts } = data;

  const handleFollow = async () => {
    if (!me) return openAuthModal('login');
    const r = await apiFetch(`/api/users/${user.username}/follow`, { method: 'POST' });
    setData((prev: any) => ({
      ...prev,
      is_following: r.following,
      followers_count: prev.followers_count + (r.following ? 1 : -1),
    }));
    toast(r.following ? `Following ${user.username}` : `Unfollowed ${user.username}`, 'info');
  };

  const handleWallPost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!me) return openAuthModal('login');
    if (wallInput.trim().length < 2) return;
    try {
      await apiFetch(`/api/users/${user.username}/profile-posts`, {
        method: 'POST',body: JSON.stringify({content:wallInput}),
      });
    } catch (e) { toast((e as Error).message,'error'); return; }
    setWallInput('');
    toast('Status posted!', 'success');
    load();
  };

  return (
    <div className="space-y-5">
      {/* Profile Hero */}
      <div className="hb-card p-5 sm:p-6 space-y-5">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="flex items-start gap-4">
            <UserAvatar username={user.username} url={user.avatar_url} role={user.role} size="xl" isOnline={user.is_online} />
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-2xl font-black text-white">{user.username}</h1>
                <RolePill role={user.role} />
                <span
                  className="rounded px-2 py-0.5 text-xs font-bold border border-white/10"
                  style={{ color: user.rank.color, backgroundColor: user.rank.badgeBg }}
                >
                  {user.rank.title} (Lv.{user.rank.level})
                </span>
              </div>
              {user.custom_title && <div className="text-xs font-semibold text-slate-300">{user.custom_title}</div>}
              {user.bio && <p className="text-xs sm:text-sm text-slate-300 max-w-2xl leading-relaxed">{user.bio}</p>}

              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-400 pt-1">
                <span>Joined {formatJoinDate(user.created_at)}</span>
                {user.location && (
                  <span className="inline-flex items-center gap-1">
                    <MapPin className="w-3.5 h-3.5" /> {user.location}
                  </span>
                )}
                <span>
                  <strong className="text-white">{data.followers_count}</strong> followers •{' '}
                  <strong className="text-white">{data.following_count}</strong> following
                </span>
                {user.website && (
                  <a href={user.website} target="_blank" rel="noreferrer" className="text-[#c2f538] hover:underline inline-flex items-center gap-1">
                    <Globe className="w-3.5 h-3.5" /> Website <ExternalLink className="w-3 h-3" />
                  </a>
                )}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="flex items-center gap-2 shrink-0">
            {me && me.id === user.id ? (
              <Link
                to="/settings"
                className="rounded-lg border border-[#353a4c] bg-[#1e212b] px-4 py-2 text-xs font-bold text-white hover:border-[#c2f538]"
              >
                Edit Profile & Picture
              </Link>
            ) : (
              <>
                <button
                  onClick={handleFollow}
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-xs font-bold cursor-pointer ${
                    data.is_following
                      ? 'border-[#c2f538] bg-[#c2f538]/15 text-[#c2f538]'
                      : 'border-[#353a4c] bg-[#1e212b] text-white'
                  }`}
                >
                  {data.is_following ? <UserCheck className="w-4 h-4" /> : <UserPlus className="w-4 h-4" />}
                  {data.is_following ? 'Following' : 'Follow'}
                </button>
                <Link
                  to={`/messages?to=${user.username}`}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2f538] px-4 py-2 text-xs font-black text-[#141518]"
                >
                  <Mail className="w-4 h-4" /> Message
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Full Tracked Stats Grid */}
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2 text-center">
          {[
            ['Messages', user.post_count, 'text-white'],
            ['Threads', user.thread_count, 'text-slate-200'],
            ['Reactions', user.reaction_score, 'text-[#c2f538]'],
            ['Reputation', user.reputation_score >= 0 ? `+${user.reputation_score}` : user.reputation_score, 'text-sky-300'],
            ['Trophy Pts', user.trophy_points, 'text-amber-300'],
            ['Solutions', user.solutions_count, 'text-emerald-300'],
            ['Media Uploads', user.media_count, 'text-purple-300'],
          ].map(([lbl, val, cls]: any) => (
            <div key={lbl} className="rounded-lg border border-[#2a2e3c] bg-[#12141a] p-2.5">
              <div className={`text-lg font-black ${cls}`}>{val}</div>
              <div className="text-[10px] uppercase tracking-wider text-slate-500">{lbl}</div>
            </div>
          ))}
        </div>

        {/* Engine & AI Stack + Signature Preview */}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#262a36]">
          <div className="flex flex-wrap gap-1.5">
            {user.engine_tags.map((en: string) => (
              <span key={en} className="rounded-md bg-[#222531] border border-[#34394a] px-2.5 py-1 text-xs font-bold text-white">
                {en}
              </span>
            ))}
            {user.ai_stack_tags.map((st: string) => (
              <span key={st} className="rounded-md bg-[#c2f538]/10 border border-[#c2f538]/30 px-2.5 py-1 text-xs font-semibold text-[#d9ff70]">
                {st}
              </span>
            ))}
          </div>
          {user.signature && (
            <div className="text-xs text-slate-400 italic border-l-2 border-[#c2f538]/50 pl-3">
              Signature: {user.signature}
            </div>
          )}
        </div>
      </div>

      {/* Profile Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {[
          ['wall', `Profile Wall (${profile_posts.length})`],
          ['threads', `Threads (${started_threads.length})`],
          ['posts', `Recent Posts (${recent_posts.length})`],
          ['media', `Media (${media.length})`],
          ['rep', `Reputation Log (${reputation_log.length})`],
          ['trophies', `Trophies (${trophies.length})`],
        ].map(([id, lbl]) => (
          <button
            key={id}
            onClick={() => setTab(id as any)}
            className={`rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer ${
              tab === id ? 'bg-[#c2f538] text-[#141518]' : 'border border-[#2f3342] bg-[#17171a] text-slate-300'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {/* Tab Content */}
      <div className="hb-card p-5">
        {tab === 'wall' && (
          <div className="space-y-4">
            <form onSubmit={handleWallPost} className="flex gap-2">
              <input
                value={wallInput}
                onChange={(e) => setWallInput(e.target.value)}
                placeholder={me?.id === user.id ? 'Update your status...' : `Write something on ${user.username}'s profile...`}
                className="flex-1 rounded-lg border border-[#323646] bg-[#111218] px-3.5 py-2 text-xs text-white focus:border-[#c2f538] focus:outline-none"
              />
              <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2f538] px-4 py-2 text-xs font-black text-[#141518] cursor-pointer">
                <Send className="w-3.5 h-3.5" /> Post
              </button>
            </form>
            <div className="divide-y divide-[#252834]">
              {profile_posts.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400">No profile posts yet.</div>
              ) : (
                profile_posts.map((pp: any) => (
                  <div key={pp.id} className="py-3 text-xs space-y-1">
                    <div className="flex items-center justify-between">
                      <UsernameLink username={pp.author_username} role={pp.author_role} />
                      <span className="text-slate-500">{timeAgo(pp.created_at)}</span>
                    </div>
                    <p className="text-slate-200 leading-relaxed">{pp.content}</p>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {tab === 'threads' && (
          <div className="divide-y divide-[#252834]">
            {started_threads.map((t: any) => (
              <div key={t.id} className="py-3 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <Link to={`/t/${t.slug}`} className="text-sm font-bold text-white hover:text-[#c2f538]">
                    {t.title}
                  </Link>
                  <div className="text-xs text-slate-400 mt-0.5">
                    in {t.forum_name} • {timeAgo(t.created_at)}
                  </div>
                </div>
                <span className="text-xs text-slate-400 shrink-0">{t.reply_count} replies</span>
              </div>
            ))}
          </div>
        )}

        {tab === 'posts' && (
          <div className="divide-y divide-[#252834]">
            {recent_posts.map((p: any) => (
              <div key={p.id} className="py-3 space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <Link to={`/t/${p.thread_slug}#post-${p.post_number}`} className="font-bold text-[#c2f538] hover:underline">
                    {p.thread_title} (#{p.post_number})
                  </Link>
                  <span className="text-slate-500">{timeAgo(p.created_at)}</span>
                </div>
                <p className="text-xs text-slate-300 line-clamp-2">{p.content}</p>
              </div>
            ))}
          </div>
        )}

        {tab === 'media' && (
          media.length === 0 ? (
            <div className="py-6 text-center text-xs text-slate-400">No media uploads yet.</div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {media.map((m: any, idx: number) => (
                <button
                  key={m.id}
                  onClick={() => setLightboxIdx(idx)}
                  className="aspect-video rounded-lg overflow-hidden border border-[#2f3444] bg-black relative cursor-pointer group"
                >
                  {mediaThumbnail(m) ? (
                    <img
                      src={mediaThumbnail(m)}
                      alt=""
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                  ) : (
                    <div className="grid place-items-center w-full h-full bg-[#191e24]"><Film size={28} className="text-[#c2f538]" /></div>
                  )}
                  <span className="absolute bottom-1 left-1 right-1 bg-black/75 rounded px-1.5 py-0.5 text-[10px] text-white truncate flex items-center gap-1">
                    <Film className="w-2.5 h-2.5 text-[#c2f538] shrink-0" /> {m.title || m.thread_title}
                  </span>
                </button>
              ))}
            </div>
          )
        )}

        {tab === 'rep' && (
          <div className="divide-y divide-[#252834]">
            {reputation_log.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">No reputation entries yet.</div>
            ) : (
              reputation_log.map((r: any) => (
                <div key={r.id} className="py-3 flex items-start justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded px-1.5 py-0.5 font-black ${
                          r.amount >= 0 ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                        }`}
                      >
                        {r.amount >= 0 ? `+${r.amount}` : r.amount}
                      </span>
                      <span>from <UsernameLink username={r.from_username} role={r.from_role} /></span>
                    </div>
                    <p className="text-slate-300">{r.comment}</p>
                  </div>
                  <span className="text-slate-500 shrink-0">{timeAgo(r.created_at)}</span>
                </div>
              ))
            )}
          </div>
        )}

        {tab === 'trophies' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {trophies.map((t: any) => (
              <div key={t.id} className="rounded-xl border border-[#2d3240] bg-[#13151c] p-3.5 flex items-start gap-3">
                <div className="w-9 h-9 rounded-lg bg-amber-500/15 border border-amber-400/40 flex items-center justify-center text-amber-300 shrink-0">
                  <Trophy className="w-4 h-4" />
                </div>
                <div>
                  <div className="text-xs font-black text-white flex items-center gap-2">
                    {t.name} <span className="text-[#c2f538]">+{t.points}</span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5">{t.description}</p>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {lightboxIdx !== null && (
        <MediaLightbox
          items={media}
          index={lightboxIdx}
          onClose={() => setLightboxIdx(null)}
          onChangeIndex={(i) => setLightboxIdx(i)}
        />
      )}
    </div>
  );
}
