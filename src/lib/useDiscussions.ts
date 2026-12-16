import { useEffect, useState } from 'react';
import { apiFetch } from './api';
import { classify, type Entry } from './directory';
import type { Discussion, TrendWindow } from '../../shared/discussions';
import { useAuth } from '../context/AuthContext';

export function useDiscussions(period?: TrendWindow, following = false) {
  const { user, loading } = useAuth();
  const blocked = following && !user;
  const key = (user ? user.id + '-' + user.role : 'guest') + ':' + (following ? 'following' : period ?? 'latest');
  const [data, setData] = useState<{ key: string; entries: Entry[]; error?: string }>();
  const [retry, refresh] = useState(0);
  useEffect(() => {
    if (loading || blocked) return;
    const controller = new AbortController();
    const load = async () => {
      const map = new Map<number, Entry>();
      const query = new URLSearchParams();
      if (following) {
        query.set('order', 'following');
      } else if (period) {
        query.set('order', 'trending');
        query.set('window', period);
      }
      let offset = 0;
      while (!controller.signal.aborted) {
        query.set('offset', String(offset));
        const res = await apiFetch<{ threads: Discussion[]; more: boolean }>('/api/discussions?' + query, {
          signal: controller.signal,
        });
        for (const row of res.threads) map.set(row.id, classify(row));
        if (!res.more || !res.threads.length) break;
        offset += res.threads.length;
      }
      if (!controller.signal.aborted) setData({ key, entries: [...map.values()] });
    };
    load().catch(() => {
      if (!controller.signal.aborted) setData({ key, entries: [], error: 'Could not load discussions.' });
    });
    return () => controller.abort();
  }, [key, period, following, blocked, loading, retry]);
  const result = data?.key === key ? data : undefined;
  return {
    entries: result?.entries ?? [],
    loading: loading || (!blocked && !result),
    error: result?.error,
    reload: () => {
      setData(undefined);
      refresh((x) => x + 1);
    },
  };
}

function readKey(userId?: number) {
  return 'homebrewt:read:' + (userId ?? 'guest');
}
export function readActivity(userId?: number): Record<string, string> {
  try {
    return JSON.parse(localStorage.getItem(readKey(userId)) || '{}') || {};
  } catch {
    return {};
  }
}
export function markSeen(t: { id: number; last_post_at: string }, userId?: number) {
  try {
    const recent = Object.entries(readActivity(userId))
      .sort((a, b) => b[1].localeCompare(a[1]))
      .slice(0, 1000);
    localStorage.setItem(
      readKey(userId),
      JSON.stringify({ ...Object.fromEntries(recent), [t.id]: t.last_post_at }),
    );
  } catch {
    /* Private browsing may disable storage. */
  }
}
