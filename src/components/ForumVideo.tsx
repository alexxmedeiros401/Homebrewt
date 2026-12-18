import { useEffect, useRef, useState } from 'react';
import { Play, RotateCcw } from 'lucide-react';
import type { MediaItem } from '../../shared/types';
import './forum-video.css';

export function mediaThumbnail(m: MediaItem) {
  if (m.thumbnail_url) return m.thumbnail_url;
  if (m.media_type === 'before_after') return m.secondary_url || m.url;
  return m.media_type === 'image' ? m.url : undefined;
}

export function ForumVideo({ item, expanded = false, speed = 1, loop = false }: {
  item: MediaItem; expanded?: boolean; speed?: number; loop?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const [started, setStarted] = useState(expanded);
  const [failed, setFailed] = useState(false);
  const [ratio, setRatio] = useState(item.width && item.height ? item.width / item.height : 16 / 9);

  useEffect(() => {
    const video = ref.current!;
    video.playbackRate = speed;
  }, [speed]);

  useEffect(() => {
    const video = ref.current!;
    const inline = expanded ? document.querySelector<HTMLVideoElement>(`video[data-inline-clip="${item.id}"]`) : null;
    if (expanded) {
      if (inline?.currentTime && !inline.ended) video.currentTime = inline.currentTime;
      video.play().catch(() => { /* Native controls remain available if autoplay is blocked. */ });
    }
    const pause = () => { if (document.hidden && !document.pictureInPictureElement) video.pause(); };
    document.addEventListener('visibilitychange', pause);
    return () => {
      document.removeEventListener('visibilitychange', pause);
      video.pause();
      if (inline?.isConnected && video.currentTime > 0) inline.currentTime = video.ended ? 0 : video.currentTime;
    };
  }, [expanded, item.id]);

  function play() {
    const video = ref.current!;
    if (failed) video.load();
    setFailed(false);
    setStarted(true);
    video.play().catch(() => { /* onError handles bad sources. */ });
  }

  return (
    <div className={expanded ? 'forum-clip expanded' : 'forum-clip'} style={{ aspectRatio: ratio }}>
      <video
        ref={ref}
        aria-label={item.title || 'Attached video'}
        data-inline-clip={expanded ? undefined : item.id}
        src={item.url}
        poster={item.thumbnail_url || undefined}
        controls={started && !failed}
        playsInline
        preload="none"
        loop={loop}
        onLoadedMetadata={({ currentTarget: video }) => {
          if (video.videoHeight) setRatio(video.videoWidth / video.videoHeight);
          video.playbackRate = speed;
        }}
        onPlay={({ currentTarget }) => {
          setStarted(true);
          for (const other of document.querySelectorAll<HTMLVideoElement>('.forum-clip video')) {
            if (other !== currentTarget) other.pause();
          }
        }}
        onError={() => setFailed(true)}
      />
      {(!started || failed) && (
        <button type="button" className="clip-start" aria-label={failed ? 'Retry video' : 'Play video'} onClick={play}>
          {failed && <span role="alert">Video unavailable. Tap to retry.</span>}
          {failed ? <RotateCcw size={24} /> : <Play fill="currentColor" size={24} />}
        </button>
      )}
    </div>
  );
}
