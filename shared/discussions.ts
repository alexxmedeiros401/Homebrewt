import type { MediaItem, ThreadType } from './types';

export const guideSlug = 'welcome-to-homebrewt-com-the-1-forum-for-ai-first-video-game-development-manifesto';
export const guideTitle = 'Start here · Make your first game with AI';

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
