import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import { ArrowRight, ChevronDown, Clock3, TrendingUp, UsersRound, X } from 'lucide-react';
import { trendWindow, trendWindows, type Discussion } from '../../shared/discussions';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useTranslation, type ClientTranslationItem } from '../context/TranslationContext';
import { classify, platforms, type Entry } from '../lib/directory';
import { markSeen, readActivity } from '../lib/useDiscussions';
import { usePageMeta } from '../lib/usePageMeta';
import { ForumDirectory, NewThread } from './BoardsPage';
import { DiscussionRow, FollowingSignIn, ForumHomePage } from './ForumHomePage';

interface HomeResponse {
  threads: Discussion[];
  counts?: Record<string, number>;
  more: boolean;
  fallback?: boolean;
}
interface FeedState extends Omit<HomeResponse, 'threads'> {
  key: string;
  entries: Entry[];
  failed?: boolean;
}

const positions = new Map<string, { scroll: number; expanded: number[] }>();

export function HomePage() {
  const { search } = useLocation();
  const params = new URLSearchParams(search);
  const order = params.get('order');
  // Preserve detailed feed links and filters on a separate, uncapped view.
  if (params.get('view') === 'all' || order === 'newest' || order === 'latest' ||
      ['lane', 'kind', 'board', 'section', 'tag', 'tool', 'solved', 'engine', 'store'].some(k => params.has(k))) {
    return <ForumHomePage />;
  }
  return <CombinedHomePage />;
}

function CombinedHomePage() {
  const { user, loading: authLoading } = useAuth();
  const { lang, autoTranslate, t, requestTranslations } = useTranslation();
  const location = useLocation();
  const navigate = useNavigate();
  const navigation = useNavigationType();
  const params = new URLSearchParams(location.search);
  const period = trendWindow(params.get('window'));
  const following = params.get('order') === 'following';
  const platform = platforms.find(p => p === params.get('platform')) || '';
  const locked = following && !user;
  const query = new URLSearchParams({ home: '1', window: period });
  if (platform) query.set('platform', platform);
  if (locked) query.set('directory', '1');
  else query.set('order', following ? 'following' : 'trending');
  const url = '/api/discussions?' + query;
  const key = [user?.id, user?.role, url].join(':');
  const [data, setData] = useState<FeedState>();
  const [attempt, retry] = useState(0);
  const [expanded, expand] = useState<number[]>([]);
  const [read, setRead] = useState(() => readActivity(user?.id));
  const scroll = useRef(0);
  const lastPosition = useRef('');
  const directoryPosition = useRef<{ id: string; top: number } | null>(null);
  const feed = data?.key === key ? data : undefined;
  const entries = feed?.entries ?? [];
  const ready = !authLoading && !!feed;
  const postArgs = new URLSearchParams();
  if (platform) postArgs.set('platform', platform);
  usePageMeta({ title: following ? 'Following | Homebrewt.com' : undefined, canonicalPath: '/' });

  useEffect(() => {
    if (authLoading) return;
    const controller = new AbortController();
    apiFetch<HomeResponse>(url, { signal: controller.signal })
      .then(({ threads, ...info }) => {
        if (!controller.signal.aborted) setData({ ...info, key, entries: threads.map(classify) });
      })
      .catch(() => {
        if (!controller.signal.aborted) setData({ key, entries: [], more: false, failed: true });
      });
    return () => controller.abort();
  }, [key, url, authLoading, attempt]);

  useEffect(() => {
    if (lang === 'en' || !autoTranslate || !entries.length) return;
    const items: ClientTranslationItem[] = entries.map((e) => ({
      entity_type: 'thread_title',
      entity_id: String(e.id),
    }));
    void requestTranslations(items, lang);
  }, [lang, autoTranslate, entries, requestTranslations]);

  useEffect(() => setRead(readActivity(user?.id)), [user?.id]);
  useLayoutEffect(() => {
    const place = directoryPosition.current;
    if (place && location.hash === '#forums') {
      const anchor = document.getElementById(place.id);
      if (anchor) window.scrollBy(0, anchor.getBoundingClientRect().top - place.top);
      if (ready) {
        directoryPosition.current = null;
        lastPosition.current = location.key;
        expand([]);
      }
      return;
    }
    if (!ready || lastPosition.current === location.key) return;
    lastPosition.current = location.key;
    const previous = navigation === 'POP' ? positions.get(location.key) : undefined;
    expand(previous?.expanded || []);
    const frame = requestAnimationFrame(() => {
      if (previous) window.scrollTo(0, previous.scroll);
      else if (/^#(forums|group-[a-z-]+)$/.test(location.hash)) {
        document.getElementById(location.hash.slice(1))?.scrollIntoView();
      } else window.scrollTo(0, 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [ready, location.key, location.hash, navigation]);
  useLayoutEffect(() => {
    function track() { scroll.current = window.scrollY; }
    window.addEventListener('scroll', track, { passive: true });
    return () => {
      window.removeEventListener('scroll', track);
      if (!ready) return;
      if (positions.size > 35) positions.delete(positions.keys().next().value!);
      positions.set(location.key, { scroll: scroll.current, expanded });
    };
  }, [ready, location.key, expanded]);

  function destination(changes: Record<string, string>, hash = '') {
    const next = new URLSearchParams(location.search);
    for (const [name, value] of Object.entries(changes)) {
      if (value) next.set(name, value);
      else next.delete(name);
    }
    return { pathname: '/', search: next.toString(), hash };
  }
  function mark(entry: Entry) {
    markSeen(entry, user?.id);
    setRead(prev => ({ ...prev, [entry.id]: entry.last_post_at }));
  }
  function selectPlatform(p: string) {
    if (platform === p) return;
    const boundary = document.querySelector('#forums .platbar')?.getBoundingClientRect().bottom || 0;
    const anchor = Array.from(document.querySelectorAll<HTMLElement>('.forum-category'))
      .find(el => el.getBoundingClientRect().bottom > boundary);
    if (anchor) directoryPosition.current = { id: anchor.id, top: anchor.getBoundingClientRect().top };
    navigate(destination({ platform: p }, '#forums'), { replace: true });
  }
  function toggle(entry: Entry) {
    if (!expanded.includes(entry.id)) mark(entry);
    expand(prev => prev.includes(entry.id) ? prev.filter(id => id !== entry.id) : [...prev, entry.id]);
  }
  const refresh = () => retry(n => n + 1);
  const order = following ? 'following' : feed?.fallback ? '' : 'trending';
  return (
    <div className="brew combined-home">
      <div className="inset">
        <section aria-labelledby="latest-title">
          <div className="latest-head">
            <div className="latest-title">
              <h1 id="latest-title">{t('latest_heading')}<em>.</em></h1>
              {platform && (
                <button className="scope-tag" aria-label={'Clear ' + platform + ' filter'}
                  onClick={() => navigate(destination({ platform: '' }), { replace: true })}>
                  {platform} <X size={14} />
                </button>
              )}
            </div>
            <nav className="latest-tabs" aria-label="Latest feed">
              <Link to={destination({ order: '' })} aria-current={!following ? 'page' : undefined}>
                <TrendingUp size={18} /> {t('tab_for_you')}
              </Link>
              <Link to={destination({ order: 'following' })} aria-current={following ? 'page' : undefined}>
                <UsersRound size={18} /> {t('tab_following')}
              </Link>
            </nav>
            {!following && (
              <label className="trend-window">
                <Clock3 size={15} /><span>{period}</span><ChevronDown size={15} />
                <select aria-label="Trending time period" value={period} onChange={e =>
                  navigate(destination({ window: e.target.value }), { replace: true })}>
                  {Object.entries(trendWindows).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
                </select>
              </label>
            )}
            <NewThread params={postArgs} />
          </div>
          {!authLoading && locked ? (
            <FollowingSignIn />
          ) : !ready ? (
            <div className="home-notice" role="status">{t('loading_discussions')}</div>
          ) : feed.failed ? (
            <div className="home-notice" role="alert">
              Couldn’t load discussions. <button className="lime" onClick={refresh}>Try again</button>
            </div>
          ) : entries.length ? (
            <>
              {feed.fallback && <p className="quiet-period">{lang === 'en' ? `No trending threads in the ${trendWindows[period].toLowerCase()}. Showing recent posts.` : t('quiet_period_fallback')}</p>}
              <div className="entries home-entries">
                {entries.map(t => (
                  <DiscussionRow key={key + ':' + t.id} t={t} open={expanded.includes(t.id)}
                    seen={read[t.id] === t.last_post_at} onRead={() => mark(t)} onToggle={() => toggle(t)}
                    created={false} from={following ? 'Following' : 'For you'} summary={{ platform, refresh }} />
                ))}
              </div>
              {(feed.more || !following) && (
                <div className="home-more">
                  <Link to={destination({ view: 'all', order })}>
                    {following ? t('all_followed_threads') : t('view_all_threads')} <ArrowRight size={16} />
                  </Link>
                </div>
              )}
            </>
          ) : (
            <div className="home-notice">
              {following ? 'No threads here yet from developers you follow.' : platform ? 'No threads yet for this platform.' : 'No threads yet.'}
              {platform ? <Link to={destination({ platform: '' })}>See all platforms</Link>
                : following ? <Link to="/members">Find developers</Link> : <Link to="/new-thread">Start a thread</Link>}
            </div>
          )}
        </section>
        <ForumDirectory platform={platform} counts={feed?.counts} select={selectPlatform} />
      </div>
    </div>
  );
}
