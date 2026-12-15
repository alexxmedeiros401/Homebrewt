import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  MessageSquare,
  Scale,
  ShieldCheck,
  Star,
  Terminal,
} from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { usePageMeta } from '../lib/usePageMeta';
import { BlueprintCard } from '../components/BlueprintCard';
import {
  SITE_NAME,
  STEAM_DISCLOSURE_META,
  TOOL_COMPARISONS,
  type SteamDisclosureTier,
} from '../../shared/seo-content';

export function steamBadgeClasses(tier: SteamDisclosureTier): string {
  if (tier === 'backend_exempt') return 'border-emerald-500/40 bg-emerald-950/40 text-emerald-300';
  if (tier === 'player_facing') return 'border-amber-500/40 bg-amber-950/40 text-amber-200';
  if (tier === 'live_runtime') return 'border-sky-500/40 bg-sky-950/40 text-sky-200';
  return 'border-[#363b4d] bg-[#141722] text-slate-200';
}

export function ToolDetailPage() {
  const { slug } = useParams();
  const { user, openAuthModal, toast } = useAuth();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    apiFetch(`/api/tools/${encodeURIComponent(slug)}`)
      .then((res) => setData(res))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [slug, user?.id]);

  const tool = data?.tool;
  usePageMeta({
    title: tool ? `${tool.name} for Game Development — ${SITE_NAME}` : `AI Game Dev Tool — ${SITE_NAME}`,
    description: tool?.description,
    canonicalPath: slug ? `/tools/${slug}` : '/tools',
  });

  const handleRate = async (score: number) => {
    if (!user) return openAuthModal('login');
    if (!tool) return;
    try {
      const res = await apiFetch(`/api/tools/${tool.id}/vote`, {
        method: 'POST',
        body: JSON.stringify({ score }),
      });
      setData((prev: any) =>
        prev
          ? {
              ...prev,
              tool: { ...prev.tool, rating_avg: res.rating_avg, votes_count: res.votes_count, my_vote: res.my_vote },
            }
          : prev,
      );
      toast(`Rated ${tool.name} ${score}/5!`, 'success');
    } catch (e: any) {
      toast(e.message, 'error');
    }
  };

  if (loading) return <div className="h-72 rounded-xl bg-[#17171a] animate-pulse" />;
  if (!tool) {
    return (
      <div className="hb-card p-8 text-center space-y-3">
        <h1 className="text-xl font-black text-white">Tool Not Found</h1>
        <p className="text-sm text-slate-400">This tool page does not exist in the Homebrewt AI Game Dev Radar.</p>
        <Link to="/tools" className="inline-flex items-center gap-1.5 text-sm font-bold text-[#c2f538] hover:underline">
          <ArrowLeft className="w-4 h-4" /> Back to AI Tools Radar
        </Link>
      </div>
    );
  }

  const disclosure = tool.steam_disclosure || STEAM_DISCLOSURE_META.engine_platform;
  const enrichment = tool.enrichment || { engines: [], strengths: [], watchouts: [] };

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <Link to="/tools" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#c2f538] hover:underline">
          <ArrowLeft className="w-3.5 h-3.5" /> All AI Game Dev Tools
        </Link>
        <span className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[11px] font-bold ${steamBadgeClasses(disclosure.tier)}`}>
          <ShieldCheck className="w-3.5 h-3.5" /> {disclosure.shortLabel}
        </span>
      </div>

      {/* Hero Card */}
      <div className="hb-card p-6 space-y-4">
        <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
          <div className="space-y-2">
            <span className="text-[11px] font-black uppercase tracking-wider text-[#c2f538]">{tool.category}</span>
            <h1 className="text-2xl sm:text-3xl font-black text-white">{tool.name} for AI Game Development</h1>
            <p className="text-sm text-slate-300 max-w-2xl leading-relaxed">{tool.description}</p>
          </div>
          <div className="rounded-xl border border-[#2d3140] bg-[#12141b] p-4 min-w-[200px] space-y-2">
            <div className="flex items-center gap-2">
              <Star className="w-5 h-5 text-amber-300 fill-current" />
              <span className="text-2xl font-black text-white">{Number(tool.rating_avg).toFixed(1)}</span>
              <span className="text-xs text-slate-400">/ 5 ({tool.votes_count} votes)</span>
            </div>
            <div className="flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((s) => (
                <button
                  key={s}
                  onClick={() => handleRate(s)}
                  className="p-0.5 cursor-pointer hover:scale-110 transition-transform"
                  title={`Rate ${s}/5`}
                >
                  <Star className={`w-4 h-4 ${(tool.my_vote || 0) >= s ? 'text-[#c2f538] fill-current' : 'text-slate-600 hover:text-amber-300'}`} />
                </button>
              ))}
            </div>
            <div className="text-xs text-slate-400">Pricing: <strong className="text-slate-200">{tool.pricing_model}</strong></div>
            <a
              href={tool.website}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2f538] px-3 py-1.5 text-xs font-black text-[#121316] hover:bg-[#d4ff63]"
            >
              Visit Official Site <ExternalLink className="w-3.5 h-3.5" />
            </a>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-2 border-t border-[#262a36]">
          <div className="rounded-lg border border-[#2a2e3d] bg-[#12141b] p-3.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1">Best For</div>
            <div className="text-sm font-semibold text-white">{tool.best_for}</div>
          </div>
          <div className="rounded-lg border border-[#2a2e3d] bg-[#12141b] p-3.5">
            <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-1.5">Compatible Engines &amp; Pipelines</div>
            <div className="flex flex-wrap gap-1.5">
              {(enrichment.engines || []).map((eng: string) => (
                <span key={eng} className="rounded bg-[#1e2230] border border-[#32374a] px-2 py-0.5 text-[11px] font-semibold text-slate-200">
                  {eng}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Steam Disclosure Callout */}
      <div className={`rounded-xl border p-4 space-y-1 ${steamBadgeClasses(disclosure.tier)}`}>
        <div className="text-xs font-black uppercase tracking-wider flex items-center gap-1.5">
          <ShieldCheck className="w-4 h-4" /> Valve 2026 Steam AI Disclosure Status — {disclosure.shortLabel}
        </div>
        <p className="text-xs leading-relaxed opacity-95">{disclosure.summary}</p>
        <Link to="/guides/steam-ai-disclosure-2026-checklist" className="inline-block text-xs font-bold underline pt-1">
          Read the full 2026 Steam AI Disclosure Checklist →
        </Link>
      </div>

      {/* Strengths & Watchouts */}
      {(enrichment.strengths?.length > 0 || enrichment.watchouts?.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="hb-card p-5 space-y-2.5">
            <h2 className="text-sm font-black text-white flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-emerald-400" /> Production Strengths
            </h2>
            <ul className="space-y-2 text-xs text-slate-300 leading-relaxed list-disc pl-4">
              {enrichment.strengths.map((s: string) => (
                <li key={s}>{s}</li>
              ))}
            </ul>
          </div>
          <div className="hb-card p-5 space-y-2.5">
            <h2 className="text-sm font-black text-white flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 text-amber-400" /> Watchouts &amp; Caveats
            </h2>
            <ul className="space-y-2 text-xs text-slate-300 leading-relaxed list-disc pl-4">
              {enrichment.watchouts.map((w: string) => (
                <li key={w}>{w}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {/* Quick Setup Snippet */}
      {enrichment.setupSnippet && (
        <div className="hb-card p-5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-black text-white flex items-center gap-1.5">
              <Terminal className="w-4 h-4 text-[#c2f538]" /> Quick Game Dev Setup
            </h2>
            <button
              onClick={async () => {
                await navigator.clipboard.writeText(enrichment.setupSnippet);
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
                toast('Setup snippet copied!', 'success');
              }}
              className="inline-flex items-center gap-1 rounded-md bg-[#c2f538] px-2.5 py-1 text-[11px] font-black text-[#121316] cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
          </div>
          <pre className="rounded-lg border border-[#2b2f3f] bg-[#101218] p-3.5 text-xs font-mono text-[#e7f7b8] overflow-x-auto">
            <code>{enrichment.setupSnippet}</code>
          </pre>
        </div>
      )}

      {/* Head-to-Head Comparisons */}
      {data.comparisons?.length > 0 && (
        <div className="hb-card p-5 space-y-3">
          <h2 className="text-sm font-black text-white flex items-center gap-1.5">
            <Scale className="w-4 h-4 text-[#c2f538]" /> Head-to-Head Comparisons
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.comparisons.map((cmp: any) => (
              <Link
                key={cmp.slug}
                to={`/tools/compare/${cmp.slug}`}
                className="rounded-lg border border-[#2c3142] bg-[#13151d] p-3.5 hover:border-[#c2f538]/50 transition-colors"
              >
                <div className="text-sm font-bold text-white">{cmp.title}</div>
                <p className="text-xs text-slate-400 mt-1 line-clamp-2">{cmp.quickAnswer}</p>
              </Link>
            ))}
          </div>
        </div>
      )}

      {/* Related Blueprints */}
      {data.related_blueprints?.length > 0 && (
        <div className="space-y-2">
          <h2 className="text-base font-black text-white">Verified Blueprints Using {tool.name}</h2>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {data.related_blueprints.map((bp: any) => (
              <BlueprintCard key={bp.id} blueprint={bp} showThreadLink />
            ))}
          </div>
        </div>
      )}

      {/* Related Community Threads */}
      {data.related_threads?.length > 0 && (
        <div className="hb-card p-5 space-y-3">
          <h2 className="text-sm font-black text-white flex items-center gap-1.5">
            <MessageSquare className="w-4 h-4 text-[#c2f538]" /> Active Homebrewt Discussions
          </h2>
          <div className="divide-y divide-[#252834]">
            {data.related_threads.map((t: any) => (
              <Link
                key={t.id}
                to={`/t/${t.slug}`}
                className="flex items-center justify-between gap-3 py-2.5 hover:text-[#c2f538] transition-colors"
              >
                <div>
                  <div className="text-sm font-bold text-white hover:text-[#c2f538]">{t.title}</div>
                  <div className="text-[11px] text-slate-400">{t.forum_name}</div>
                </div>
                <span className="text-xs text-slate-400 shrink-0">{t.reply_count} replies</span>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function ToolComparisonPage() {
  const { slug } = useParams();
  const cmp = TOOL_COMPARISONS.find((c) => c.slug === slug);

  usePageMeta({
    title: cmp ? `${cmp.title} — ${SITE_NAME}` : `Tool Comparison — ${SITE_NAME}`,
    description: cmp?.metaDescription,
    canonicalPath: cmp ? `/tools/compare/${cmp.slug}` : '/tools',
  });

  if (!cmp) {
    return (
      <div className="hb-card p-8 text-center space-y-3">
        <h1 className="text-xl font-black text-white">Comparison Not Found</h1>
        <Link to="/tools" className="text-sm font-bold text-[#c2f538] hover:underline">
          ← Back to AI Tools Radar
        </Link>
      </div>
    );
  }

  return (
    <article className="space-y-5">
      <Link to="/tools" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#c2f538] hover:underline">
        <ArrowLeft className="w-3.5 h-3.5" /> All AI Game Dev Tools &amp; Comparisons
      </Link>

      <div className="hb-card p-6 space-y-4">
        <div className="text-[11px] font-black uppercase tracking-wider text-[#c2f538]">
          Head-to-Head Comparison · Updated {cmp.updatedAt}
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-white">{cmp.title}</h1>
        <div className="rounded-lg border-l-4 border-[#c2f538] bg-[#13161f] p-4 text-sm text-slate-200 leading-relaxed">
          <strong className="text-[#c2f538] block mb-1">Quick Verdict</strong>
          {cmp.quickAnswer}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-[#2e3345] bg-[#131620]">
                {cmp.columns.map((col) => (
                  <th key={col} className="p-3 font-black text-white">
                    {col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#252938]">
              {cmp.rows.map((row, idx) => (
                <tr key={idx}>
                  {row.map((cell, ci) => (
                    <td key={ci} className={`p-3 ${ci === 0 ? 'font-bold text-white' : 'text-slate-300'}`}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {cmp.chooseVerdicts.map((v) => (
          <div key={v.label} className="hb-card p-5 space-y-1.5">
            <h2 className="text-sm font-black text-[#c2f538]">{v.label}</h2>
            <p className="text-xs text-slate-300 leading-relaxed">{v.reason}</p>
          </div>
        ))}
      </div>

      <div className="hb-card p-5 space-y-3">
        <h2 className="text-base font-black text-white">Frequently Asked Questions</h2>
        <div className="space-y-3">
          {cmp.faqs.map((f) => (
            <div key={f.q} className="rounded-lg border border-[#282c3b] bg-[#12141c] p-4">
              <h3 className="text-sm font-bold text-white">{f.q}</h3>
              <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{f.a}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {cmp.toolSlugs.map((ts) => (
          <Link
            key={ts}
            to={`/tools/${ts}`}
            className="rounded-lg border border-[#32374a] bg-[#171923] px-3 py-1.5 text-xs font-bold text-[#c2f538] hover:border-[#c2f538]"
          >
            Inspect {ts} Tool Page →
          </Link>
        ))}
      </div>
    </article>
  );
}
