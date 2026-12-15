import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Check, Copy, Download, FileCode2, ShieldAlert, Terminal } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { usePageMeta } from '../lib/usePageMeta';
import { AGENT_RULES, SITE_NAME } from '../../shared/seo-content';

export function RulesIndexPage() {
  const [engine, setEngine] = useState('');
  const engines = ['', ...Array.from(new Set(AGENT_RULES.map((r) => r.engine)))];
  const filtered = engine ? AGENT_RULES.filter((r) => r.engine === engine) : AGENT_RULES;

  usePageMeta({
    title: `Game Dev CLAUDE.md, .cursorrules & MCP Configs — ${SITE_NAME}`,
    description:
      'Production-tested CLAUDE.md, AGENTS.md, .cursor/rules, and mcp.json starter packs for Godot 4, Unity 6, Unreal Engine 5, Three.js/WebGPU, Roblox Studio, and Blender MCP.',
    canonicalPath: '/rules',
  });

  return (
    <div className="space-y-5">
      <div className="hb-card p-6 space-y-3">
        <div className="text-[11px] font-black uppercase tracking-wider text-[#c2f538] flex items-center gap-1.5">
          <Terminal className="w-3.5 h-3.5" /> Game Dev Agent Rules &amp; MCP Directory
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-white">
          CLAUDE.md, .cursorrules &amp; MCP Configs for Game Engines
        </h1>
        <p className="text-sm text-slate-300 max-w-3xl leading-relaxed">
          Drop-in version guardrails and Model Context Protocol (MCP) bridges tested by shipping AI game developers.
          Stop Claude Code, Cursor, and Codex from hallucinating legacy engine APIs or breaking scene state.
        </p>
        <div className="rounded-lg border border-[#c2f538]/30 bg-[#151a14] px-3.5 py-2.5 text-xs text-slate-200 flex items-center justify-between gap-3 flex-wrap">
          <span>
            <strong>IDE Pro Tip:</strong> Add <code className="text-[#c2f538]">https://homebrewt.com/llms.txt</code>{' '}
            inside Cursor <code>@Docs</code> or Claude Code to ingest every rule pack directly.
          </span>
          <a href="/llms.txt" className="font-bold text-[#c2f538] hover:underline">
            View /llms.txt →
          </a>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {engines.map((e) => (
          <button
            key={e || 'all'}
            onClick={() => setEngine(e)}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
              engine === e
                ? 'bg-[#c2f538] text-[#141518]'
                : 'border border-[#2f3342] bg-[#17171a] text-slate-300'
            }`}
          >
            {e || 'All Engines'}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((rule) => (
          <Link
            key={rule.slug}
            to={`/rules/${rule.slug}`}
            className="hb-card p-5 flex flex-col justify-between gap-3 hover:border-[#c2f538]/50 transition-colors"
          >
            <div className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[10px] font-black uppercase tracking-wider text-[#c2f538]">{rule.engine}</span>
                <span className="rounded border border-[#32374a] bg-[#12141b] px-2 py-0.5 text-[11px] font-mono text-slate-300">
                  {rule.targetFile}
                </span>
              </div>
              <h2 className="text-base font-black text-white">{rule.title}</h2>
              <p className="text-xs text-slate-300 leading-relaxed">{rule.summary}</p>
            </div>
            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#262a36] text-[11px]">
              <span className="text-slate-400">{rule.agentCompatibility.join(' · ')}</span>
              <span className="font-bold text-[#c2f538]">Copy Config →</span>
            </div>
          </Link>
        ))}
      </div>
    </div>
  );
}

export function RuleDetailPage() {
  const { slug } = useParams();
  const { toast } = useAuth();
  const [copied, setCopied] = useState(false);
  const rule = AGENT_RULES.find((r) => r.slug === slug);

  usePageMeta({
    title: rule ? `${rule.title} — ${SITE_NAME}` : `Agent Rule Pack — ${SITE_NAME}`,
    description: rule?.summary,
    canonicalPath: rule ? `/rules/${rule.slug}` : '/rules',
  });

  if (!rule) {
    return (
      <div className="hb-card p-8 text-center space-y-3">
        <h1 className="text-xl font-black text-white">Rule Pack Not Found</h1>
        <Link to="/rules" className="text-sm font-bold text-[#c2f538] hover:underline">
          ← Browse All Game Dev Agent Rules
        </Link>
      </div>
    );
  }

  return (
    <article className="space-y-5">
      <Link to="/rules" className="inline-flex items-center gap-1.5 text-xs font-bold text-[#c2f538] hover:underline">
        <ArrowLeft className="w-3.5 h-3.5" /> All Game Dev Agent Rules
      </Link>

      <div className="hb-card p-6 space-y-3">
        <div className="flex items-center flex-wrap gap-2 text-[11px]">
          <span className="rounded bg-[#c2f538] px-2 py-0.5 font-black uppercase text-[#121316]">{rule.engine}</span>
          <span className="rounded border border-[#32374a] bg-[#12141b] px-2 py-0.5 font-mono text-slate-200">
            {rule.targetFile}
          </span>
          <span className="text-slate-400">Works with: {rule.agentCompatibility.join(', ')}</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-black text-white">{rule.title}</h1>
        <p className="text-sm text-slate-300 leading-relaxed">{rule.summary}</p>
      </div>

      <div className="hb-card p-5 space-y-2.5">
        <h2 className="text-sm font-black text-white flex items-center gap-1.5">
          <ShieldAlert className="w-4 h-4 text-[#c2f538]" /> Common AI Game Dev Bugs This Rule Prevents
        </h2>
        <ul className="list-disc pl-5 space-y-1.5 text-xs text-slate-300">
          {rule.bugsPrevented.map((b) => (
            <li key={b}>{b}</li>
          ))}
        </ul>
      </div>

      <div className="hb-card p-5 space-y-3">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <h2 className="text-sm font-black text-white flex items-center gap-1.5">
            <FileCode2 className="w-4 h-4 text-[#c2f538]" /> Copy-Paste Into <code>{rule.targetFile}</code>
          </h2>
          <div className="flex items-center gap-2">
            <button
              onClick={async () => {
                await navigator.clipboard.writeText(rule.content);
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
                toast(`${rule.targetFile} copied to clipboard!`, 'success');
              }}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#c2f538] px-3 py-1.5 text-xs font-black text-[#121316] cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied!' : 'Copy Rules'}
            </button>
            <a
              href={`/rules/${rule.slug}.md`}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#353a4b] bg-[#1c1f29] px-3 py-1.5 text-xs font-bold text-slate-200 hover:border-[#c2f538]/60"
            >
              <Download className="w-3.5 h-3.5 text-[#c2f538]" /> Raw .md
            </a>
          </div>
        </div>
        <pre className="rounded-lg border border-[#2b2f3f] bg-[#0f1117] p-4 text-xs font-mono text-[#e7f7b8] leading-relaxed overflow-x-auto whitespace-pre-wrap">
          <code>{rule.content}</code>
        </pre>
      </div>
    </article>
  );
}
