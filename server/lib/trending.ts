import type { TrendWindow } from '../../shared/discussions.ts';

// Only threads with engagement inside the window qualify, regardless of when they
// started. Count each member once per signal, even across several posts.
export function trendingJoin(period: TrendWindow) {
  const interval = period === '30d' ? '-30 days' : period === '7d' ? '-7 days' : '-24 hours';
  const range = `BETWEEN datetime('now', '${interval}') AND datetime('now')`;
  return `JOIN (
    SELECT a.thread_id,
           COUNT(DISTINCT CASE WHEN a.is_reply = 1 THEN a.user_id END) AS repliers,
           COUNT(DISTINCT CASE WHEN a.is_reply = 0 THEN a.user_id END) AS reactors,
           MAX(a.created_at) AS last_activity
    FROM (
      SELECT thread_id, user_id, created_at, 1 AS is_reply
        FROM posts WHERE post_number > 1 AND created_at ${range}
      UNION ALL
      SELECT p.thread_id, r.user_id, r.created_at, 0
        FROM reactions r JOIN posts p ON p.id = r.post_id
       WHERE r.created_at ${range} AND r.user_id <> p.user_id
    ) a
    JOIN threads original ON original.id = a.thread_id
    WHERE a.user_id <> original.user_id
    GROUP BY a.thread_id
  ) trend ON trend.thread_id = t.id`;
}

export const engagementOrder = '(3 * trend.repliers + trend.reactors) DESC, trend.last_activity DESC';
export const trendingOrder = engagementOrder + ', t.id DESC';
