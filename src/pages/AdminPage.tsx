import { MARKETPLACE_RELEASED } from '../../shared/marketplace';
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Flag,
  FolderPlus,
  Languages,
  Lock,
  ShieldCheck,
  ShoppingBag,
  Unlock,
  Users,
} from 'lucide-react';
import { apiFetch, timeAgo } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { RolePill, UsernameLink } from '../components/UserBadge';
const AnalyticsPanel = React.lazy(() => import('../components/AnalyticsPanel'));

export function AdminPage() {
  const { user, refreshMe, toast } = useAuth();
  const [data, setData] = useState<any>(null);
  const [translationStats, setTranslationStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState<'marketplace' | 'reports' | 'users' | 'forums' | 'analytics'>(new URLSearchParams(location.search).get('tab') === 'analytics' ? 'analytics' : MARKETPLACE_RELEASED ? 'marketplace' : 'reports');
  const [noticeText, setNoticeText] = useState('');

  // Create Forum Board form
  const [catId, setCatId] = useState('');
  const [boardName, setBoardName] = useState('');
  const [boardDesc, setBoardDesc] = useState('');

  const load = () => {
    setLoading(true);
    Promise.all([
      apiFetch('/api/admin/overview'),
      apiFetch('/api/translate/stats').catch(() => null),
    ])
      .then(([res, tStats]) => {
        setData(res);
        setTranslationStats(tStats);
        setNoticeText(res.settings?.global_notice || '');
        if (!catId && res.categories?.length > 0) setCatId(String(res.categories[0].id));
      })
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    if (user?.role_meta.isStaff) load();
    else setLoading(false);
  }, [user?.id, user?.role]);

  if (!user || !user.role_meta.isStaff) {
    return (
      <div className="max-w-lg mx-auto my-12 hb-card p-8 text-center space-y-3 border-rose-500/40">
        <ShieldCheck className="w-10 h-10 text-rose-400 mx-auto" />
        <h1 className="text-lg font-black text-white">Staff Access Required</h1>
        <p className="text-xs text-slate-400">
          Sign in with a staff account to open the admin panel.
        </p>
      </div>
    );
  }

  if (loading || !data) return <div className="h-96 rounded-xl bg-[#17171a] animate-pulse" />;

  const toggleMarketplaceLive = async () => {
    const nextLive = !data.settings.marketplace_live;
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({ marketplace_live: nextLive }),
      });
      toast(
        nextLive
          ? 'Marketplace is now LIVE for all members!'
          : 'Marketplace returned to Pre-Launch Vault (NOT LIVE).',
        'success',
      );
      await refreshMe();
      load();
    } catch (e: any) {
      toast(e.message, 'error');
    }
  };

  const saveGlobalNotice = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify({ global_notice: noticeText }),
      });
      toast('Global announcement notice updated!', 'success');
      await refreshMe();
    } catch (e: any) {
      toast(e.message, 'error');
    }
  };

  const createBoard = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/forums', {
        method: 'POST',
        body: JSON.stringify({ category_id: Number(catId), name: boardName, description: boardDesc }),
      });
      toast(`Created forum board "${boardName}"!`, 'success');
      setBoardName('');
      setBoardDesc('');
      load();
    } catch (e: any) {
      toast(e.message, 'error');
    }
  };

  return (
    <div className="space-y-5">
      {/* Header + Stats */}
      <div className="hb-card p-5 space-y-4 border-rose-500/35">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-black text-white flex items-center gap-2">
              <ShieldCheck className="w-6 h-6 text-rose-400" /> Homebrewt Admin Control Panel (ACP)
            </h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Moderate reports, promote members, and manage forum boards.
            </p>
          </div>
          {MARKETPLACE_RELEASED && <Link to="/marketplace" className="rounded-lg border border-amber-400/50 bg-amber-500/10 px-4 py-2 text-xs font-bold text-amber-300">
            Inspect Marketplace Page →
          </Link>}
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-6 gap-2 text-center text-xs">
          {[
            ['Members', data.stats.users],
            ['Threads', data.stats.threads],
            ['Posts', data.stats.posts],
            ['Media', data.stats.media],
            ['Blueprints', data.stats.blueprints],
            ['Open Reports', data.stats.open_reports + data.held.length],
            ...(translationStats ? [['Cached Translations', translationStats.cached_entries]] : []),
            ...(MARKETPLACE_RELEASED ? [['Staged BSTs', data.stats.staged_listings], ['Waitlist', data.stats.waitlist_count]] : []),
          ].map(([k, v]) => (
            <div key={String(k)} className="rounded-lg border border-[#2a2e3c] bg-[#12141a] p-2.5">
              <div className="text-base font-black text-white">{v}</div>
              <div className="text-[9px] uppercase text-slate-500">{k}</div>
            </div>
          ))}
        </div>

        {translationStats && (
          <div className="rounded-lg border border-[#2c3140] bg-[#13151c] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="inline-flex items-center gap-2 font-bold text-slate-200">
              <Languages className="w-4 h-4 text-[#c2f538]" />
              Global Translation ({translationStats.model})
            </span>
            <span className={translationStats.enabled ? 'text-[#c2f538] font-semibold' : 'text-amber-300 font-semibold'}>
              {translationStats.enabled
                ? `LIVE · ${Number(translationStats.cached_entries || 0).toLocaleString()} cached (${Number(translationStats.cached_chars || 0).toLocaleString()} chars)`
                : 'Waiting for GEMINI_API_KEY env var'}
            </span>
          </div>
        )}
      </div>

      {/* MARKETPLACE LAUNCH GATE & GLOBAL NOTICE (Admin Only) */}
      {data.is_admin && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {MARKETPLACE_RELEASED && <div
            className={`lg:col-span-6 hb-card p-5 space-y-3 ${
              data.settings.marketplace_live ? 'border-[#c2f538]/50' : 'border-amber-500/50'
            }`}
          >
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-[10px] font-black uppercase tracking-wider text-amber-300">
                  Master Feature Flag
                </div>
                <h2 className="text-base font-black text-white flex items-center gap-2 mt-0.5">
                  <ShoppingBag className="w-4 h-4 text-[#c2f538]" /> Marketplace Launch Gate
                </h2>
              </div>
              <span
                className={`rounded-full px-3 py-1 text-xs font-black uppercase ${
                  data.settings.marketplace_live
                    ? 'bg-[#c2f538] text-[#141518]'
                    : 'bg-amber-400 text-[#141518]'
                }`}
              >
                {data.settings.marketplace_live ? 'LIVE' : 'NOT LIVE (PRE-LAUNCH)'}
              </span>
            </div>
            <p className="text-xs text-slate-300 leading-relaxed">
              {data.settings.marketplace_live
                ? 'The Marketplace is currently OPEN to all members. Buyers can inquire and Jr. VIP sellers can submit BST listings.'
                : 'Default safe state: The entire Marketplace is built and staged with Staff Review Queues, but locked behind the Pre-Launch Vault & Founding Seller Waitlist until you decide to launch.'}
            </p>
            <button
              onClick={toggleMarketplaceLive}
              className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-xs font-black cursor-pointer ${
                data.settings.marketplace_live
                  ? 'bg-amber-400 text-[#141518] hover:bg-amber-300'
                  : 'bg-[#c2f538] text-[#141518] hover:bg-[#d2ff57]'
              }`}
            >
              {data.settings.marketplace_live ? (
                <>
                  <Lock className="w-4 h-4" /> Return Marketplace to Pre-Launch (Not Live)
                </>
              ) : (
                <>
                  <Unlock className="w-4 h-4" /> Flip Marketplace LIVE Now
                </>
              )}
            </button>
          </div>}

          <form onSubmit={saveGlobalNotice} className="lg:col-span-12 hb-card p-5 space-y-3">
            <h2 className="text-sm font-black text-white">Global Site Announcement Banner</h2>
            <textarea
              rows={3}
              value={noticeText}
              onChange={(e) => setNoticeText(e.target.value)}
              className="w-full rounded-lg border border-[#323646] bg-[#111218] p-2.5 text-xs text-white"
            />
            <button type="submit" className="rounded-lg bg-[#c2f538] px-4 py-2 text-xs font-black text-[#141518] cursor-pointer">
              Update Global Banner
            </button>
          </form>
        </div>
      )}

      {/* ACP Navigation Tabs */}
      <div className="flex flex-wrap gap-1.5">
        {[
          ...(MARKETPLACE_RELEASED ? [['marketplace', `Marketplace Vault (${data.listings.length} BSTs • ${data.waitlist.length} Waitlist)`]] : []),
          ['reports', `Mod Reports (${data.stats.open_reports + data.held.length} open)`],
          ['users', `Members & Ranks (${data.users.length})`],
          ['forums', `Boards & Categories (${data.forums.length})`],
          ...(data.is_admin ? [['analytics', 'Analytics']] : []),
        ].map(([k, lbl]) => (
          <button
            key={k}
            onClick={() => {
              setTab(k as any);
              const url = new URL(location.href);
              if (k === 'analytics') url.searchParams.set('tab', k);
              else url.searchParams.delete('tab');
              history.replaceState(history.state, '', url);
            }}
            className={`rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer ${
              tab === k ? 'bg-[#c2f538] text-[#141518]' : 'border border-[#2f3342] bg-[#17171a] text-slate-300'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {tab === 'analytics' && data.is_admin && user.role === 'admin' && (
        <React.Suspense fallback={<p>Loading analytics...</p>}><AnalyticsPanel /></React.Suspense>
      )}

      {/* Tab: Marketplace Review Queue & Waitlist */}
      {MARKETPLACE_RELEASED && tab === 'marketplace' && (
        <div className="space-y-4">
          <div className="hb-card overflow-hidden">
            <div className="px-4 py-3 border-b border-[#282c38] bg-[#1b1d26] text-xs font-black uppercase text-white">
              Staged BST Listings | BHW-Style Technical Review Queue
            </div>
            <div className="divide-y divide-[#252834]">
              {data.listings.map((l: any) => (
                <div key={l.id} className="p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 text-xs">
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`rounded px-2 py-0.5 text-[10px] font-black uppercase ${
                          l.status === 'pending_review'
                            ? 'bg-amber-400 text-[#141518]'
                            : l.status === 'rejected'
                              ? 'bg-rose-500 text-white'
                              : 'bg-emerald-400 text-[#141518]'
                        }`}
                      >
                        {l.status.replace('_', ' ')}
                      </span>
                      <span className="font-bold text-white">{l.title}</span>
                      <span className="font-black text-[#c2f538]">${l.price_usd}</span>
                    </div>
                    <div className="text-slate-400">
                      Seller: <strong>{l.seller_username}</strong> • Category: {l.category}
                    </div>
                    {l.mod_review_notes && <div className="text-emerald-300/90 text-[11px]">{l.mod_review_notes}</div>}
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      onClick={async () => {
                        await apiFetch(`/api/admin/marketplace/listings/${l.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({
                            status: 'approved_staged',
                            mod_review_notes: `Staff Verified & Approved by ${user.username}. Staged for Launch.`,
                          }),
                        });
                        toast('Listing Approved & Staged!', 'success');
                        load();
                      }}
                      className="rounded-md bg-emerald-400 px-3 py-1.5 text-[11px] font-black text-[#141518] cursor-pointer"
                    >
                      Approve & Stage
                    </button>
                    <button
                      onClick={async () => {
                        await apiFetch(`/api/admin/marketplace/listings/${l.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ status: 'rejected', mod_review_notes: 'Rejected during staff QA review.' }),
                        });
                        toast('Listing rejected', 'info');
                        load();
                      }}
                      className="rounded-md border border-rose-500/40 bg-rose-500/10 px-3 py-1.5 text-[11px] font-bold text-rose-300 cursor-pointer"
                    >
                      Reject
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="hb-card overflow-hidden">
            <div className="px-4 py-3 border-b border-[#282c38] bg-[#1b1d26] text-xs font-black uppercase text-white">
              Founding Seller Pre-Launch Waitlist ({data.waitlist.length})
            </div>
            <div className="divide-y divide-[#252834]">
              {data.waitlist.map((w: any) => (
                <div key={w.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-white">{w.username || w.email}</span>
                      <span className="rounded bg-[#222531] px-2 py-0.5 text-[10px] text-slate-300">{w.seller_type}</span>
                      <span className="rounded bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold uppercase text-amber-300">
                        {w.status}
                      </span>
                    </div>
                    <p className="text-slate-300">{w.planned_offering}</p>
                  </div>
                  <button
                    onClick={async () => {
                      await apiFetch(`/api/admin/marketplace/waitlist/${w.id}`, {
                        method: 'PATCH',
                        body: JSON.stringify({ status: 'approved_founding' }),
                      });
                      toast('Approved as Founding Seller!', 'success');
                      load();
                    }}
                    className="rounded-md bg-[#c2f538] px-3 py-1.5 text-[11px] font-black text-[#141518] cursor-pointer shrink-0"
                  >
                    Approve Founding Seller
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Tab: Mod Reports */}
      {tab === 'reports' && (
        <div className="hb-card divide-y divide-[#252834]">
          {data.held.map((item:any)=>{
            const body=JSON.parse(item.payload);
            const review=async (decision:string)=>{
              try {
                await apiFetch('/api/admin/held/'+item.id,{method:'POST',body:JSON.stringify({decision})});
                toast(decision==='approve'?'Published as '+item.username:'Submission rejected','success');
                load();
              } catch(e) { toast((e as Error).message,'error'); }
            };
            return <section key={item.id} className="p-4 space-y-3 text-sm">
              <strong className="text-[#c2f538]">Link review · {item.username} · {item.thread_id?'Reply to #'+item.thread_id:'New thread'}</strong>
              <h3>{body.title}</h3><p className="whitespace-pre-wrap break-words">{body.content}</p>
              <details><summary>All submission fields</summary><pre className="whitespace-pre-wrap break-all">{JSON.stringify(body,null,2)}</pre></details>
              <button className="text-[#c2f538] p-2" onClick={()=>review('approve')}>Approve and publish</button>
              <button className="text-rose-300 p-2" onClick={()=>review('reject')}>Reject</button>
            </section>;
          })}
          {data.reports.length === 0 && data.held.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">No open reports.</div>
          ) : (
            data.reports.map((r: any) => (
              <div key={r.id} className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Flag className={`w-3.5 h-3.5 ${r.status === 'open' ? 'text-rose-400' : 'text-emerald-400'}`} />
                    <span className="font-bold text-white uppercase">{r.status}</span>
                    <span className="text-slate-400">reported by {r.reporter_username} • {timeAgo(r.created_at)}</span>
                  </div>
                  <p className="text-slate-200">{r.reason}</p>
                  {r.thread_slug && (
                    <Link to={`/t/${r.thread_slug}#post-${r.post_number || 1}`} className="text-[#c2f538] hover:underline inline-block">
                      View Thread: {r.thread_title} →
                    </Link>
                  )}
                </div>
                {r.status === 'open' && (
                  <div className="flex gap-1.5 shrink-0">
                    <button
                      onClick={async () => {
                        await apiFetch(`/api/admin/reports/${r.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ status: 'resolved', resolution_note: 'Handled by staff' }),
                        });
                        toast('Report resolved', 'success');
                        load();
                      }}
                      className="inline-flex items-center gap-1 rounded-md bg-emerald-400 px-3 py-1.5 text-[11px] font-black text-[#141518] cursor-pointer"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Resolve
                    </button>
                    <button
                      onClick={async () => {
                        await apiFetch(`/api/admin/reports/${r.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ status: 'dismissed' }),
                        });
                        load();
                      }}
                      className="rounded-md border border-[#353a4c] px-3 py-1.5 text-[11px] text-slate-300 cursor-pointer"
                    >
                      Dismiss
                    </button>
                  </div>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {/* Tab: Member Role & Rank Manager */}
      {tab === 'users' && (
        <div className="hb-card overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#1b1e27] border-b border-[#282c38] text-[10px] uppercase tracking-wider text-slate-400">
              <tr>
                <th className="px-4 py-3">Member</th>
                <th className="px-3 py-3">Activity Rank</th>
                <th className="px-3 py-3">Posts / React / Rep</th>
                <th className="px-3 py-3">Role Assignment</th>
                <th className="px-3 py-3">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#252834]">
              {data.users.map((u: any) => (
                <tr key={u.id} className="hover:bg-[#1c1f29]">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      <UsernameLink username={u.username} role={u.role} isVerifiedDev={u.is_verified_dev} />
                      <RolePill role={u.role} compact />
                    </div>
                  </td>
                  <td className="px-3 py-3 font-semibold" style={{ color: u.rank.color }}>
                    {u.rank.title}
                  </td>
                  <td className="px-3 py-3 font-mono text-slate-300">
                    {u.post_count} / {u.reaction_score} / +{u.reputation_score}
                  </td>
                  <td className="px-3 py-3">
                    <select
                      disabled={!data.is_admin}
                      value={u.role}
                      onChange={async (e) => {
                        await apiFetch(`/api/admin/users/${u.id}`, {
                          method: 'PATCH',
                          body: JSON.stringify({ role: e.target.value }),
                        });
                        toast(`Updated ${u.username} role to ${e.target.value}!`, 'success');
                        load();
                      }}
                      className="rounded border border-[#323646] bg-[#111218] px-2 py-1 text-xs text-white"
                    >
                      <option value="member">Member</option>
                      <option value="verified_studio">Verified Studio</option>
                      <option value="jr_vip">Jr. VIP</option>
                      <option value="exec_vip">Executive VIP</option>
                      <option value="moderator">Moderator</option>
                      <option value="admin">Administrator</option>
                    </select>
                  </td>
                  <td className="px-3 py-3">
                    {data.is_admin && (
                      <button
                        onClick={async () => {
                          await apiFetch(`/api/admin/users/${u.id}`, {
                            method: 'PATCH',
                            body: JSON.stringify({ is_verified_dev: !u.is_verified_dev }),
                          });
                          load();
                        }}
                        className="rounded border border-[#353a4c] px-2.5 py-1 text-[11px] text-slate-300 hover:border-[#c2f538] cursor-pointer"
                      >
                        {u.is_verified_dev ? 'Unverify Dev' : 'Verify Dev'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Tab: Add New Forum Board */}
      {tab === 'forums' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <form onSubmit={createBoard} className="lg:col-span-5 hb-card p-5 space-y-3 h-fit">
            <h2 className="text-sm font-black text-white flex items-center gap-2">
              <FolderPlus className="w-4 h-4 text-[#c2f538]" /> Create New Forum Board
            </h2>
            <select
              value={catId}
              onChange={(e) => setCatId(e.target.value)}
              className="w-full rounded-lg border border-[#323646] bg-[#111218] px-3 py-2 text-xs text-white"
            >
              {data.categories.map((c: any) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
            <input
              required
              value={boardName}
              onChange={(e) => setBoardName(e.target.value)}
              placeholder="Board Name (e.g. World Gen & Neural Rendering)"
              className="w-full rounded-lg border border-[#323646] bg-[#111218] px-3 py-2 text-xs text-white"
            />
            <textarea
              rows={3}
              value={boardDesc}
              onChange={(e) => setBoardDesc(e.target.value)}
              placeholder="Board description..."
              className="w-full rounded-lg border border-[#323646] bg-[#111218] p-3 text-xs text-white"
            />
            <button type="submit" className="w-full rounded-lg bg-[#c2f538] py-2 text-xs font-black text-[#141518] cursor-pointer">
              Add Forum Board Live
            </button>
          </form>

          <div className="lg:col-span-7 hb-card divide-y divide-[#252834]">
            {data.forums.map((f: any) => (
              <div key={f.id} className="px-4 py-3 flex items-center justify-between text-xs">
                <div>
                  <div className="font-bold text-white">{f.name}</div>
                  <div className="text-[11px] text-slate-400">/{f.slug} • Read: {f.min_role_read} • Post: {f.min_role_post}</div>
                </div>
                <span className="font-mono text-slate-400">{f.thread_count} threads</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
