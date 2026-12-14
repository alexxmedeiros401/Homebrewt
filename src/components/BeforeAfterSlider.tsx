import React, { useRef, useState } from 'react';
import { MoveHorizontal } from 'lucide-react';

export function BeforeAfterSlider({
  beforeUrl,
  afterUrl,
  beforeLabel = 'BEFORE (Clay / Raw)',
  afterLabel = 'AFTER (AI PBR Final)',
  className = '',
}: {
  beforeUrl: string;
  afterUrl: string;
  beforeLabel?: string;
  afterLabel?: string;
  className?: string;
}) {
  const [pos, setPos] = useState(52);
  const containerRef = useRef<HTMLDivElement>(null);

  const updatePos = (clientX: number) => {
    const rect = containerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setPos(Math.min(98, Math.max(2, pct)));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.buttons !== 1) return;
    updatePos(e.clientX);
  };

  return (
    <div
      ref={containerRef}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        updatePos(e.clientX);
      }}
      onPointerMove={handlePointerMove}
      className={`relative select-none overflow-hidden rounded-lg border border-[#343846] bg-[#101116] cursor-ew-resize touch-none ${className}`}
    >
      {/* After image (full base layer) */}
      <img
        src={afterUrl}
        alt={afterLabel}
        draggable={false}
        className="w-full h-full object-cover block max-h-[540px]"
      />
      {/* Before image clipped to slider position */}
      <div
        className="absolute inset-0 overflow-hidden"
        style={{ clipPath: `inset(0 ${100 - pos}% 0 0)` }}
      >
        <img
          src={beforeUrl}
          alt={beforeLabel}
          draggable={false}
          className="w-full h-full object-cover block max-h-[540px]"
        />
      </div>

      {/* Labels */}
      <span className="absolute top-3 left-3 rounded bg-black/75 border border-white/15 px-2.5 py-1 text-[11px] font-bold tracking-wide text-slate-200 pointer-events-none">
        {beforeLabel}
      </span>
      <span className="absolute top-3 right-3 rounded bg-[#17171a]/85 border border-[#c2f538]/50 px-2.5 py-1 text-[11px] font-bold tracking-wide text-[#c2f538] pointer-events-none">
        {afterLabel}
      </span>

      {/* Divider Line + Handle */}
      <div
        className="absolute top-0 bottom-0 w-0.5 bg-[#c2f538] shadow-[0_0_12px_rgba(194,245,56,0.9)] pointer-events-none"
        style={{ left: `${pos}%` }}
      >
        <div className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-9 h-9 rounded-full bg-[#17171a] border-2 border-[#c2f538] flex items-center justify-center text-[#c2f538] shadow-xl">
          <MoveHorizontal className="w-4 h-4" />
        </div>
      </div>

      <div className="absolute bottom-2.5 left-1/2 -translate-x-1/2 rounded-full bg-black/70 px-3 py-0.5 text-[11px] text-slate-300 pointer-events-none">
        Drag to compare ({Math.round(pos)}%)
      </div>
    </div>
  );
}
