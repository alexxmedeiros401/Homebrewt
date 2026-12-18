import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Award, Crown, Search, Users } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { RolePill, UserAvatar, UsernameLink } from '../components/UserBadge';
import type { UserSummary } from '../../shared/types';

export function MembersPage() {
  const [members, setMembers] = useState<UserSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [sort, setSort] = useState('posts');
  const [roleFilter, setRoleFilter] = useState('');
  const [stack, setStack] = useState('');
  const [q, setQ] = useState('');

  const load = () => {
    setLoading(true);
    const params = new URLSearchParams();
    params.set('sort', sort);
    if (roleFilter) params.set('role', roleFilter);
    if (stack) params.set('stack', stack);
    if (q.trim()) params.set('q', q.trim());
    apiFetch(`/api/members?${params.toString()}`)
      .then((res) => setMembers(res.members || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [sort, roleFilter, stack]);

  return (
    <div className="space-y-5">
      <div className="hb-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2">
            <Users className="w-5 h-5 text-[#c2f538]" /> Member Directory & Leaderboards
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Rankings by total messages, reaction score, reputation, trophies, and solutions — plus filter by Game Engine & AI Stack to recruit co-founders!
          </p>
        </div>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            load();
          }}
          className="relative"
        >
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Find member by name or bio..."
            className="rounded-lg border border-[#323646] bg-[#111218] pl-8 pr-3 py-2 text-xs text-white w-56"
          />
        </form>
      </div>

      {/* Leaderboard Tabs + Role/Stack Filters */}
      <div className="hb-card p-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {[
            ['posts', 'Most Messages'],
            ['reactions', 'Top Reactions'],
            ['reputation', 'Highest Rep'],
            ['trophies', 'Trophy Points'],
            ['solutions', 'Top Solutions'],
            ['newest', 'Newest Brewers'],
          ].map(([k, lbl]) => (
            <button
              key={k}
              onClick={() => setSort(k)}
              className={`rounded-md px-3 py-1.5 text-xs font-bold cursor-pointer ${
                sort === k ? 'bg-[#c2f538] text-[#141518]' : 'bg-[#1e212b] text-slate-300 hover:text-white'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <select
            value={roleFilter}
            onChange={(e) => setRoleFilter(e.target.value)}
            className="rounded-md border border-[#323646] bg-[#111218] px-2.5 py-1.5 text-xs text-white"
          >
            <option value="">All Tiers</option>
            <option value="vip">VIP & Studios</option>
            <option value="staff">Staff (Admins/Mods)</option>
            <option value="jr_vip">Jr. VIP</option>
            <option value="exec_vip">Executive VIP</option>
          </select>

          <select
            value={stack}
            onChange={(e) => setStack(e.target.value)}
            className="rounded-md border border-[#323646] bg-[#111218] px-2.5 py-1.5 text-xs text-white"
          >
            <option value="">All Engines / Stacks</option>
            <option value="Godot">Godot 4</option>
            <option value="Unreal">Unreal Engine 5</option>
            <option value="Unity">Unity 6</option>
            <option value="ComfyUI">ComfyUI</option>
            <option value="Tripo3D">Tripo3D</option>
            <option value="Claude">Claude Code</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="h-72 rounded-xl bg-[#17171a] animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {members.map((m, i) => (
            <div
              key={m.id}
              className="hb-card p-4 flex flex-col justify-between gap-3 hover:border-[#c2f538]/50 transition-colors"
            >
              <div className="flex items-start gap-3">
                <div className="relative">
                  <UserAvatar username={m.username} url={m.avatar_url} role={m.role} size="lg" isOnline={m.is_online} />
                  {i < 3 && (
                    <span className="absolute -top-1.5 -left-1.5 w-5 h-5 rounded-full bg-[#c2f538] text-[#141518] text-[10px] font-black flex items-center justify-center shadow">
                      #{i + 1}
                    </span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <UsernameLink username={m.username} role={m.role} isVerifiedDev={m.is_verified_dev} className="text-sm" />
                    <RolePill role={m.role} compact />
                  </div>
                  <div className="text-[11px] font-semibold mt-0.5" style={{ color: m.rank.color }}>
                    {m.rank.title} • Level {m.rank.level}
                  </div>
                  {m.custom_title && <div className="text-[11px] text-slate-400 truncate mt-0.5">{m.custom_title}</div>}
                </div>
              </div>

              {/* Stats Row */}
              <div className="grid grid-cols-4 gap-1.5 text-center">
                <div className="rounded bg-[#12141a] border border-[#272b38] py-1.5">
                  <div className="text-xs font-black text-white">{m.post_count}</div>
                  <div className="text-[9px] text-slate-500 uppercase">Posts</div>
                </div>
                <div className="rounded bg-[#12141a] border border-[#272b38] py-1.5">
                  <div className="text-xs font-black text-[#c2f538]">{m.reaction_score}</div>
                  <div className="text-[9px] text-slate-500 uppercase">React</div>
                </div>
                <div className="rounded bg-[#12141a] border border-[#272b38] py-1.5">
                  <div className="text-xs font-black text-sky-300">+{m.reputation_score}</div>
                  <div className="text-[9px] text-slate-500 uppercase">Rep</div>
                </div>
                <div className="rounded bg-[#12141a] border border-[#272b38] py-1.5">
                  <div className="text-xs font-black text-amber-300">{m.trophy_points}</div>
                  <div className="text-[9px] text-slate-500 uppercase">Trophies</div>
                </div>
              </div>

              {/* Stack Chips */}
              <div className="flex flex-wrap gap-1">
                {m.engine_tags.slice(0, 2).map((en) => (
                  <span key={en} className="rounded bg-[#222530] px-1.5 py-0.5 text-[10px] font-semibold text-white">
                    {en}
                  </span>
                ))}
                {m.ai_stack_tags.slice(0, 3).map((st) => (
                  <span
                    key={st}
                    className="rounded bg-[#c2f538]/10 border border-[#c2f538]/25 px-1.5 py-0.5 text-[10px] font-semibold text-[#d7ff6c]"
                  >
                    {st}
                  </span>
                ))}
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-[#252834] text-xs">
                <span className="text-[11px] text-slate-500 flex items-center gap-1">
                  {m.role === 'jr_vip' || m.role === 'exec_vip' ? (
                    <Crown className="w-3 h-3 text-sky-400" />
                  ) : (
                    <Award className="w-3 h-3 text-slate-500" />
                  )}
                  {m.solutions_count} solutions
                </span>
                <Link to={`/u/${m.username}`} className="font-bold text-[#c2f538] hover:underline">
                  View Profile →
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
