import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, MessageSquare, Sparkles } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { usePageMeta } from '../lib/usePageMeta';
import { BlueprintCard } from '../components/BlueprintCard';
import { SITE_NAME } from '../../shared/seo-content';

export function BlueprintDetailPage() {
  const { slug } = useParams();
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!slug) return;
    setLoading(true);
    apiFetch(`/api/blueprints/${encodeURIComponent(slug)}`)
      .then((res) => setData(res))
      .catch(() => setData(null))
      .finally(() => setLoading(false));
  }, [slug]);

  const bp = data?.blueprint;
  usePageMeta({
    title: bp ? `${bp.title} (${bp.tool_name}) — ${SITE_NAME}` : `Prompt Blueprint — ${SITE_NAME}`,
    description: bp?.output_notes || bp?.prompt_text?.slice(0, 160),
    canonicalPath: bp?.slug ? `/blueprints/${bp.slug}` : '/blueprints',
  });

  if (loading) return <div className="h-72 rounded-xl bg-[#17171a] animate-pulse" />;
  if (!bp) {
    return (
      <div className="hb-card p-8 text-center space-y-3">
        <h1 className="text-xl font-black text-white">Blueprint Not Found</h1>
        <Link to="/blueprints" className="text-sm font-bold text-[#c2f538] hover:underline">
          ← Browse All Blueprints
        </Link>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <Link to="/blueprints" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#c2f538] hover:underline">
        <ArrowLeft className="w-3.5 h-3.5" /> Back to Blueprint Library
      </Link>

      <div className="space-y-2">
        <div className="text-[11px] font-black uppercase tracking-wider text-[#c2f538] flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5" /> Verified Production Blueprint · {bp.category}
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-white">{bp.title}</h1>
        <p className="text-xs text-slate-400">
          Shared by{' '}
          <Link to={`/u/${encodeURIComponent(bp.author_username)}`} className="text-white font-bold hover:text-[#c2f538]">
            {bp.author_username}
          </Link>{' '}
          · Stack: <strong className="text-slate-200">{bp.tool_name}</strong>
          {bp.model_version ? ` (${bp.model_version})` : ''}
        </p>
      </div>

      <BlueprintCard blueprint={bp} showThreadLink />

      {bp.thread_slug && (
        <div className="hb-card p-4 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-2 text-xs text-slate-300">
            <MessageSquare className="w-4 h-4 text-[#c2f538]" />
            <span>
              Discuss improvements, benchmarks, or forks in <strong className="text-white">{bp.thread_title}</strong>
            </span>
          </div>
          <Link
            to={`/t/${bp.thread_slug}`}
            className="rounded-lg bg-[#c2f538] px-3 py-1.5 text-xs font-black text-[#121316]"
          >
            Open Source Thread →
          </Link>
        </div>
      )}

      {data.related?.length > 0 && (
        <div className="hb-card p-5 space-y-3">
          <h2 className="text-sm font-black text-white">More Production Blueprints</h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {data.related.map((item: any) => (
              <Link
                key={item.id}
                to={`/blueprints/${item.slug}`}
                className="rounded-lg border border-[#2c3142] bg-[#13151d] p-3.5 hover:border-[#c2f538]/50"
              >
                <div className="text-sm font-bold text-white">{item.title}</div>
                <div className="text-[11px] text-slate-400 mt-1">
                  {item.tool_name} · {item.copies_count} copies
                </div>
              </Link>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
