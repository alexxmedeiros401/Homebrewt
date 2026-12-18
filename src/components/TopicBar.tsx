import { useLayoutEffect, useRef, useState } from 'react';
import { Check, ChevronDown, LayoutGrid } from 'lucide-react';
import {
  siInstagram, siTiktok, siX, siFacebook, siYoutube, siRumble, siSnapchat,
  siReddit, siTwitch, siBluesky, siThreads, siLinkedin,
} from 'simple-icons';
import { useTranslation } from '../context/TranslationContext';
import { supportsPlatform, type BoardDefinition } from '../../shared/forum-map';
import { ForumDialog } from './ForumDialog';

const networks = new Map([
  siInstagram, siTiktok, siX, siFacebook, siYoutube, siRumble, siSnapchat,
  siReddit, siTwitch, siBluesky, siThreads, siLinkedin,
].map(icon => [icon.title, icon.path]));

export function TopicLabel({ topic, label }: { topic: string; label: string }) {
  const path = networks.get(topic);
  return (
    <>
      {!topic && <LayoutGrid size={16} aria-hidden="true" />}
      {path && <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d={path} /></svg>}
      <span className={topic === 'X' ? 'sr-only' : undefined}>{label}</span>
    </>
  );
}

export function TopicBar({ board, platform, selected = '', select }: {
  board: BoardDefinition;
  platform: string;
  selected?: string;
  select: (value: string) => void;
}) {
  const { t, lang, getTranslation } = useTranslation();
  const all = t('all_topics');
  const options = [{ topic: '', label: all }, ...board.topics
    .map((topic, i) => ({
      topic,
      label: lang === 'en' ? topic : getTranslation('catalog', `topic:${board.id}:${i}`)?.text || topic,
    }))
    .filter(({ topic }) => supportsPlatform(board, platform, topic))];
  // Keep the current filter beside the reset control, including on deep links.
  const tabs = [...options];
  const active = tabs.findIndex(item => item.topic === selected);
  if (active > 1) tabs.splice(1, 0, ...tabs.splice(active, 1));

  const bar = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(selected ? 2 : 1);

  // Measure the translated labels after font loading and resizing. Leave space for
  // the full picker only if the complete row would overflow.
  useLayoutEffect(() => {
    const row = bar.current!;
    const items = Array.from(row.querySelectorAll<HTMLElement>('.topic-tab'));
    const measure = () => {
      const gap = parseFloat(getComputedStyle(row).columnGap);
      const widths = items.map(item => {
        const text = item.querySelector('span')!;
        const clipped = text.classList.contains('sr-only') ? 0 : text.scrollWidth - text.clientWidth;
        // A wrapped selection already needs the whole available space.
        if (text.offsetHeight > 2 * parseFloat(getComputedStyle(text).lineHeight)) return row.clientWidth;
        return item.getBoundingClientRect().width + clipped;
      });
      const total = widths.reduce((sum, w) => sum + w + gap, -gap);
      let remaining = row.clientWidth - 64; // picker and its divider
      const count = widths.findIndex(w => {
        remaining -= w + gap;
        return remaining < 0;
      });
      setLimit(total <= row.clientWidth || count < 0 ? items.length : Math.max(selected ? 2 : 1, count));
    };
    const observer = new ResizeObserver(measure);
    observer.observe(row);
    items.forEach(item => observer.observe(item));
    measure();
    return () => observer.disconnect();
  }, [board, platform, selected]);

  function choose(topic: string) {
    setOpen(false);
    if (topic !== selected) select(topic);
  }

  return (
    <>
      <div className="topic-bar" role="group" aria-label={all} ref={bar}>
        {tabs.map((item, i) => (
          <button className="topic-tab" key={item.topic} title={item.label} aria-pressed={selected === item.topic}
            data-hidden={i >= limit || undefined} onClick={() => choose(item.topic)}>
            <TopicLabel {...item} />
          </button>
        ))}
        {limit < options.length && (
          <button className="topic-more" aria-label={`${all} (+${options.length - limit})`} aria-haspopup="dialog" aria-expanded={open}
            onClick={() => setOpen(true)}>
            +{options.length - limit} <ChevronDown size={16} />
          </button>
        )}
      </div>
      {open && (
        <ForumDialog title={all} close={() => setOpen(false)}>
          <div className="topic-grid">
            {options.map(item => (
              <button key={item.topic} aria-pressed={selected === item.topic}
                data-focus={selected === item.topic || undefined} onClick={() => choose(item.topic)}>
                <TopicLabel {...item} />
                {selected === item.topic && <Check size={16} aria-hidden="true" />}
              </button>
            ))}
          </div>
        </ForumDialog>
      )}
    </>
  );
}
