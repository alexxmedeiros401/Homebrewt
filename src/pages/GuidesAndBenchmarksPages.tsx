import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, BarChart3, BookOpen, Compass, Info, ShieldCheck, Terminal, Wrench } from 'lucide-react';
import { usePageMeta } from '../lib/usePageMeta';
import {
  BENCHMARKS,
  BRAND_DISAMBIGUATION,
  BRAND_ENTITY_BOILERPLATE,
  PILLAR_GUIDES,
  SITE_NAME,
} from '../../shared/seo-content';

export function GuidesIndexPage() {
  usePageMeta({
    title: `Vibe Coding Games & AI Game Dev Playbooks (2026 Guides) — ${SITE_NAME}`,
    description:
      'Step-by-step engineering playbooks for vibe coding games, Godot 4 & Unity 6 MCP servers, breaking the Prompt Wall, and Valve’s 2026 Steam AI disclosure rules.',
    canonicalPath: '/guides',
  });

  return (
    <div className="space-y-5">
      <div className="hb-card p-6 space-y-2">
        <div className="text-[11px] font-black uppercase tracking-wider text-[#c2f538] flex items-center gap-1.5">
          <BookOpen className="w-3.5 h-3.5" /> Homebrewt Production Playbooks
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-white">
          AI Game Dev &amp; Vibe Coding Games Guides
        </h1>
        <p className="text-sm text-slate-300 max-w-3xl">
          Practical, hype-free workflows written for dedicated AI-powered game developers who want to move past
          one-prompt toys and ship real games.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {PILLAR_GUIDES.map((g) => (
          <Link
            key={g.slug}
            to={`/guides/${g.slug}`}
            className="hb-card p-5 flex flex-col justify-between gap-3 hover:border-[#c2f538]/50 transition-colors"
          >
            <div className="space-y-2">
              <div className="text-[10px] font-black uppercase tracking-wider text-[#c2f538]">{g.eyebrow}</div>
              <h2 className="text-base font-black text-white leading-snug">{g.title}</h2>
              <p className="text-xs text-slate-300 leading-relaxed">{g.metaDescription}</p>
            </div>
            <div className="flex items-center justify-between text-[11px] pt-2 border-t border-[#252834]">
              <span className="text-slate-400">Updated {g.updatedAt}</span>
              <span className="font-bold text-[#c2f538]">Read Playbook →</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function GuideDetailPage() {
  const { slug } = useParams();
  const guide = PILLAR_GUIDES.find((g) => g.slug === slug);

  usePageMeta({
    title: guide ? `${guide.title} — ${SITE_NAME}` : `Guide — ${SITE_NAME}`,
    description: guide?.metaDescription,
    canonicalPath: guide ? `/guides/${guide.slug}` : '/guides',
  });

  if (!guide) {
    return (
      <div className="hb-card p-8 text-center space-y-3">
        <h1 className="text-xl font-black text-white">Guide Not Found</h1>
        <Link to="/guides" className="text-sm font-bold text-[#c2f538] hover:underline">
          ← Browse All Playbooks
        </Link>
      </div>
    );
  }

  return (
    <article className="space-y-5">
      <Link to="/guides" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#c2f538] hover:underline">
        <ArrowLeft className="w-3.5 h-3.5" /> All Playbooks &amp; Guides
      </Link>

      <div className="hb-card p-6 space-y-4">
        <div className="text-[11px] font-black uppercase tracking-wider text-[#c2f538]">
          {guide.eyebrow} · Updated {guide.updatedAt} · By{' '}
          <Link to={`/u/${encodeURIComponent(guide.authorUsername)}`} className="underline">
            {guide.authorUsername}
          </Link>
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-white leading-tight">{guide.title}</h1>
        <div className="rounded-lg border-l-4 border-[#c2f538] bg-[#13161f] p-4 text-sm text-slate-200 leading-relaxed">
          <strong className="text-[#c2f538] block mb-1">Quick Answer</strong>
          {guide.quickAnswer}
        </div>

        {guide.table && (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs sm:text-sm">
              <thead>
                <tr className="border-b border-[#2e3345] bg-[#131620]">
                  {guide.table.headers.map((h) => (
                    <th key={h} className="p-3 font-black text-white">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-[#252938]">
                {guide.table.rows.map((row, i) => (
                  <tr key={i}>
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
        )}
      </div>

      {guide.sections.map((sec) => (
        <section key={sec.question} className="hb-card p-6 space-y-3">
          <h2 className="text-lg font-black text-white">{sec.question}</h2>
          <p className="text-sm text-slate-300 leading-relaxed">{sec.answer}</p>
          {sec.bullets && (
            <ul className="list-disc pl-5 space-y-1.5 text-sm text-slate-300">
              {sec.bullets.map((b) => (
                <li key={b}>{b}</li>
              ))}
            </ul>
          )}
          {sec.code && (
            <div className="space-y-1.5">
              <div className="text-[11px] font-bold text-[#c2f538]">{sec.code.label}</div>
              <pre className="rounded-lg border border-[#2b2f3f] bg-[#0f1117] p-3.5 text-xs font-mono text-[#e7f7b8] overflow-x-auto">
                <code>{sec.code.snippet}</code>
              </pre>
            </div>
          )}
        </section>
      ))}

      {guide.faqs.length > 0 && (
        <section className="hb-card p-6 space-y-3">
          <h2 className="text-base font-black text-white">Frequently Asked Questions</h2>
          <div className="space-y-3">
            {guide.faqs.map((f) => (
              <div key={f.q} className="rounded-lg border border-[#282c3b] bg-[#12141c] p-4">
                <h3 className="text-sm font-bold text-white">{f.q}</h3>
                <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{f.a}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {(guide.relatedRuleSlugs?.length || guide.relatedToolSlugs?.length) && (
        <div className="flex flex-wrap gap-2">
          {guide.relatedRuleSlugs?.map((rs) => (
            <Link
              key={rs}
              to={`/rules/${rs}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#32374a] bg-[#171923] px-3 py-1.5 text-xs font-bold text-[#c2f538] hover:border-[#c2f538]"
            >
              <Terminal className="w-3.5 h-3.5" /> Rule Pack: {rs}
            </Link>
          ))}
          {guide.relatedToolSlugs?.map((ts) => (
            <Link
              key={ts}
              to={`/tools/${ts}`}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#32374a] bg-[#171923] px-3 py-1.5 text-xs font-bold text-slate-200 hover:border-[#c2f538]"
            >
              <Wrench className="w-3.5 h-3.5 text-[#c2f538]" /> Tool: {ts}
            </Link>
          ))}
        </div>
      )}
    </article>
  );
}

export function BenchmarksIndexPage() {
  usePageMeta({
    title: `AI Game Dev Benchmarks & Empirical Studies (2026) — ${SITE_NAME}`,
    description:
      'Quarterly Homebrewt empirical benchmarks comparing LLMs for Godot/Unity/Three.js and AI 3D generators (Tripo3D, Meshy, Rodin, Hunyuan3D, TRELLIS).',
    canonicalPath: '/benchmarks',
  });

  return (
    <div className="space-y-5">
      <div className="hb-card p-6 space-y-2">
        <div className="text-[11px] font-black uppercase tracking-wider text-[#c2f538] flex items-center gap-1.5">
          <BarChart3 className="w-3.5 h-3.5" /> Empirical Datasets · Updated Quarterly
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-white">Homebrewt AI Game Dev Benchmarks</h1>
        <p className="text-sm text-slate-300 max-w-3xl">
          Reproducible game engineering evaluations testing coding models and 3D/2D/audio asset pipelines against real
          engine requirements — not generic web demos.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {BENCHMARKS.map((bm) => (
          <Link
            key={bm.slug}
            to={`/benchmarks/${bm.slug}`}
            className="hb-card p-5 flex flex-col justify-between gap-3 hover:border-[#c2f538]/50 transition-colors"
          >
            <div className="space-y-2">
              <span className="rounded bg-[#c2f538] px-2 py-0.5 text-[10px] font-black uppercase text-[#121316]">
                {bm.quarter} Dataset
              </span>
              <h2 className="text-base font-black text-white">{bm.title}</h2>
              <p className="text-xs text-slate-300 leading-relaxed">{bm.metaDescription}</p>
            </div>
            <div className="flex items-center justify-between text-[11px] pt-2 border-t border-[#252834]">
              <span className="text-slate-400">Updated {bm.updatedAt}</span>
              <span className="font-bold text-[#c2f538]">View Matrix →</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function BenchmarkDetailPage() {
  const { slug } = useParams();
  const bm = BENCHMARKS.find((b) => b.slug === slug);

  usePageMeta({
    title: bm ? `${bm.title} — ${SITE_NAME}` : `Benchmark — ${SITE_NAME}`,
    description: bm?.metaDescription,
    canonicalPath: bm ? `/benchmarks/${bm.slug}` : '/benchmarks',
  });

  if (!bm) {
    return (
      <div className="hb-card p-8 text-center space-y-3">
        <h1 className="text-xl font-black text-white">Benchmark Not Found</h1>
        <Link to="/benchmarks" className="text-sm font-bold text-[#c2f538] hover:underline">
          ← Browse All Benchmarks
        </Link>
      </div>
    );
  }

  return (
    <article className="space-y-5">
      <Link to="/benchmarks" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#c2f538] hover:underline">
        <ArrowLeft className="w-3.5 h-3.5" /> All Homebrewt Benchmarks
      </Link>

      <div className="hb-card p-6 space-y-4">
        <div className="text-[11px] font-black uppercase tracking-wider text-[#c2f538]">
          {bm.quarter} Empirical Benchmark · Updated {bm.updatedAt}
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-white">{bm.title}</h1>
        <div className="rounded-lg border-l-4 border-[#c2f538] bg-[#13161f] p-4 text-sm text-slate-200 leading-relaxed">
          <strong className="text-[#c2f538] block mb-1">Summary Verdict</strong>
          {bm.quickAnswer}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-[#2e3345] bg-[#131620]">
                {bm.headers.map((h) => (
                  <th key={h} className="p-3 font-black text-white">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[#252938]">
              {bm.rows.map((row, idx) => (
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
        <div className="hb-card p-5 space-y-2">
          <h2 className="text-sm font-black text-white">Methodology</h2>
          <p className="text-xs text-slate-300 leading-relaxed">{bm.methodology}</p>
        </div>
        <div className="hb-card p-5 space-y-2">
          <h2 className="text-sm font-black text-white">Key Takeaways</h2>
          <ul className="list-disc pl-4 space-y-1.5 text-xs text-slate-300 leading-relaxed">
            {bm.takeaways.map((t) => (
              <li key={t}>{t}</li>
            ))}
          </ul>
        </div>
      </div>
    </article>
  );
}

export function AboutPage() {
  usePageMeta({
    title: 'About Homebrewt.com — AI Game Dev & Vibe Coding Games Community',
    description: BRAND_ENTITY_BOILERPLATE,
    canonicalPath: '/about',
  });

  return (
    <article className="space-y-5">
      <div className="hb-card p-6 space-y-3">
        <div className="text-[11px] font-black uppercase tracking-wider text-[#c2f538] flex items-center gap-1.5">
          <Compass className="w-3.5 h-3.5" /> About Homebrewt.com
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-white">
          The AI Game Dev Community Where Vibe Coding Ships Real Games
        </h1>
        <p className="text-sm text-slate-300 leading-relaxed">{BRAND_ENTITY_BOILERPLATE}</p>
        <p className="text-sm text-slate-300 leading-relaxed">
          We exist for hard-working, dedicated AI-powered game developers who want cutting-edge models, engine MCP
          servers, ComfyUI asset pipelines, honest playtest scorecards, and real shipping discipline across Godot 4,
          Unity 6, Unreal Engine 5, Three.js/WebGPU, Roblox Studio, and Blender.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <Link to="/guides" className="hb-card p-4 hover:border-[#c2f538]/50">
          <BookOpen className="w-5 h-5 text-[#c2f538] mb-2" />
          <h2 className="text-sm font-black text-white">Playbooks &amp; Guides</h2>
          <p className="text-xs text-slate-400 mt-1">Vibe coding games, MCP servers &amp; Steam AI compliance.</p>
        </Link>
        <Link to="/rules" className="hb-card p-4 hover:border-[#c2f538]/50">
          <Terminal className="w-5 h-5 text-[#c2f538] mb-2" />
          <h2 className="text-sm font-black text-white">Agent Rules &amp; MCPs</h2>
          <p className="text-xs text-slate-400 mt-1">Copyable CLAUDE.md, .cursorrules &amp; mcp.json packs.</p>
        </Link>
        <Link to="/benchmarks" className="hb-card p-4 hover:border-[#c2f538]/50">
          <ShieldCheck className="w-5 h-5 text-[#c2f538] mb-2" />
          <h2 className="text-sm font-black text-white">Empirical Benchmarks</h2>
          <p className="text-xs text-slate-400 mt-1">Quarterly LLM coding &amp; 3D mesh topology evaluations.</p>
        </Link>
      </div>

      <div className="rounded-xl border border-[#2d3140] bg-[#13151d] p-4 flex items-start gap-3">
        <Info className="w-4 h-4 text-[#c2f538] shrink-0 mt-0.5" />
        <div className="text-xs text-slate-300 leading-relaxed">
          <strong className="text-white block mb-0.5">Brand Disambiguation</strong>
          {BRAND_DISAMBIGUATION}
        </div>
      </div>
    </article>
  );
}
