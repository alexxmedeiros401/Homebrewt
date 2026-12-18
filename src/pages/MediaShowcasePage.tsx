import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Film, Image as ImageIcon, Layers, Play, Search } from 'lucide-react';
import { apiFetch, timeAgo } from '../lib/api';
import { MediaLightbox } from '../components/MediaLightbox';
import { mediaThumbnail } from '../components/ForumVideo';
import { UsernameLink } from '../components/UserBadge';
import type { MediaItem } from '../../shared/types';

export function MediaShowcasePage() {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [typeFilter, setTypeFilter] = useState('');
  const [engine, setEngine] = useState('');
  const [q, setQ] = useState('');
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);

  const load = () => {
    setLoading(true);
    const params = new URLSearchParams();
    if (typeFilter) params.set('type', typeFilter);
    if (engine) params.set('engine', engine);
    if (q.trim()) params.set('q', q.trim());
    apiFetch(`/api/media?${params.toString()}`)
      .then((res) => setItems(res.items || []))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [typeFilter, engine]);

  return (
    <div className="space-y-5">
      <div className="hb-card p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-black text-white flex items-center gap-2">
            <Film className="w-5 h-5 text-[#c2f538]" /> Global Media Showcase Hub
          </h1>
          <p className="text-xs text-slate-400 mt-1">
            Browse every screenshot, 60fps gameplay video, shader wipe, and Before/After slider posted across Homebrewt.com — click any item for keyboard Lightbox navigation.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            load();
          }}
          className="relative"
        >
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search renders, videos, authors..."
            className="rounded-lg border border-[#323646] bg-[#111218] pl-9 pr-3 py-2 text-xs text-white w-full md:w-64 focus:border-[#c2f538] focus:outline-none"
          />
        </form>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-1.5">
          {[
            ['', 'All Media'],
            ['video', 'Playable Videos'],
            ['image', 'Screenshots & Art'],
            ['before_after', 'Before / After Sliders'],
          ].map(([val, lbl]) => (
            <button
              key={val || 'all'}
              onClick={() => setTypeFilter(val)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer ${
                typeFilter === val
                  ? 'bg-[#c2f538] text-[#141518]'
                  : 'border border-[#2f3342] bg-[#17171a] text-slate-300 hover:text-white'
              }`}
            >
              {lbl}
            </button>
          ))}
        </div>

        <select
          value={engine}
          onChange={(e) => setEngine(e.target.value)}
          className="rounded-lg border border-[#323646] bg-[#17171a] px-3 py-1.5 text-xs text-white"
        >
          <option value="">All Game Engines</option>
          <option value="Godot">Godot 4</option>
          <option value="Unreal">Unreal Engine 5</option>
          <option value="Unity">Unity 6</option>
          <option value="WebGPU">WebGPU / Three.js</option>
        </select>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="h-60 rounded-xl bg-[#17171a] border border-[#2a2d38] animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="hb-card p-12 text-center text-sm text-slate-400">No media items match this filter.</div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {items.map((m, idx) => {
            const thumb = mediaThumbnail(m);
            return (
              <div
                key={m.id}
                className="hb-card overflow-hidden group hover:border-[#c2f538]/60 transition-all flex flex-col"
              >
                <button
                  onClick={() => setLightboxIdx(idx)}
                  className="relative aspect-video w-full bg-black overflow-hidden cursor-pointer text-left"
                >
                  {thumb ? (
                    <img
                      src={thumb}
                      alt={m.title || ''}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                    />
                  ) : (
                    <div className="grid place-items-center w-full h-full bg-[#191e24]"><Film size={28} className="text-[#c2f538]" /></div>
                  )}
                  <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                  <span className="absolute top-2.5 left-2.5 rounded bg-black/80 border border-[#c2f538]/40 px-2 py-0.5 text-[10px] font-black uppercase text-[#c2f538] inline-flex items-center gap-1">
                    {m.media_type === 'video' || m.media_type === 'embed' ? (
                      <>
                        <Play className="w-3 h-3 fill-current" /> Video {m.duration_sec ? `(${m.duration_sec}s)` : ''}
                      </>
                    ) : m.media_type === 'before_after' ? (
                      <>
                        <Layers className="w-3 h-3" /> Interactive Slider
                      </>
                    ) : (
                      <>
                        <ImageIcon className="w-3 h-3" /> Screenshot
                      </>
                    )}
                  </span>
                  {m.media_type === 'video' && (
                    <div className="absolute inset-0 flex items-center justify-center">
                      <div className="w-12 h-12 rounded-full bg-[#c2f538]/90 text-[#141518] flex items-center justify-center shadow-2xl group-hover:scale-110 transition-transform">
                        <Play className="w-5 h-5 fill-current ml-0.5" />
                      </div>
                    </div>
                  )}
                </button>

                <div className="p-3.5 flex-1 flex flex-col justify-between gap-2">
                  <div>
                    <h3 className="text-xs font-bold text-white line-clamp-1">{m.title || m.thread_title}</h3>
                    {m.caption && <p className="text-[11px] text-slate-400 line-clamp-2 mt-0.5">{m.caption}</p>}
                  </div>
                  <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#252834] text-[11px]">
                    <div className="flex items-center gap-1.5 truncate">
                      {m.author_username && m.author_role && (
                        <UsernameLink username={m.author_username} role={m.author_role} />
                      )}
                      <span className="text-slate-500">• {timeAgo(m.created_at)}</span>
                    </div>
                    {m.thread_slug && (
                      <Link
                        to={`/t/${m.thread_slug}#post-${m.post_number || 1}`}
                        className="font-bold text-[#c2f538] hover:underline shrink-0"
                      >
                        Thread →
                      </Link>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {lightboxIdx !== null && (
        <MediaLightbox
          items={items}
          index={lightboxIdx}
          onClose={() => setLightboxIdx(null)}
          onChangeIndex={(i) => setLightboxIdx(i)}
        />
      )}
    </div>
  );
}
