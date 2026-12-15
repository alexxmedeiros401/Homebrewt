import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, Copy, Cpu, GitFork, Sparkles } from 'lucide-react';
import type { PromptBlueprint } from '../../shared/types';
import { makeBlueprintSlug } from '../../shared/seo-content';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';

export function BlueprintCard({
  blueprint,
  showThreadLink = false,
}: {
  blueprint: PromptBlueprint;
  showThreadLink?: boolean;
}) {
  const { user, openAuthModal, toast } = useAuth();
  const [copied, setCopied] = useState(false);
  const [copies, setCopies] = useState(blueprint.copies_count);
  const [forks, setForks] = useState(blueprint.forks_count);
  const [showNeg, setShowNeg] = useState(false);

  const handleCopy = async () => {
    const fullText = blueprint.negative_prompt
      ? `PROMPT:\n${blueprint.prompt_text}\n\nNEGATIVE:\n${blueprint.negative_prompt}`
      : blueprint.prompt_text;
    await navigator.clipboard.writeText(fullText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
    try {
      const res = await apiFetch(`/api/blueprints/${blueprint.id}/copy`, { method: 'POST' });
      setCopies(res.copies_count);
    } catch {
      // ignore
    }
    toast('Prompt Blueprint copied to clipboard!', 'success');
  };

  const handleFork = async () => {
    if (!user) {
      openAuthModal('login');
      return;
    }
    try {
      const res = await apiFetch(`/api/blueprints/${blueprint.id}/fork`, { method: 'POST' });
      setForks(res.forks_count);
      toast('Bookmarked & counted blueprint remix!', 'success');
    } catch (e: any) {
      toast(e.message, 'error');
    }
  };

  const paramEntries = Object.entries(blueprint.parameters || {});

  return (
    <div className="my-3 rounded-xl border border-[#c2f538]/30 bg-gradient-to-br from-[#191d19] via-[#171820] to-[#15161c] overflow-hidden shadow-lg">
      {/* Header */}
      <div className="flex items-center justify-between gap-3 flex-wrap px-4 py-2.5 border-b border-[#2b2f3c] bg-[#1b1f27]/80">
        <div className="flex items-center gap-2 min-w-0">
          <span className="inline-flex items-center gap-1 rounded bg-[#c2f538] px-2 py-0.5 text-[10px] font-black uppercase tracking-wider text-[#141519]">
            <Sparkles className="w-3 h-3" /> Prompt Blueprint
          </span>
          <h4 className="text-sm font-bold text-white truncate">
            <Link
              to={`/blueprints/${makeBlueprintSlug(blueprint.id, blueprint.title)}`}
              className="hover:text-[#c2f538] transition-colors"
            >
              {blueprint.title}
            </Link>
          </h4>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span className="inline-flex items-center gap-1 rounded-md border border-[#363b4d] bg-[#12141b] px-2 py-0.5 text-slate-300 font-medium">
            <Cpu className="w-3 h-3 text-[#c2f538]" />
            {blueprint.tool_name}
          </span>
          {blueprint.model_version && (
            <span className="hidden sm:inline rounded-md border border-[#303444] px-2 py-0.5 text-[11px] font-mono text-slate-400">
              {blueprint.model_version}
            </span>
          )}
        </div>
      </div>

      {/* Body */}
      <div className="p-4 space-y-3">
        <div className="rounded-lg border border-[#2c3040] bg-[#101218] p-3 font-mono text-xs sm:text-[13px] text-[#e7f7b8] leading-relaxed whitespace-pre-wrap">
          {blueprint.prompt_text}
        </div>

        {blueprint.negative_prompt && (
          <div>
            <button
              onClick={() => setShowNeg((v) => !v)}
              className="text-xs font-semibold text-rose-300 hover:underline cursor-pointer"
            >
              {showNeg ? 'Hide Negative Prompt' : 'Show Negative Prompt'}
            </button>
            {showNeg && (
              <div className="mt-1.5 rounded-lg border border-rose-500/25 bg-rose-950/20 p-2.5 font-mono text-xs text-rose-200">
                {blueprint.negative_prompt}
              </div>
            )}
          </div>
        )}

        {paramEntries.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {paramEntries.map(([k, v]) => (
              <div
                key={k}
                className="rounded border border-[#2d3140] bg-[#14161e] px-2.5 py-1 text-[11px] font-mono"
              >
                <span className="text-slate-400">{k}:</span>{' '}
                <span className="text-white font-semibold">{String(v)}</span>
              </div>
            ))}
          </div>
        )}

        {blueprint.output_notes && (
          <p className="text-xs text-slate-400 italic">💡 Pipeline note: {blueprint.output_notes}</p>
        )}

        {/* Footer actions */}
        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#262a36] flex-wrap">
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-md bg-[#c2f538] px-3 py-1.5 text-xs font-bold text-[#141518] hover:bg-[#d2ff57] cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied!' : `Copy Blueprint (${copies})`}
            </button>
            <button
              onClick={handleFork}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#353a4b] bg-[#1e212b] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:border-[#c2f538]/50 cursor-pointer"
            >
              <GitFork className="w-3.5 h-3.5 text-[#c2f538]" /> Remix ({forks})
            </button>
          </div>
          {showThreadLink && blueprint.thread_slug && (
            <Link
              to={`/t/${blueprint.thread_slug}`}
              className="text-xs font-semibold text-[#c2f538] hover:underline truncate max-w-xs"
            >
              Source Thread →
            </Link>
          )}
        </div>
      </div>
    </div>
  );
}
