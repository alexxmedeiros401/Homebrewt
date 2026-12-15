import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ExternalLink, MessageSquare, Scale, Search, ShieldCheck, Star, Zap } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { usePageMeta } from '../lib/usePageMeta';
import { steamBadgeClasses } from './ToolDetailPage';
import {
  SITE_NAME,
  STEAM_DISCLOSURE_META,
  TOOL_COMPARISONS,
  TOOL_ENRICHMENTS,
} from '../../shared/seo-content';
import type { ToolRadarItem } from '../../shared/types';

export function ToolRadarPage() {
  const { user, openAuthModal, toast } = useAuth();
  const [tools, setTools] = useState<ToolRadarItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('');
  const [q, setQ] = useState('');

  usePageMeta({
    title: `Best AI Game Dev Tools & Stacks (2026 Radar) — ${SITE_NAME}`,
    description:
      'Community-rated directory of AI coding agents, Godot/Unity/UE5 MCPs, 3D mesh generators, sprite pipelines, local NPC runtimes, and Valve 2026 Steam AI disclosure tags.',
    canonicalPath: '/tools',
  });

  const load = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (category) params.set('category', category);
    if (q.trim()) params.set('q', q.trim());
    apiFetch(`/api/tools?${params.toString()}`)
      .then((res) => setTools(res.tools || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [category, user?.id]);

  const handleRate = async (toolId: number, score: number) => {
    if (!user) return openAuthModal('login');
    try {
      const res = await apiFetch(`/api/tools/${toolId}/vote`, {
        method: 'POST',
        body: JSON.stringify({ score }),
      });
      setTools((prev) =>
        prev.map((t) =>
          t.id === toolId
            ? { ...t, rating_avg: res.rating_avg, votes_count: res.votes_count, my_vote: res.my_vote }
            : t,
        ),
      );
      toast(`Rated ${score}/5 stars!`, 'success');
    } catch (e: any) {
      toast(e.message, 'error');
    }
  };

  const categories = [
    '',
    '3D Generation',
    '2D & Texture Pipelines',
    'AI Coding Agents',
    'Game Engines',
    'In-Game NPC AI',
    'Audio & Music',
    'Animation & Video',
  ];

  return (
    <div className="space-y-5">
      <div className="hb-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2">
            <Zap className="w-5 h-5 text-[#c2f538]" /> AI Game Dev Stack Radar
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Community-benchmarked directory of the best 3D generators, sprite pipelines, coding agents, local NPC runtimes, and audio engines — rated live by shipping developers.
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
            placeholder="Filter AI tools..."
            className="rounded-lg border border-[#323646] bg-[#111218] pl-8 pr-3 py-2 text-xs text-white w-56"
          />
        </form>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {categories.map((c) => (
          <button
            key={c || 'all'}
            onClick={() => setCategory(c)}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
              category === c
                ? 'bg-[#c2f538] text-[#141518]'
                : 'border border-[#2f3342] bg-[#17171a] text-slate-300'
            }`}
          >
            {c || 'All Stacks'}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-64 rounded-xl bg-[#17171a] animate-pulse" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {tools.map((t) => (
            <div key={t.id} className="hb-card p-4 flex flex-col justify-between gap-3 hover:border-[#c2f538]/50">
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-[#c2f538]">
                      {t.category}
                    </span>
                    <h3 className="text-base font-black text-white">
                      <Link to={`/tools/${t.slug}`} className="hover:text-[#c2f538] transition-colors">
                        {t.name}
                      </Link>
                    </h3>
                    {TOOL_ENRICHMENTS[t.slug] && (
                      <span
                        className={`mt-1 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold ${steamBadgeClasses(TOOL_ENRICHMENTS[t.slug].steamDisclosure)}`}
                      >
                        <ShieldCheck className="w-3 h-3" />
                        {STEAM_DISCLOSURE_META[TOOL_ENRICHMENTS[t.slug].steamDisclosure].shortLabel}
                      </span>
                    )}
                  </div>
                  <div className="text-right shrink-0">
                    <div className="text-sm font-black text-amber-300 flex items-center justify-end gap-1">
                      <Star className="w-4 h-4 fill-current" /> {Number(t.rating_avg).toFixed(1)}
                    </div>
                    <div className="text-[10px] text-slate-500">{t.votes_count} votes</div>
                  </div>
                </div>
                <p className="text-xs text-slate-300 leading-relaxed">{t.description}</p>
                <div className="rounded-md bg-[#12141a] border border-[#282c38] px-2.5 py-1.5 text-[11px]">
                  <span className="text-slate-500">Best for:</span>{' '}
                  <span className="text-slate-200 font-medium">{t.best_for}</span>
                </div>
              </div>

              <div className="space-y-2.5 pt-2 border-t border-[#252834]">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-slate-400">Rate this tool:</span>
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((s) => (
                      <button
                        key={s}
                        onClick={() => handleRate(t.id, s)}
                        className="p-0.5 cursor-pointer hover:scale-110 transition-transform"
                        title={`Rate ${s}/5`}
                      >
                        <Star
                          className={`w-4 h-4 ${
                            (t.my_vote || 0) >= s ? 'text-[#c2f538] fill-current' : 'text-slate-600 hover:text-amber-300'
                          }`}
                        />
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex items-center justify-between text-xs">
                  <span className="text-[11px] text-slate-500">{t.pricing_model}</span>
                  <div className="flex items-center gap-2.5">
                    <Link
                      to={`/tools/${t.slug}`}
                      className="inline-flex items-center gap-1 font-bold text-[#c2f538] hover:underline"
                    >
                      Details →
                    </Link>
                    {t.featured_thread_slug && (
                      <Link
                        to={`/t/${t.featured_thread_slug}`}
                        className="inline-flex items-center gap-1 font-semibold text-slate-300 hover:text-white"
                      >
                        <MessageSquare className="w-3.5 h-3.5" /> Thread
                      </Link>
                    )}
                    <a
                      href={t.website}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-slate-400 hover:text-white"
                    >
                      Site <ExternalLink className="w-3 h-3" />
                    </a>
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="hb-card p-5 space-y-3">
        <h2 className="text-sm font-black text-white flex items-center gap-1.5">
          <Scale className="w-4 h-4 text-[#c2f538]" /> Head-to-Head Stack Comparisons
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {TOOL_COMPARISONS.map((cmp) => (
            <Link
              key={cmp.slug}
              to={`/tools/compare/${cmp.slug}`}
              className="rounded-lg border border-[#2c3142] bg-[#13151d] p-3.5 hover:border-[#c2f538]/50 transition-colors"
            >
              <div className="text-xs font-black text-white">{cmp.title}</div>
              <p className="text-[11px] text-slate-400 mt-1 line-clamp-2">{cmp.quickAnswer}</p>
            </Link>
          ))}
        </div>
      </div>
    </div>
  );
}
