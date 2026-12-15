import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  ChevronRight,
  ChevronDown,
  ChevronUp,
  Crown,
  LockKeyhole,
  MessageSquare,
  Search,
  Plus,
  ArrowRight,
} from 'lucide-react';
import { Portrait, Tile } from '../components/PixelArt';
import {
  sections,
  channels,
  topics,
  platforms,
  platformIcons,
  byTopic,
  hubURL,
  type Entry,
} from '../lib/directory';
import { useDiscussions } from '../lib/useDiscussions';
import { apiFetch, timeAgo } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import type { CategoryGroup, ForumNode } from '../../shared/types';

export function PlatformBar({
  value,
  select,
  options = platforms,
}: {
  value: string;
  select: (p: string) => void;
  options?: string[];
}) {
  return (
    <nav className="platbar" aria-label="Filter by game platform">
      {['', ...options].map((p) => {
        const Icon = platformIcons[platforms.indexOf(p) + 1];
        return (
          <button
            className={'platform ' + (p === value ? 'on' : '')}
            key={p}
            aria-pressed={p === value}
            onClick={() => select(p)}
          >
            <Icon size={18} />
            <span>
              {p || (
                <>
                  All<span className="plong"> platforms</span>
                </>
              )}
            </span>
          </button>
        );
      })}
    </nav>
  );
}

export function NewThread({ params }: { params?: URLSearchParams }) {
  return (
    <Link className="primary leadstart" aria-label="New thread" title="New thread" to={'/new-thread' + (params?.size ? '?' + params : '')}>
      <Plus size={18} />
      <span>New thread</span>
    </Link>
  );
}

const webOrder = ['three', 'gpu', 'unity', 'godot'];
function ChannelCard({
  outlets,
  platform,
  entries,
  expanded,
  loading,
}: {
  outlets: boolean;
  platform: string;
  entries: Entry[];
  expanded: boolean;
  loading: boolean;
}) {
  const list = channels.filter(
    (c) =>
      (c.type === 'outlets') === outlets &&
      (!platform || c.platforms.includes(platform) || entries.some((t) => t.channels.includes(c.id))),
  );
  if (platform === 'Browser' && !outlets)
    list.sort((a, b) => webOrder.indexOf(a.id) - webOrder.indexOf(b.id));
  const visible =
    list.length <= 6 || expanded
      ? list
      : outlets
        ? [...list.slice(0, 5), list[list.length - 1]]
        : list.slice(0, 6);
  const title = outlets ? 'Distribution & monetization' : 'Game engines & tools';
  return (
    <section className="chcard" aria-label={title}>
      <div className="chhead">
        <Tile i={outlets ? 3 : 1} />
        <h2>{title}</h2>
        <span className="chcaption">Threads</span>
      </div>
      <div className="chrows">
        {visible.map((c) => {
          const n = entries.filter((t) => t.channels.includes(c.id)).length;
          return (
            <Link
              className="btnlink chrow"
              key={c.id}
              to={hubURL(c.id, platform)}
              aria-label={c.label + (loading ? '' : ', ' + n + ' threads')}
            >
              <span className="chicon" style={{ color: c.tint }}>
                <c.icon size={19} />
              </span>
              <span className="grow">{c.label}</span>
              <span className="chcount">{loading ? '–' : n}</span>
              <ChevronRight size={14} />
            </Link>
          );
        })}
      </div>
    </section>
  );
}

export function BoardsPage() {
  const { entries, loading, error, reload } = useDiscussions();
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const selected = params.get('platform') || '';
  const platform = platforms.includes(selected) ? selected : '';
  const [expanded, setExpanded] = useState(false);
  const [group, setGroup] = useState(params.get('section') ?? '');
  const [filter, setFilter] = useState('');
  const [finding, find] = useState(false);
  const [additional, setAdditional] = useState<ForumNode[]>([]);
  useEffect(() => {
    let active = true;
    const known = new Set([...topics.map((t) => t.forum), 'unity', 'unreal-engine']);
    apiFetch<{ categories: CategoryGroup[] }>('/api/forums')
      .then((res) => {
        if (active)
          setAdditional(
            res.categories.flatMap((g) => g.forums).filter((f) => !known.has(f.slug) && !f.is_marketplace),
          );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [user?.id, user?.role]);
  const filtered = platform ? entries.filter((t) => t.platforms.includes(platform)) : entries;
  const query = filter.trim().toLowerCase();
  const match = (s: string) => query.split(/\s+/).every((k) => s.toLowerCase().includes(k));
  const privateBoards = additional.filter((f) => f.min_role_read !== 'guest');
  const extra = additional.filter((f) => f.min_role_read === 'guest');
  const searchChannels = channels.filter((c) => match(c.label + ' ' + c.aliases));
  const canExpand = [true, false].some(
    (p) =>
      channels.filter(
        (c) =>
          (c.type === 'outlets') === p &&
          (!platform || c.platforms.includes(platform) || filtered.some((t) => t.channels.includes(c.id))),
      ).length > 6,
  );
  function select(p: string) {
    setExpanded(false);
    setParams(p ? { platform: p } : {}, { replace: true });
  }
  function direct(f: ForumNode) {
    return (
      <Link key={f.id} to={'/f/' + f.slug} className="btnlink subitem">
        <MessageSquare size={16} />
        <span className="grow">{f.name}</span>
        {f.can_read ? <span className="micro">{f.thread_count} threads</span> : <LockKeyhole size={15} />}
        <ChevronRight size={15} />
      </Link>
    );
  }
  return (
    <div className="brew">
      <div className="inset universe">
        <div className="feedlead">
          <h1>
            All boards<span className="lime">.</span>
          </h1>
          <div className="quickfind">
            <button
              className="findboard"
              onClick={() => {
                find(!finding);
                setFilter('');
              }}
            >
              <Search size={16} />
              {finding ? 'Close search' : 'Find a board'}
            </button>
            <NewThread params={platform ? new URLSearchParams({ platform }) : undefined} />
          </div>
        </div>
        {finding && (
          <div className="quicksearch">
            <input
              autoFocus
              aria-label="Find a board"
              type="search"
              placeholder="Try Godot, NPCs or pricing"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            />
          </div>
        )}
        {error && (
          <button className="secondary" onClick={reload}>
            {error} Retry
          </button>
        )}
        {query ? (
          <div className="catalog">
            {searchChannels.map((c) => (
              <Link key={c.id} className="btnlink chrow" to={hubURL(c.id)}>
                <c.icon size={18} />
                {c.label}
                <ChevronRight className="ml-auto" size={15} />
              </Link>
            ))}
            <Link className="btnlink chrow" to={'/search?q=' + encodeURIComponent(filter)}>
              <Search size={17} />
              Search threads for “{filter}”
            </Link>
          </div>
        ) : (
          <>
            <PlatformBar value={platform} select={select} />
            <div className="chcards" aria-live="polite">
              {[false, true].map((v) => (
                <ChannelCard
                  key={String(v)}
                  outlets={v}
                  platform={platform}
                  entries={filtered}
                  expanded={expanded}
                  loading={loading || !!error}
                />
              ))}
            </div>
            <div className="chbottom">
              {platform && (
                <Link className="btnlink chmore" to={hubURL('all', platform)}>
                  See all {loading ? '' : filtered.length} {platform.toLowerCase()} threads
                  <ArrowRight size={15} />
                </Link>
              )}
              {canExpand && (
                <button
                  className="chmore switches"
                  aria-expanded={expanded}
                  onClick={() => setExpanded(!expanded)}
                >
                  {expanded ? 'Show fewer' : 'More engines & stores'}
                  {expanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                </button>
              )}
            </div>
          </>
        )}
        <div className="chgroup">
          <h2>{query ? 'Matching topics' : 'All topics'}</h2>
          {!query && <span className="fine">{topics.length + extra.length} public boards</span>}
        </div>
        <div className="catalog">
          {sections.map((s, i) => {
            const boards = s.boards.filter((b) => match(s.title + ' ' + s.description + ' ' + b.name));
            if (!boards.length) return null;
            const open = !!query || group === String(i);
            const latest = entries.find((t) => t.topic?.group === i);
            const tile = [0, -1, 2, 1, -1, -1, -1, 3, 4][i];
            const toggle = () => setGroup(open ? '' : String(i));
            return (
              <section className={'cat ' + (open ? 'opened' : '')} key={s.title}>
                <div className="catline">
                  <button className="catmain" aria-expanded={open} onClick={toggle}>
                    {tile >= 0 ? (
                      <Tile i={tile} />
                    ) : (
                      <span className="pixel">
                        <s.icon size={21} />
                      </span>
                    )}
                    <span>
                      {s.title}
                      <span className="fine">
                        {boards.length} {boards.length === 1 ? 'board' : 'boards'} · {s.description}
                      </span>
                    </span>
                  </button>
                  {latest ? (
                    <Link className="btnlink last" to={'/t/' + latest.slug}>
                      <Portrait name={latest.latest_author} url={latest.latest_avatar} size={34} />
                      <span className="grow">
                        <span className="cut">{latest.title}</span>
                        <span className="micro">
                          {latest.latest_author} · {timeAgo(latest.last_post_at)}
                        </span>
                      </span>
                    </Link>
                  ) : (
                    <span className="access fine">{!loading && !error ? 'Open for new threads' : ''}</span>
                  )}
                  <button
                    className="exp"
                    aria-label={(open ? 'Collapse ' : 'Expand ') + s.title}
                    onClick={toggle}
                  >
                    {open ? <ChevronDown size={18} /> : <ChevronRight size={18} />}
                  </button>
                </div>
                {open && (
                  <div className="subboards">
                    {boards.map((b) => {
                      const count = entries.filter((t) => t.topic?.id === b.id).length;
                      return (
                        <Link className="btnlink subitem" to={byTopic(b.id)} key={b.id}>
                          <MessageSquare size={16} />
                          <span className="grow">{b.name}</span>
                          <span className="micro">
                            {loading ? '–' : count + ' ' + (count === 1 ? 'thread' : 'threads')}
                          </span>
                          <ChevronRight size={15} />
                        </Link>
                      );
                    })}
                  </div>
                )}
              </section>
            );
          })}
          {extra.filter((f) => match(f.name)).map(direct)}
          {!!privateBoards.length && !query && (
            <section className="cat private">
              <button
                className="catmain w-full px-5"
                aria-expanded={group === 'vip'}
                onClick={() => setGroup(group === 'vip' ? '' : 'vip')}
              >
                <span className="pixel">
                  <Crown />
                </span>
                VIP lounge
                <LockKeyhole size={15} className="ml-auto" />
              </button>
              {group === 'vip' && <div className="subboards">{privateBoards.map(direct)}</div>}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
