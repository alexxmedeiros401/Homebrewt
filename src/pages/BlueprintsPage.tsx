import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Cpu, Plus, Search } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { usePageMeta } from '../lib/usePageMeta';
import { BlueprintCard } from '../components/BlueprintCard';
import { SITE_NAME } from '../../shared/seo-content';
import type { PromptBlueprint } from '../../shared/types';

export function BlueprintsPage() {
  const [items, setItems] = useState<PromptBlueprint[]>([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('');
  const [q, setQ] = useState('');

  usePageMeta({
    title: `AI Game Dev Prompt & Workflow Blueprints — ${SITE_NAME}`,
    description:
      'Copyable ComfyUI PBR workflows, zero-mixel pixel sprite prompts, GBNF local-LLM NPC grammars, and adaptive Suno combat stem recipes tested by shipping indie devs.',
    canonicalPath: '/blueprints',
  });

  const load = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (category) params.set('category', category);
    if (q.trim()) params.set('q', q.trim());
    apiFetch(`/api/blueprints?${params.toString()}`)
      .then((res) => setItems(res.items || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [category]);

  return (
    <div className="space-y-5">
      <div className="hb-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2">
            <Cpu className="w-5 h-5 text-[#c2f538]" /> AI Prompt & Workflow Blueprint Library
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Battle-tested ComfyUI node prompts, PBR texturing passes, local-LLM NPC grammar prompts, and adaptive Suno stem recipes shared inside Homebrewt threads.
          </p>
        </div>
        <div className="flex items-center gap-2">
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
              placeholder="Search Flux, PBR, NPC, Suno..."
              className="rounded-lg border border-[#323646] bg-[#111218] pl-8 pr-3 py-2 text-xs text-white w-56"
            />
          </form>
          <Link
            to="/new-thread"
            className="inline-flex items-center gap-1 rounded-lg bg-[#c2f538] px-3.5 py-2 text-xs font-black text-[#141518] shrink-0"
          >
            <Plus className="w-3.5 h-3.5" /> Share Blueprint
          </Link>
        </div>
      </div>

      <div className="flex flex-wrap gap-1.5">
        {[
          ['', 'All Blueprints'],
          ['3d-texturing', '3D & PBR Texturing'],
          ['2d-sprites', '2D & Pixel Sprites'],
          ['2d-concept', 'Concept Art'],
          ['ingame-npc', 'In-Game NPC Prompts'],
          ['audio', 'Audio & Music'],
        ].map(([val, lbl]) => (
          <button
            key={val || 'all'}
            onClick={() => setCategory(val)}
            className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
              category === val
                ? 'bg-[#c2f538] text-[#141518]'
                : 'border border-[#2f3342] bg-[#17171a] text-slate-300'
            }`}
          >
            {lbl}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="h-64 rounded-xl bg-[#17171a] animate-pulse" />
      ) : items.length === 0 ? (
        <div className="hb-card p-10 text-center text-sm text-slate-400">No blueprints match your filter yet.</div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {items.map((bp) => (
            <BlueprintCard key={bp.id} blueprint={bp} showThreadLink />
          ))}
        </div>
      )}
    </div>
  );
}
