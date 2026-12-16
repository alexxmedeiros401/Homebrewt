import type { MediaItem, ThreadType } from './types';

export const guideSlug = 'welcome-to-homebrewt-com-the-1-forum-for-ai-first-video-game-development-manifesto';
export const guideTitle = 'Start here · Make your first game with AI';

export const trendWindows = { '24h': 'Last 24 hours', '7d': 'Last 7 days', '30d': 'Last 30 days' } as const;
export type TrendWindow = keyof typeof trendWindows;

export function trendWindow(value: unknown): TrendWindow {
  return value === '7d' || value === '30d' ? value : '24h';
}

export interface Discussion {
  id: number;
  title: string;
  slug: string;
  forum_slug: string;
  forum_name: string;
  thread_type: ThreadType;
  engine: string | null;
  tags: string[];
  ai_stack: string[];
  is_pinned: boolean;
  is_solved: boolean;
  created_at: string;
  last_post_at: string;
  reply_count: number;
  reaction_count?: number;
  following_author?: boolean;
  recent_repliers?: number;
  recent_reactors?: number;
  view_count: number;
  author: string;
  avatar: string | null;
  latest_author: string;
  latest_avatar: string | null;
  first_id: number;
  last_number: number;
  first: string;
  latest: string;
  saved: boolean;
  media: MediaItem[];
}
