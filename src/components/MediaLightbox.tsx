import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  ExternalLink,
  Film,
  Image as ImageIcon,
  Layers,
  MessageSquare,
  Repeat,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type { MediaItem } from '../../shared/types';
import { getEmbedUrl } from '../lib/api';
import { BeforeAfterSlider } from './BeforeAfterSlider';

export function MediaLightbox({
  items,
  index,
  onClose,
  onChangeIndex,
  onJumpToPost,
}: {
  items: MediaItem[];
  index: number;
  onClose: () => void;
  onChangeIndex: (newIndex: number) => void;
  onJumpToPost?: (postNumber: number) => void;
}) {
  const [zoomed, setZoomed] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [loopVideo, setLoopVideo] = useState(true);
  const videoRef = useRef<HTMLVideoElement>(null);

  const current = items[index];

  useEffect(() => {
    setZoomed(false);
  }, [index]);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.playbackRate = speed;
    }
  }, [speed, index]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') onChangeIndex((index + 1) % items.length);
      else if (e.key === 'ArrowLeft') onChangeIndex((index - 1 + items.length) % items.length);
      else if (e.key.toLowerCase() === 'z' && current?.media_type === 'image') setZoomed((z) => !z);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [index, items.length, onClose, onChangeIndex, current?.media_type]);

  if (!current) return null;

  const embedSrc = current.media_type === 'embed' ? getEmbedUrl(current.url) || current.url : null;

  return (
    <div className="fixed inset-0 z-[100] bg-black/95 backdrop-blur-md flex flex-col">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-white/10 bg-[#14151a]/90">
        <div className="flex items-center gap-3 min-w-0">
          <span className="rounded bg-[#c2f538]/15 border border-[#c2f538]/40 px-2 py-0.5 text-xs font-bold text-[#c2f538] shrink-0">
            {index + 1} / {items.length}
          </span>
          <div className="min-w-0">
            <div className="text-sm font-bold text-white truncate">
              {current.title || current.caption || 'Thread Media'}
            </div>
            <div className="text-xs text-slate-400 flex items-center gap-2 flex-wrap">
              {current.author_username && <span>by {current.author_username}</span>}
              {current.post_number && <span>• Post #{current.post_number}</span>}
              <span className="uppercase text-[10px] px-1.5 py-0.5 rounded bg-white/10 text-slate-300">
                {current.media_type.replace('_', ' / ')}
              </span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {current.media_type === 'image' && (
            <button
              onClick={() => setZoomed((z) => !z)}
              className="inline-flex items-center gap-1.5 rounded-md border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/10 cursor-pointer"
              title="Toggle Zoom (Z)"
            >
              {zoomed ? <ZoomOut className="w-3.5 h-3.5" /> : <ZoomIn className="w-3.5 h-3.5" />}
              {zoomed ? 'Fit' : 'Zoom'}
            </button>
          )}

          {current.media_type === 'video' && (
            <>
              <div className="hidden sm:flex items-center rounded-md border border-white/15 bg-white/5 p-0.5">
                {[0.5, 1, 1.5, 2].map((s) => (
                  <button
                    key={s}
                    onClick={() => setSpeed(s)}
                    className={`px-2 py-1 text-[11px] font-bold rounded cursor-pointer ${
                      speed === s ? 'bg-[#c2f538] text-[#141519]' : 'text-slate-300 hover:text-white'
                    }`}
                  >
                    {s}x
                  </button>
                ))}
              </div>
              <button
                onClick={() => setLoopVideo((l) => !l)}
                className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1.5 text-xs font-semibold cursor-pointer ${
                  loopVideo
                    ? 'border-[#c2f538]/50 bg-[#c2f538]/15 text-[#c2f538]'
                    : 'border-white/15 bg-white/5 text-slate-300'
                }`}
                title="Toggle Video Loop"
              >
                <Repeat className="w-3.5 h-3.5" /> Loop
              </button>
            </>
          )}

          {current.post_number && onJumpToPost && (
            <button
              onClick={() => {
                onClose();
                onJumpToPost(current.post_number!);
              }}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#c2f538]/40 bg-[#c2f538]/10 px-2.5 py-1.5 text-xs font-semibold text-[#c2f538] hover:bg-[#c2f538]/20 cursor-pointer"
            >
              <MessageSquare className="w-3.5 h-3.5" /> Jump to Post #{current.post_number}
            </button>
          )}

          {current.thread_slug && !onJumpToPost && (
            <Link
              to={`/t/${current.thread_slug}${current.post_number ? `#post-${current.post_number}` : ''}`}
              onClick={onClose}
              className="inline-flex items-center gap-1.5 rounded-md border border-[#c2f538]/40 bg-[#c2f538]/10 px-2.5 py-1.5 text-xs font-semibold text-[#c2f538] hover:bg-[#c2f538]/20"
            >
              <MessageSquare className="w-3.5 h-3.5" /> Open Thread
            </Link>
          )}

          <a
            href={current.url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 rounded-md border border-white/15 bg-white/5 px-2.5 py-1.5 text-xs text-slate-300 hover:bg-white/10"
            title="Open original file"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>

          <button
            onClick={onClose}
            className="rounded-md bg-white/10 p-1.5 text-slate-200 hover:bg-rose-500/80 hover:text-white cursor-pointer"
            title="Close (Esc)"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Main Stage */}
      <div className="relative flex-1 flex items-center justify-center overflow-auto p-4 sm:p-8">
        {items.length > 1 && (
          <button
            onClick={() => onChangeIndex((index - 1 + items.length) % items.length)}
            className="fixed left-3 sm:left-6 top-1/2 -translate-y-1/2 z-20 rounded-full bg-[#17171a]/85 border border-white/15 p-3 text-white hover:border-[#c2f538] hover:text-[#c2f538] shadow-2xl cursor-pointer"
            title="Previous (←)"
          >
            <ChevronLeft className="w-6 h-6" />
          </button>
        )}

        <div className="max-w-6xl w-full flex flex-col items-center justify-center">
          {current.media_type === 'image' && (
            <img
              src={current.url}
              alt={current.caption || current.title || 'Showcase image'}
              onClick={() => setZoomed((z) => !z)}
              className={`rounded-lg border border-white/10 shadow-2xl transition-transform duration-200 ${
                zoomed ? 'max-w-none scale-150 cursor-zoom-out' : 'max-h-[70vh] max-w-full object-contain cursor-zoom-in'
              }`}
            />
          )}

          {current.media_type === 'video' && (
            <video
              ref={videoRef}
              key={current.url}
              src={current.url}
              poster={current.thumbnail_url || undefined}
              controls
              autoPlay
              loop={loopVideo}
              playsInline
              className="max-h-[70vh] max-w-full rounded-lg border border-white/15 bg-black shadow-2xl"
            />
          )}

          {current.media_type === 'before_after' && current.secondary_url && (
            <div className="w-full max-w-4xl">
              <BeforeAfterSlider
                beforeUrl={current.url}
                afterUrl={current.secondary_url}
                className="w-full aspect-video"
              />
            </div>
          )}

          {current.media_type === 'embed' && embedSrc && (
            <div className="w-full max-w-4xl aspect-video rounded-lg overflow-hidden border border-white/15 bg-black">
              <iframe
                src={embedSrc}
                title={current.title || 'Embedded Video'}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                className="w-full h-full"
              />
            </div>
          )}

          {current.caption && (
            <p className="mt-3 text-sm text-slate-300 text-center max-w-3xl">{current.caption}</p>
          )}
        </div>

        {items.length > 1 && (
          <button
            onClick={() => onChangeIndex((index + 1) % items.length)}
            className="fixed right-3 sm:right-6 top-1/2 -translate-y-1/2 z-20 rounded-full bg-[#17171a]/85 border border-white/15 p-3 text-white hover:border-[#c2f538] hover:text-[#c2f538] shadow-2xl cursor-pointer"
            title="Next (→)"
          >
            <ChevronRight className="w-6 h-6" />
          </button>
        )}
      </div>

      {/* Filmstrip Rail for Effortless Maneuvering */}
      {items.length > 1 && (
        <div className="border-t border-white/10 bg-[#121318]/95 px-4 py-2.5 overflow-x-auto">
          <div className="flex items-center justify-center gap-2 min-w-max mx-auto">
            {items.map((item, i) => {
              const active = i === index;
              const thumb = item.thumbnail_url || (item.media_type === 'before_after' ? item.secondary_url || item.url : item.url);
              return (
                <button
                  key={item.id}
                  onClick={() => onChangeIndex(i)}
                  className={`relative w-24 h-14 rounded-md overflow-hidden border-2 transition-all cursor-pointer shrink-0 ${
                    active ? 'border-[#c2f538] scale-105 shadow-[0_0_12px_rgba(194,245,56,0.45)]' : 'border-white/10 opacity-60 hover:opacity-100'
                  }`}
                >
                  {item.media_type === 'video' && !item.thumbnail_url ? (
                    <div className="w-full h-full bg-[#1d1f29] flex items-center justify-center">
                      <Film className="w-5 h-5 text-[#c2f538]" />
                    </div>
                  ) : (
                    <img src={thumb} alt="" className="w-full h-full object-cover" />
                  )}
                  <span className="absolute bottom-0.5 right-0.5 rounded bg-black/80 px-1 py-0.5 text-[9px] font-bold text-white flex items-center gap-0.5">
                    {item.media_type === 'video' || item.media_type === 'embed' ? (
                      <Film className="w-2.5 h-2.5 text-[#c2f538]" />
                    ) : item.media_type === 'before_after' ? (
                      <Layers className="w-2.5 h-2.5 text-[#c2f538]" />
                    ) : (
                      <ImageIcon className="w-2.5 h-2.5 text-slate-300" />
                    )}
                    {item.post_number ? `#${item.post_number}` : i + 1}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
