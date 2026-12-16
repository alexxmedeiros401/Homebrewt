import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  Link,
  useLocation,
  useNavigate,
  useNavigationType,
  useParams,
  useSearchParams,
} from 'react-router-dom';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  ArrowDown,
  Bookmark,
  ChevronDown,
  ChevronUp,
  CircleCheck,
  Film,
  Images,
  Heart,
  Languages,
  LayoutGrid,
  Loader2,
  Mail,
  MessageSquare,
  Pin,
  Play,
  Reply,
  Rows2,
  Rows3,
  SearchX,
  SlidersHorizontal,
  TrendingUp,
  UsersRound,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTranslation, type ClientTranslationItem } from '../context/TranslationContext';
import { isLikelyDifferentLanguage } from '../../shared/languages';
import {
  boardById, bySection, byTopic, channels, forumsPath, inBoard, platforms, sections, supportsPlatform, topics, type Entry,
} from '../lib/directory';
import { markSeen, readActivity, useDiscussions } from '../lib/useDiscussions';
import { apiFetch, timeAgo } from '../lib/api';
import { usePageMeta } from '../lib/usePageMeta';
import { BRAND_DESCRIPTION, BRAND_TITLE, SITE_NAME } from '../../shared/seo-content';
import { trendWindow, trendWindows } from '../../shared/discussions';
import { MediaLightbox } from '../components/MediaLightbox';
import { ForumDialog } from '../components/ForumDialog';
import { Portrait } from '../components/PixelArt';
import { SocialButtons } from '../components/SocialAuth';
import { PlatformBar, NewThread } from './BoardsPage';

const filters = ['section', 'board', 'engine', 'store', 'platform', 'kind', 'tool', 'tag', 'solved', 'lane'];
const options = (values: string[]) =>
  [...new Set(values.filter(Boolean))].sort().map((v) => <option key={v}>{v}</option>);
const day = (date: string) => {
  const age = (Date.now() - Date.parse(date.includes('T') ? date : date.replace(' ', 'T') + 'Z')) / 3600000;
  return age < 1
    ? ''
    : age < 24
      ? 'Past 24 hours'
      : age < 48
        ? 'Yesterday'
        : age < 168
          ? '2–6 days ago'
          : 'A week ago and earlier';
};
function plain(value: string) {
  return value
    .replace(/\[QUOTE[^\]]*\][\s\S]*?\[\/QUOTE\]/gi, '')
    .replace(/\[SPOILER[^\]]*\][\s\S]*?(\[\/SPOILER\]|$)/gi, '[Spoiler]')
    .replace(/\[\/?CALLOUT\]/gi, '')
    .replace(/[*#>`]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
const stamp = (s: string) => timeAgo(s).replace(/ ago$/, '');
const threadPath = (t: Entry) => '/t/' + t.slug;
const memory = new Map<string, { scroll: number; open: number[]; take: number }>();

function feedTop() {
  const sticky = document.querySelector('.feedbar') ?? document.querySelector('.forum-head');
  return sticky?.getBoundingClientRect().bottom ?? 0;
}

export function DiscussionRow({
  t,
  open,
  seen,
  onRead,
  onToggle,
  created,
  from,
  summary,
}: {
  t: Entry;
  open: boolean;
  seen: boolean;
  onRead: () => void;
  onToggle: () => void;
  created: boolean;
  from: string;
  summary?: { platform: string; refresh: () => void };
}) {
  const { user, openAuthModal, toast } = useAuth();
  const {
    lang,
    autoTranslate,
    t: tr,
    getTranslation,
    isPending,
    isShowingOriginal,
    toggleOriginal,
    requestTranslations,
    translateSingle,
  } = useTranslation();
  const [saved, setSaved] = useState(t.saved);
  const [saving, setSaving] = useState(false);
  const [changingFollow, setChangingFollow] = useState(false);
  const [media, setMedia] = useState<number | null>(null);

  const titleEntry = getTranslation('thread_title', t.id);
  const firstEntry = getTranslation('thread_preview', `${t.id}:first`);
  const latestEntry = getTranslation('thread_preview', `${t.id}:latest`);
  const showOriginal = isShowingOriginal('thread_title', t.id);
  const hasTranslation = Boolean(
    (titleEntry && !titleEntry.same_language) ||
      (firstEntry && !firstEntry.same_language) ||
      (latestEntry && !latestEntry.same_language),
  );
  const translatingRow =
    isPending('thread_title', t.id) ||
    isPending('thread_preview', `${t.id}:first`) ||
    isPending('thread_preview', `${t.id}:latest`);
  const displayTitle =
    titleEntry && !titleEntry.same_language && !showOriginal ? titleEntry.text : t.title;
  const displayFirst =
    firstEntry && !firstEntry.same_language && !showOriginal ? firstEntry.text : t.first;
  const displayLatest =
    latestEntry && !latestEntry.same_language && !showOriginal ? latestEntry.text : t.latest;
  const displayBoard =
    lang !== 'en' && t.topic
      ? getTranslation('catalog', `board:${t.topic.id}:name`)?.text || t.topic.name
      : t.topic?.name ?? t.forum_name;
  const canTranslateRow =
    lang !== 'en' || isLikelyDifferentLanguage(`${t.title}\n${t.first}`, lang) || hasTranslation;

  useEffect(() => {
    if (!open || lang === 'en' || !autoTranslate) return;
    const items: ClientTranslationItem[] = [
      { entity_type: 'thread_title', entity_id: String(t.id) },
      { entity_type: 'thread_preview', entity_id: `${t.id}:first` },
    ];
    if (t.reply_count > 0) {
      items.push({ entity_type: 'thread_preview', entity_id: `${t.id}:latest` });
    }
    void requestTranslations(items, lang);
  }, [open, lang, autoTranslate, t.id, t.reply_count, requestTranslations]);

  async function translateRowNow() {
    if (hasTranslation) {
      toggleOriginal('thread_title', t.id);
      return;
    }
    await translateSingle('thread_title', t.id);
    const previewItems: ClientTranslationItem[] = [
      { entity_type: 'thread_preview', entity_id: `${t.id}:first` },
    ];
    if (t.reply_count > 0) {
      previewItems.push({ entity_type: 'thread_preview', entity_id: `${t.id}:latest` });
    }
    await requestTranslations(previewItems, lang);
  }
  const who = summary || created ? t.author : t.latest_author;
  const avatar = summary || created ? t.avatar : t.latest_avatar;
  const shot =
    t.media.find((m) => m.thumbnail_url || m.media_type === 'image' || m.media_type === 'before_after') ??
    t.media[0];
  const thumb =
    shot?.thumbnail_url ||
    (shot?.media_type === 'image' || shot?.media_type === 'before_after' ? shot.url : null);
  const title = threadPath(t);
  const board = t.topic ? byTopic(t.topic.id, summary?.platform) : '/f/' + t.forum_slug;
  const ranked = t.recent_repliers !== undefined;
  const dest = title + '?page=' + Math.ceil(t.last_number / 15) + '#post-' + t.last_number;
  async function follow() {
    if (!user) return openAuthModal('login');
    if (changingFollow) return;
    setChangingFollow(true);
    try {
      const res = await apiFetch('/api/users/' + encodeURIComponent(t.author) + '/follow', { method: 'POST', body: '{}' });
      toast((res.following ? 'Following ' : 'Unfollowed ') + t.author, 'success');
      summary?.refresh();
    } catch {
      toast('Could not update Following.', 'error');
    } finally {
      setChangingFollow(false);
    }
  }
  async function save() {
    if (!user) return openAuthModal('login');
    if (saving) return;
    setSaving(true);
    try {
      const res = await apiFetch('/api/posts/' + t.first_id + '/bookmark', { method: 'POST', body: '{}' });
      setSaved(res.bookmarked);
      toast(res.bookmarked ? 'Saved to bookmarks' : 'Bookmark removed', 'success');
    } catch {
      toast('Could not change this bookmark', 'error');
    } finally {
      setSaving(false);
    }
  }
  function preview(name: string, url: string | null, date: string, label: string, copy: string) {
    return (
      <div className="peekpost">
        <div className="peekby">
          <Portrait name={name} url={url} size={24} />
          <b>{name}</b>
          <span>{label}</span>
          <time className="ml-auto">{stamp(date)}</time>
        </div>
        <div className="peekcopy">
          {plain(copy)}
          {copy.length >= 600 ? '…' : ''}
        </div>
      </div>
    );
  }
  return (
    <article className={'postrow ' + (seen ? '' : 'fresh ') + (open ? 'expanded' : '')} data-entry={t.id}>
      <div
        className="postline"
        onClick={(e) => {
          if (!(e.target as Element).closest('a,button') && !window.getSelection()?.toString()) onToggle();
        }}
      >
        <Link to={'/u/' + encodeURIComponent(who)} aria-label={who + ' profile'} className="entryavatar">
          <Portrait name={who} url={avatar} />
          {!seen && <i className="unread-flag" aria-label="Unread" />}
        </Link>
        <div className="postcontent">
          <Link to={title} state={{ from }} onClick={onRead} className="entrytitle">
            {t.is_pinned && (
              <span className="pinlabel">
                <Pin size={14} />
                Sticky
              </span>
            )}
            {t.is_solved && <CircleCheck className="resolved" size={16} />}
            {displayTitle}
          </Link>
          <button className="entrysnippet" aria-expanded={open} onClick={onToggle}>
            <span>{plain(created ? displayFirst : displayLatest) || 'Open preview'}</span>
          </button>
          <div className="entryinfo">
            <Link className="entryboard" to={board}>
              <i style={{ background: t.topic ? sections[t.topic.group].tone : '#c2f538' }} />
              {displayBoard}
            </Link>
            <i className="dot" />
            {summary ? (
              <>
                <span className="home-author">{t.author}</span>
                <i className="dot" />
                <time>{stamp(t.last_post_at)}</time>
              </>
            ) : ranked ? (
              <Link
                className="trend-stats"
                to={dest}
                state={{ from }}
                onClick={onRead}
                title="Members who replied or reacted during this period. Go to latest post."
                aria-label={`${t.recent_repliers} replied and ${t.recent_reactors} reacted in this period. Go to latest post`}
              >
                <MessageSquare size={15} /> {t.recent_repliers} <span>replied</span>
                <Heart size={15} /> {t.recent_reactors} <span>reacted</span>
              </Link>
            ) : (
              <>
                <span className="recentby">
                  {who}
                  {!created && t.reply_count > 0 ? (
                    <span className="pastverb">{who === t.author ? ' updated' : ' replied'}</span>
                  ) : (
                    ''
                  )}
                </span>
                <i className="dot" />
                <time>{stamp(created ? t.created_at : t.last_post_at)}</time>
                <Link
                  className="btnlink toend"
                  to={dest}
                  state={{ from }}
                  onClick={onRead}
                  aria-label={t.reply_count + ' replies. Go to latest post'}
                >
                  <MessageSquare size={14} />
                  {t.reply_count}
                </Link>
              </>
            )}
          </div>
        </div>
        {shot && (
          <button className="postshot" aria-label={'View media in ' + t.title} onClick={() => setMedia(0)}>
            {thumb ? <img className="shotimg" src={thumb} loading="lazy" alt="" /> : <Film size={24} />}
            {t.media.some((m) => ['video', 'embed'].includes(m.media_type)) && (
              <span className="watchclip">
                <Play size={12} />
              </span>
            )}
            {t.media.length > 1 && (
              <span className="many">
                <Images size={12} />
                {t.media.length}
              </span>
            )}
          </button>
        )}
        {summary && (
          <Link className="home-stats" to={dest} onClick={onRead} state={{ from }}
            aria-label={t.reply_count + ' replies and ' + (t.reaction_count || 0) + ' reactions. Go to latest post'}>
            <span><MessageSquare size={15} />{t.reply_count}</span>
            <span><Heart size={15} />{t.reaction_count || 0}</span>
          </Link>
        )}
        <div className="quicktools">
          <button
            className={'savequick ' + (saved ? 'kept' : '')}
            disabled={saving}
            aria-pressed={saved}
            aria-label={saved ? 'Remove bookmark' : 'Bookmark thread'}
            onClick={save}
          >
            <Bookmark size={17} />
          </button>
          <button
            className="peekbutton"
            aria-label={(open ? 'Close preview of ' : 'Preview ') + t.title}
            aria-expanded={open}
            onClick={onToggle}
          >
            <ChevronDown size={18} />
          </button>
        </div>
      </div>
      {open && (
        <section className="peekbody" aria-label="Thread preview">
          {preview(t.author, t.avatar, t.created_at, tr('original_post'), displayFirst)}
          {!!t.media.length && (
            <div className="peekmedia">
              {t.media.map((m, i) => (
                <button className="peekshot" key={m.id} onClick={() => setMedia(i)}>
                  <span>
                    <Images size={15} />
                    {m.media_type === 'video'
                      ? 'Video'
                      : m.media_type === 'before_after'
                        ? 'Compare'
                        : 'Media'}{' '}
                    {i + 1}
                  </span>
                </button>
              ))}
            </div>
          )}
          {t.reply_count > 0 &&
            preview(t.latest_author, t.latest_avatar, t.last_post_at, tr('latest_reply'), displayLatest)}
          <div className="peekactions">
            {canTranslateRow && (
              <button className="textbtn" disabled={translatingRow} onClick={translateRowNow}>
                {translatingRow ? <Loader2 size={15} className="animate-spin" /> : <Languages size={15} />}
                {translatingRow
                  ? tr('translating')
                  : hasTranslation
                    ? showOriginal
                      ? tr('show_translation')
                      : tr('show_original')
                    : tr('translate_thread')}
              </button>
            )}
            {summary && user?.username !== t.author && (
              <button className="textbtn" disabled={changingFollow} aria-pressed={t.following_author} onClick={follow}>
                <UsersRound size={16} /> {t.following_author ? tr('unfollow') + ' ' : tr('follow') + ' '}{t.author}
              </button>
            )}
            {summary && (
              <button className="textbtn" onClick={save} disabled={saving} aria-pressed={saved}>
                <Bookmark size={16} /> {saved ? tr('saved') : tr('save')}
              </button>
            )}
            <Link className="secondary sm" to={title} state={{ from }}>
              {tr('open_thread')} <ArrowRight size={16} />
            </Link>
            <Link className="btnlink textbtn" to={title + '#reply'} state={{ from }}>
              <Reply size={16} />
              {tr('reply')}
            </Link>
            <button className="textbtn closepeek" onClick={onToggle}>
              {tr('close')} <ChevronUp size={15} />
            </button>
          </div>
        </section>
      )}
      {media !== null && (
        <MediaLightbox
          items={t.media}
          index={media}
          onClose={() => setMedia(null)}
          onChangeIndex={setMedia}
        />
      )}
    </article>
  );
}

export function ForumHomePage() {
  const location = useLocation();
  const { user } = useAuth();
  return <Feed key={location.key + '-' + (user?.id ?? 0)} locationKey={location.key} />;
}

export function FollowingSignIn() {
  const { openAuthModal, site } = useAuth();
  return (
    <div className="following-login">
      <div className="following-faces" aria-hidden="true">
        <Portrait name="PixelRook" size={40} />
        <Portrait name="IndieMilo" size={48} />
        <Portrait name="ShaderWarden" size={40} />
      </div>
      <h2>Sign in to see your feed</h2>
      <p>Catch up on threads from developers you follow.</p>
      <div className="following-options">
        <SocialButtons divider={false} />
        <button className="email-option" onClick={() => openAuthModal()}>
          <Mail size={20} /> Sign in with email
        </button>
      </div>
      {site.registration_open && (
        <p>New to Homebrewt? <button className="create-member" onClick={() => openAuthModal('register')}>Create account</button></p>
      )}
    </div>
  );
}

function Feed({ locationKey }: { locationKey: string }) {
  const { user } = useAuth();
  const { lang, autoTranslate, t: tr, tCategory, getTranslation, requestTranslations } = useTranslation();
  const { topic, channel } = useParams();
  const [params, setParams] = useSearchParams();
  const home = !topic && !channel;
  const trending = home && params.get('order') === 'trending';
  const following = home && params.get('order') === 'following';
  const period = trendWindow(params.get('window'));
  const { entries, loading, error, reload } = useDiscussions(trending ? period : undefined, following);
  const entryMode = useNavigationType();
  const nav = useNavigate();
  const previous = entryMode === 'POP' ? memory.get(locationKey) : null;
  const [take, setTake] = useState(previous?.take ?? 30);
  const [expanded, expand] = useState<number[]>(previous?.open ?? []);
  const [read, setRead] = useState(() => readActivity(user?.id));
  const [initialRead] = useState(read);
  const [compact, condense] = useState(() => {
    try {
      return localStorage.getItem('hb-compact') === 'true';
    } catch {
      return false;
    }
  });
  const [panel, show] = useState('');
  const [jump, setJump] = useState(0);
  const [progress, setProgress] = useState(0);
  const [active, setActive] = useState<number>();
  const pos = useRef(previous?.scroll ?? 0);
  const boundary = useRef<HTMLDivElement>(null);
  const key = channel ? channels.find((c) => c.id === channel) : undefined;
  const board = boardById(topic);
  const p = params.get('platform') || '';
  const platform = platforms.includes(p) && (!board || supportsPlatform(board, p)) ? p : '';
  const subject = board?.topics.find(t => params.get('subject') === t && supportsPlatform(board, platform, t));
  const boardFilter = boardById(params.get('board'));
  const lane = params.get('lane') || '';
  const created = params.get('order') === 'newest';
  const feedTitle = following ? 'Following' : trending ? 'Trending' : created ? 'New threads' : 'Latest posts';
  const title = board?.fullName || board?.name || key?.label || (channel === 'all' ? platform + ' games' : feedTitle);
  usePageMeta({
    title: following ? `Following | ${SITE_NAME}` : trending
      ? `Trending · ${trendWindows[period]} | ${SITE_NAME}`
      : topic || channel
        ? `${title} — AI Game Dev Discussions | ${SITE_NAME}`
        : BRAND_TITLE,
    description:
      topic || channel
        ? `Browse ${title} discussions, vibe coding workflows, devlogs, and solved threads on Homebrewt.com.`
        : BRAND_DESCRIPTION,
    canonicalPath: topic ? `/boards/${topic}` : channel ? `/explore/${channel}` : '/',
  });
  const activeFilters = filters.filter((k) => params.get(k) && (!channel || k !== 'platform'));
  if (created) activeFilters.push('order');
  const group = board ? sections[board.group] : null;
  const hasChannel = !!channel && channel !== 'all';
  const visible = entries
    .filter((t) => {
      if (board && !inBoard(t, board)) return false;
      if (subject && !t.tags.includes(subject)) return false;
      if (hasChannel && !t.channels.includes(channel!)) return false;
      if (platform && !t.platforms.includes(platform)) return false;
      if (lane === 'Unread' && initialRead[t.id] === t.last_post_at) return false;
      if (lane === 'Unanswered' && t.reply_count) return false;
      if (lane === 'Media' && !t.media.length) return false;
      if (params.has('solved') && !t.is_solved) return false;
      if (boardFilter && !inBoard(t, boardFilter)) return false;
      if (params.get('section') && t.topic?.group !== Number(params.get('section'))) return false;
      if (params.get('engine') && !t.channels.includes(params.get('engine')!)) return false;
      if (params.get('store') && !t.channels.includes(params.get('store')!)) return false;
      if (params.get('tag') && !t.tags.includes(params.get('tag')!)) return false;
      if (params.get('tool') && !t.ai_stack.includes(params.get('tool')!)) return false;
      return !params.get('kind') || t.thread_type === params.get('kind');
    })
    .sort(
      (a, b) =>
        (topic ? Number(b.is_pinned) - Number(a.is_pinned) : 0) ||
        (created ? b.created_at.localeCompare(a.created_at) : 0),
    );
  const list = visible.slice(0, take);
  const noMatch = !!((topic && !board) || (hasChannel && !key) || (channel === 'all' && !platform));

  useEffect(() => {
    if (lang === 'en' || !autoTranslate) return;
    const items: ClientTranslationItem[] = [];
    if (board) {
      items.push({ entity_type: 'catalog', entity_id: board.fullName ? `board:${board.id}:full` : `board:${board.id}:name` });
      if (board.summary) items.push({ entity_type: 'catalog', entity_id: `board:${board.id}:summary` });
      board.topics.forEach((tp, idx) => {
        if (supportsPlatform(board, platform, tp)) {
          items.push({ entity_type: 'catalog', entity_id: `topic:${board.id}:${idx}` });
        }
      });
    }
    for (const row of list.slice(0, 20)) {
      items.push({ entity_type: 'thread_title', entity_id: String(row.id) });
      items.push({ entity_type: 'thread_preview', entity_id: `${row.id}:${created ? 'first' : 'latest'}` });
    }
    if (items.length) void requestTranslations(items, lang);
  }, [lang, autoTranslate, board, platform, list, created, requestTranslations]);
  const postArgs = new URLSearchParams();
  if (board) postArgs.set('topic', board.id);
  if (subject) postArgs.set('subject', subject);
  if (platform) postArgs.set('platform', platform);
  if (key) postArgs.set(key.type === 'outlets' ? 'store' : 'engine', key.id);
  for (const k of ['store', 'engine']) if (params.get(k)) postArgs.set(k, params.get(k)!);
  if (params.get('board')) postArgs.set('topic', params.get('board')!);
  function change(k: string, value: string) {
    const next = new URLSearchParams(params);
    if (value) next.set(k, value);
    else next.delete(k);
    setParams(next, { replace: true });
  }
  function feedLink(order: 'latest' | 'trending' | 'following') {
    const next = new URLSearchParams(params);
    next.delete('order');
    if (order !== 'trending') next.delete('window');
    if (order !== 'latest') next.set('order', order);
    return { pathname: '/', search: next.toString() };
  }
  function clear() {
    const next = new URLSearchParams(params);
    for (const k of activeFilters) next.delete(k);
    setParams(next, { replace: true });
  }
  function mark(t: Entry) {
    markSeen(t, user?.id);
    setRead((r) => ({ ...r, [t.id]: t.last_post_at }));
  }
  function toggle(t: Entry) {
    if (!expanded.includes(t.id)) mark(t);
    expand((arr) => (arr.includes(t.id) ? arr.filter((i) => i !== t.id) : [...arr, t.id]));
    setActive(t.id);
  }
  function density() {
    condense(!compact);
    try {
      localStorage.setItem('hb-compact', String(!compact));
    } catch {}
  }
  function goTop() {
    if (window.scrollY < 60 && jump) {
      window.scrollTo(0, jump);
      setJump(0);
    } else {
      setJump(window.scrollY);
      window.scrollTo(0, 0);
    }
  }
  useLayoutEffect(() => {
    if (loading || error) return;
    window.scrollTo(0, pos.current);
    const track = () => {
      pos.current = window.scrollY;
      const visibleRows = document.querySelectorAll<HTMLElement>('[data-entry]');
      const top = feedTop();
      let i = 0;
      while (i < visibleRows.length - 1 && visibleRows[i].getBoundingClientRect().bottom <= top) i++;
      setProgress(window.scrollY > 320 ? i + 1 : 0);
    };
    track();
    window.addEventListener('scroll', track, { passive: true });
    return () => window.removeEventListener('scroll', track);
  }, [loading, error]);
  useLayoutEffect(
    () => () => {
      if (!loading) {
        if (memory.size > 35) memory.delete(memory.keys().next().value!);
        memory.set(locationKey, { scroll: pos.current, open: expanded, take });
      }
    },
    [locationKey, loading, expanded, take],
  );
  useEffect(() => {
    if (!boundary.current || list.length >= visible.length || !('IntersectionObserver' in window)) return;
    const observer = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) setTake((n) => n + 30);
      },
      { rootMargin: '400px' },
    );
    observer.observe(boundary.current);
    return () => observer.disconnect();
  }, [list.length, visible.length]);
  useEffect(() => {
    function keyboard(e: KeyboardEvent) {
      if (
        e.altKey ||
        e.metaKey ||
        e.ctrlKey ||
        !list.length ||
        panel ||
        document.querySelector('[role=dialog],dialog[open]') ||
        (e.target as HTMLElement).closest('input,textarea,select,[contenteditable]')
      )
        return;
      const k = e.key.toLowerCase();
      if (!['j', 'k', 's', 'm', 't', ' ', 'escape', 'enter'].includes(k)) return;
      const nodes = [...document.querySelectorAll<HTMLElement>('[data-entry]')];
      const top = feedTop();
      let i = list.findIndex((t) => t.id === active);
      if (
        i < 0 ||
        nodes[i]?.getBoundingClientRect().bottom <= top ||
        nodes[i]?.getBoundingClientRect().top > innerHeight
      )
        i = Math.max(
          0,
          nodes.findIndex((node) => node.getBoundingClientRect().bottom > top),
        );
      if (k === 'j' || k === 'k') {
        e.preventDefault();
        i = Math.max(0, Math.min(list.length - 1, i + (k === 'j' ? 1 : -1)));
        setActive(list[i].id);
        nodes[i]?.querySelector<HTMLElement>('.entrytitle')?.focus({ preventScroll: true });
        nodes[i]?.scrollIntoView({ block: 'nearest' });
      } else if (k === 's' || k === 'm') {
        nodes[i]?.querySelector<HTMLElement>(k === 's' ? '.savequick' : '.postshot')?.click();
      } else if (k === 't') goTop();
      else if (k === 'escape') expand([]);
      else if (k === ' ' && !(e.target as Element).closest('button')) {
        e.preventDefault();
        toggle(list[i]);
      } else if (k === 'enter' && !(e.target as Element).closest('button,a'))
        nodes[i]?.querySelector<HTMLElement>('.entrytitle')?.click();
    }
    window.addEventListener('keydown', keyboard);
    return () => window.removeEventListener('keydown', keyboard);
  });
  const densityButton = (
    <button
      className="toolicon densitybutton"
      aria-label={compact ? 'Show full previews' : 'Compact view'}
      title={compact ? 'Show full previews' : 'Compact view'}
      aria-pressed={compact}
      onClick={density}
    >
      {compact ? <Rows3 size={18} /> : <Rows2 size={18} />}
    </button>
  );
  const tools = (
    <div className="feedtools">
      {home && (
        <button className="area" onClick={() => show('Filter by section')}>
          <LayoutGrid size={16} />
          {params.has('section') ? 'Board filter' : 'All boards'}
          <ChevronDown size={14} />
        </button>
      )}
      <button
        className={'toolicon filters ' + (activeFilters.length ? 'actv' : '')}
        aria-label="Filter threads"
        title="Filter threads"
        onClick={() => show('Filter threads')}
      >
        <SlidersHorizontal size={19} />
        {!!activeFilters.length && <span className="chosenCount">{activeFilters.length}</span>}
      </button>
      {densityButton}
    </div>
  );
  function filterLabel(k: string) {
    const val = params.get(k)!;
    if (k === 'section') return sections[+val]?.title;
    if (k === 'board') return topics.find((b) => b.id === val)?.name;
    if (k === 'solved') return 'Solved';
    if (k === 'order') return 'New threads first';
    return channels.find((c) => c.id === val)?.name ?? val;
  }
  if (noMatch)
    return (
      <div className="site-page">
        Board unavailable.{' '}
        <Link className="text-lime-300" to="/boards">
          All boards
        </Link>
      </div>
    );
  return (
    <div className={'brew ' + (compact ? 'condensed' : '')}>
      {(topic || channel) && (
        <div className="returnbar">
          <div className="inset">
            <Link
              to={forumsPath(platform, group?.id)}
              className="btnlink returnlink"
            >
              <ArrowLeft size={17} />
              {tr('nav_forums')}
            </Link>
            {group && <Link className="fine" to={bySection(group.id, platform)}>{tCategory(group.id, group.title)}</Link>}
          </div>
        </div>
      )}
      <div className={'inset ' + (topic || channel ? 'universe hubpage' : 'feedinner')}>
        {home ? (
          <div className="feedbar">
            <h1 className="sr-only">{title}</h1>
            <nav className="feed-switch" aria-label="Discussion feed">
              <Link
                to={feedLink('latest')}
                aria-label={tr('tab_latest_posts')}
                aria-current={!trending && !following ? 'page' : undefined}
              >
                <span>
                  {lang === 'en' ? (
                    <>
                      Latest<span className="posts-label"> posts</span>
                    </>
                  ) : (
                    tr('tab_latest_posts')
                  )}
                  {!trending && !following && <em>.</em>}
                </span>
              </Link>
              <Link
                to={feedLink('trending')}
                aria-label={tr('tab_trending')}
                aria-current={trending ? 'page' : undefined}
              >
                <TrendingUp size={21} aria-hidden="true" />
                <span>{tr('tab_trending')}{trending && <em>.</em>}</span>
              </Link>
              <Link
                to={feedLink('following')}
                aria-label={tr('tab_following')}
                aria-current={following ? 'page' : undefined}
              >
                <UsersRound size={20} aria-hidden="true" />
                <span>{tr('tab_following')}{following && <em>.</em>}</span>
              </Link>
            </nav>
            {trending && (
              <label className="trend-window">
                <span aria-hidden="true">{period}</span>
                <ChevronDown size={15} />
                <select
                  aria-label="Trending time period"
                  value={period}
                  onChange={(e) => change('window', e.target.value)}
                >
                  {Object.entries(trendWindows).map(([id, name]) => (
                    <option value={id} key={id}>
                      {name}
                    </option>
                  ))}
                </select>
              </label>
            )}
            {tools}
            <NewThread params={postArgs} />
          </div>
        ) : (
          <div className="feedlead">
            <h1>
              {key && (
                <span className="chicon" style={{ color: key.tint }}>
                  <key.icon />
                </span>
              )}
              {board && lang !== 'en'
                ? getTranslation('catalog', board.fullName ? `board:${board.id}:full` : `board:${board.id}:name`)?.text || title
                : title}
            </h1>
            {board?.id !== 'notice' && <NewThread params={postArgs} />}
          </div>
        )}
        {board && (
          <div className="board-subjects">
            {board.summary && (
              <p>
                {lang !== 'en'
                  ? getTranslation('catalog', `board:${board.id}:summary`)?.text || board.summary
                  : board.summary}
              </p>
            )}
            <div role="group" aria-label={'Filter ' + title + ' by topic'}>
              <button aria-pressed={!subject} onClick={() => change('subject', '')}>{tr('all_topics')}</button>
              {board.topics
                .map((tp, idx) => ({ tp, idx }))
                .filter(({ tp }) => supportsPlatform(board, platform, tp))
                .map(({ tp, idx }) => (
                  <button key={tp} aria-pressed={tp === subject} onClick={() => change('subject', tp)}>
                    {lang !== 'en' ? getTranslation('catalog', `topic:${board.id}:${idx}`)?.text || tp : tp}
                  </button>
                ))}
            </div>
          </div>
        )}
        {key && key.platforms.length > 1 && (
          <PlatformBar value={platform} options={key.platforms} select={(v) => change('platform', v)} />
        )}
        {!home && (
          <div className="chgroup">
            <span className="fine" aria-live="polite">
              {loading
                ? 'Loading…'
                : visible.length +
                  ' ' +
                  (visible.length === 1 ? 'thread' : 'threads') +
                  (created ? ' · New threads first' : ' · Latest posts first')}
            </span>
            {channel ? densityButton : tools}
          </div>
        )}
        {activeFilters.length > 0 && (
          <div className="feedtags">
            {activeFilters.map((k) => (
              <button className="chip" key={k} onClick={() => change(k, '')}>
                {filterLabel(k)}
                <X size={13} />
              </button>
            ))}
            <button className="micro" onClick={clear}>
              Clear all
            </button>
          </div>
        )}
        {loading ? (
          <div role="status" className="stream-loading">
            Loading discussions…
          </div>
        ) : following && !user ? (
          <FollowingSignIn />
        ) : error ? (
          <div className="empty">
            <p>{error}</p>
            <button className="secondary" onClick={reload}>
              Retry
            </button>
          </div>
        ) : !list.length && following && !activeFilters.length ? (
          <div className="empty">
            <UsersRound size={30} className="lime" />
            <h2>No threads here yet</h2>
            <p>Follow developers from their profiles to see their threads here.</p>
            <Link to="/members" className="secondary">Find developers</Link>
          </div>
        ) : !list.length && trending && !activeFilters.length ? (
          <div className="empty" role="status">
            <TrendingUp size={30} className="lime" />
            <h2>No threads trending in the {trendWindows[period].toLowerCase()}</h2>
            <p>Threads appear here when other members reply or react.</p>
            {period === '30d' ? (
              <Link to={feedLink('latest')} className="secondary">
                See latest posts
              </Link>
            ) : (
              <button className="secondary" onClick={() => change('window', period === '24h' ? '7d' : '30d')}>
                See the last {period === '24h' ? '7' : '30'} days
              </button>
            )}
          </div>
        ) : list.length === 0 ? (
          <div className="empty">
            <SearchX size={28} />
            <h2>
              {lane === 'Unread'
                ? 'You’re caught up'
                : activeFilters.length > 0
                  ? 'No matching threads'
                  : 'Be the first to post here'}
            </h2>
            {activeFilters.length > 0 ? (
              <button className="secondary" onClick={clear}>
                Clear filters
              </button>
            ) : (
              <>
                <p>Ask a question, share a build or show what you’ve tried.</p>
                {board?.id !== 'notice' && <NewThread params={postArgs} />}
              </>
            )}
          </div>
        ) : (
          <div className="entries">
            {list.map((t, i) => {
              const d = home && !trending ? day(created ? t.created_at : t.last_post_at) : '';
              return (
                <Fragment key={t.id}>
                  {d &&
                    (i === 0 || d !== day(created ? list[i - 1].created_at : list[i - 1].last_post_at)) && (
                      <div className="whenbreak">{d}</div>
                    )}
                  <DiscussionRow
                    t={t}
                    open={expanded.includes(t.id)}
                    seen={read[t.id] === t.last_post_at}
                    onRead={() => mark(t)}
                    onToggle={() => toggle(t)}
                    created={created}
                    from={title}
                  />
                </Fragment>
              );
            })}
          </div>
        )}
        {!!list.length && (
          <div ref={boundary} className="bottomline">
            <span>
              {list.length} of {visible.length} threads
            </span>
            {list.length < visible.length ? (
              <button onClick={() => setTake((n) => n + 30)}>Load more</button>
            ) : (
              <button onClick={goTop}>
                <ArrowUp size={15} />
                Back to top
              </button>
            )}
          </div>
        )}
      </div>
      {(!!progress || !!jump) && !!list.length && (
        <button className="lift" onClick={goTop} aria-label={progress ? 'Back to top' : 'Resume browsing'}>
          {progress ? (
            <>
              <ArrowUp size={16} />
              {progress} / {visible.length}
            </>
          ) : (
            <>
              <ArrowDown size={16} />
              Resume
            </>
          )}
        </button>
      )}
      {panel && (
        <ForumDialog title={panel} close={() => show('')}>
          {panel === 'Filter by section' ? (
            <div className="dialog-links">
              <button
                onClick={() => {
                  const n = new URLSearchParams(params);
                  n.delete('board');
                  n.delete('section');
                  setParams(n, { replace: true });
                }}
              >
                <LayoutGrid size={17} />
                All boards
              </button>
              {sections.map(({ title: name, icon: Icon }, i) => (
                <button
                  key={name}
                  onClick={() => {
                    const n = new URLSearchParams(params);
                    n.delete('board');
                    n.set('section', String(i));
                    setParams(n, { replace: true });
                  }}
                >
                  <Icon size={17} />
                  {name}
                  <span className="ml-auto micro">{entries.filter((t) => t.topic?.group === i).length}</span>
                </button>
              ))}
              <button className="lime" onClick={() => show('Filter threads')}>
                Choose a specific board <ArrowRight size={15} />
              </button>
            </div>
          ) : (
            <form
              className="filter-form"
              onSubmit={(e) => {
                e.preventDefault();
                const next = new URLSearchParams(params);
                for (const key of filters) next.delete(key);
                if (!trending && !following) next.delete('order');
                const data = new FormData(e.currentTarget);
                for (const [k, v] of data) if (String(v)) next.set(k, String(v));
                setParams(next, { replace: true });
              }}
            >
              <label>
                Show
                <select name="lane" defaultValue={lane}>
                  <option value="">All discussions</option>
                  {options(['Unread', 'Unanswered', 'Media'])}
                </select>
              </label>
              {following ? null : trending ? (
                <label>
                  Trending period
                  <select name="window" defaultValue={period}>
                    {Object.entries(trendWindows).map(([id, name]) => (
                      <option key={id} value={id}>
                        {name}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <label>
                  Order by
                  <select name="order" defaultValue={created ? 'newest' : ''}>
                    <option value="">Latest posts</option>
                    <option value="newest">New threads</option>
                  </select>
                </label>
              )}
              {!topic && (
                <label>
                  Board
                  <select name="board" defaultValue={params.get('board') || ''}>
                    <option value="">All boards</option>
                    {sections.map((s) => (
                      <optgroup key={s.title} label={s.title}>
                        {s.boards.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.name}
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </label>
              )}
              <label>
                Platform
                <select name="platform" defaultValue={platform}>
                  <option value="">All platforms</option>
                  {options(board?.platforms || platforms)}
                </select>
              </label>
              {['engine', 'store'].map((k) => (
                <label key={k}>
                  {k === 'engine' ? 'Engine or technology' : 'Distribution & revenue'}
                  <select name={k} defaultValue={params.get(k) || ''}>
                    <option value="">Any</option>
                    {channels
                      .filter((c) => (c.type === 'outlets') === (k === 'store'))
                      .map((c) => (
                        <option value={c.id} key={c.id}>
                          {c.label}
                        </option>
                      ))}
                  </select>
                </label>
              ))}
              <label>
                Type
                <select name="kind" defaultValue={params.get('kind') || ''}>
                  <option value="">Any</option>
                  {options(entries.map((t) => t.thread_type))}
                </select>
              </label>
              <label>
                AI tool
                <select name="tool" defaultValue={params.get('tool') || ''}>
                  <option value="">Any</option>
                  {options(entries.flatMap((t) => t.ai_stack))}
                </select>
              </label>
              <label>
                Subject
                <select name="tag" defaultValue={params.get('tag') || ''}>
                  <option value="">Any</option>
                  {options(entries.flatMap((t) => t.tags))}
                </select>
              </label>
              <label>
                Solutions
                <select name="solved" defaultValue={params.get('solved') || ''}>
                  <option value="">All threads</option>
                  <option value="1">Solved</option>
                </select>
              </label>
              {home && (
                <button
                  type="button"
                  className="mobile-density textbtn"
                  onClick={density}
                  aria-pressed={compact}
                >
                  {compact ? <Rows3 size={18} /> : <Rows2 size={18} />}
                  {compact ? 'Show full previews' : 'Compact view'}
                </button>
              )}
              <div className="spread">
                <button className="textbtn" onClick={clear} type="button">
                  Clear filters
                </button>
                <button className="primary" type="submit">
                  Show threads
                </button>
              </div>
            </form>
          )}
        </ForumDialog>
      )}
    </div>
  );
}
