import { boardById, classify } from '../../shared/board-routing.ts';
import { platforms, supportsPlatform } from '../../shared/forum-map.ts';
import { trendWindow } from '../../shared/discussions.ts';
import { queryAll, safeJsonParse } from './db.ts';
import { trendingJoin, engagementOrder } from './trending.ts';

interface IndexRow {
  id: number;
  title: string;
  forum_slug: string;
  tags: string;
  ai_stack: string;
  engine: string | null;
  followed?: number;
  repliers?: number | null;
  reactors?: number | null;
}

// Filter lightweight metadata before taking ten. Counts describe all readable
// threads on this platform, even when Following is empty or the period is quiet.
export function homeIndex(forums: number[], platform: unknown, period: unknown, follower?: number) {
  const counts: Record<string, number> = {};
  const rows = forums.length ? queryAll<IndexRow>(
    `SELECT t.id, t.title, f.slug AS forum_slug, t.engine, t.tags, t.ai_stack,
            ${follower ? 'EXISTS (SELECT 1 FROM follows WHERE follower_id=? AND following_id=t.user_id) AS followed'
                       : 'trend.repliers, trend.reactors'}
       FROM threads t JOIN forums f ON f.id=t.forum_id
       ${follower ? '' : 'LEFT ' + trendingJoin(trendWindow(period))}
      WHERE t.forum_id IN (${forums.map(() => '?').join(',')})
        AND EXISTS (SELECT 1 FROM posts p WHERE p.thread_id=t.id AND p.post_number=1)
      ORDER BY ${follower ? 't.last_post_at DESC, t.id DESC' :
        engagementOrder + ', CASE WHEN trend.thread_id IS NULL THEN t.last_post_at END DESC, t.id DESC'}`,
    ...(follower ? [follower] : []), ...forums,
  ) : [];
  const selected = platforms.find(p => p === platform);
  const visible = rows.filter(row => {
    const thread = classify({ ...row, tags: safeJsonParse<string[]>(row.tags, []), ai_stack: safeJsonParse<string[]>(row.ai_stack, []) });
    if (selected && !thread.platforms.includes(selected)) return false;
    const boards = new Set(thread.channels.map(id => id === 'price' ? 'money' : id));
    if (thread.topic) boards.add(thread.topic.id);
    for (const id of boards) {
      const board = boardById(id);
      if (board && (!selected || supportsPlatform(board, selected))) counts[id] = (counts[id] ?? 0) + 1;
    }
    return !follower || Boolean(row.followed);
  });
  const ranked = follower ? visible : visible.filter(row => row.repliers != null);
  const fallback = !follower && !ranked.length && visible.length > 0;
  const feed = fallback ? visible : ranked;
  return { page: feed.slice(0, 10), more: feed.length > 10, counts, fallback };
}
