import { useEffect, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowUp, ChevronDown, ChevronRight, ChevronUp, Plus } from 'lucide-react';
import { Tile } from '../components/PixelArt';
import { ForumDialog } from '../components/ForumDialog';
import {
  sections, platforms, platformIcons, topics, boardIcons, byTopic, bySection, forumsPath, supportsPlatform,
} from '../lib/directory';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { usePageMeta } from '../lib/usePageMeta';
import type { CategoryGroup, ForumNode } from '../../shared/types';
import type { BoardDefinition } from '../../shared/forum-map';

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


type Section = typeof sections[number];

function DirectoryCard({ section, platform, counts }: {
  section: Section;
  platform: string;
  counts?: Record<string, number>;
}) {
  const [open, setOpen] = useState(false);
  const boards = section.boards.filter(b => supportsPlatform(b, platform));
  const numbered = section.id === 'engines' || section.id === 'distribution';
  if (!boards.length) return null;
  const id = 'group-' + section.id;
  return (
    <section className="forum-category" id={id} aria-labelledby={id + '-title'}>
      <h3 id={id + '-title'}>
        <Link className="category-link" to={bySection(section.id, platform)}>
          <Tile i={section.pixel} />
          <span>{section.title}</span>
          <ChevronRight size={17} />
        </Link>
      </h3>
      <div className="board-cells" id={id + '-boards'}>
        {boards.slice(0, open ? undefined : 12).map(board => {
          const Icon = boardIcons[board.icon];
          const count = counts ? counts[board.id] ?? 0 : undefined;
          return (
            <Link key={board.id} className="board-cell" to={byTopic(board.id, platform)}
              aria-label={board.name + (count == null ? '' : ', ' + count + (count === 1 ? ' thread' : ' threads'))}>
              <Icon size={17} color={board.tint} aria-hidden="true" />
              <span>{board.name}</span>
              {numbered && <small>{count ?? '–'}</small>}
            </Link>
          );
        })}
      </div>
      {boards.length > 12 && (
        <button className="more-boards" aria-expanded={open} aria-controls={id + '-boards'} onClick={() => setOpen(!open)}>
          {open ? <>Show fewer <ChevronUp size={16} /></> : <>Show more <ChevronDown size={16} /></>}
        </button>
      )}
    </section>
  );
}

// Additional forums created by staff and access-controlled member areas keep their
// existing forum links. The public category index never advertises private boards.
function AdditionalForums() {
  const { user } = useAuth();
  const [extras, setExtras] = useState<ForumNode[]>([]);
  useEffect(() => {
    const controller = new AbortController();
    apiFetch<{ categories: CategoryGroup[] }>('/api/forums', { signal: controller.signal })
      .then(({ categories }) => {
        const known = new Set(topics.map(t => t.forum));
        setExtras(categories.flatMap(c => c.forums).filter(f => !known.has(f.slug) && f.can_read && !f.is_marketplace));
      }).catch(() => {});
    return () => controller.abort();
  }, [user?.id, user?.role]);
  if (!extras.length) return null;
  return (
    <div className="forum-extras">
      {extras.map(f => <Link className="chip" key={f.id} to={'/f/' + f.slug}>{f.name}</Link>)}
    </div>
  );
}

export function ForumDirectory({ platform, counts, select }: {
  platform: string;
  counts?: Record<string, number>;
  select: (p: string) => void;
}) {
  const [jump, setJump] = useState(false);
  return (
    <section className="directory-home universe" id="forums" aria-label="Forums">
      <div className="forum-heading">
        <h2>
          <button onClick={() => setJump(true)} aria-label="Forums. Jump to a category">
            <span>Forums<em>.</em></span> <ChevronDown size={20} />
          </button>
        </h2>
        <NewThread params={new URLSearchParams(platform ? { platform } : {})} />
      </div>
      <PlatformBar value={platform} select={select} />
      <div className="forum-groups">
        {sections.map(section => <DirectoryCard key={section.id + platform} {...{ section, platform, counts }} />)}
      </div>
      <AdditionalForums />
      <button className="back-latest" onClick={() => window.scrollTo(0, 0)}>Back to Latest <ArrowUp size={16} /></button>
      {jump && (
        <ForumDialog title="Jump to a category" close={() => setJump(false)}>
          <div className="dialog-links">
            {sections.map(s => (
              <button key={s.id} onClick={() => {
                setJump(false);
                requestAnimationFrame(() => document.getElementById('group-' + s.id)?.scrollIntoView());
              }}>
                <Tile i={s.pixel} /> {s.title}
              </button>
            ))}
          </div>
        </ForumDialog>
      )}
    </section>
  );
}

function SectionBoard({ board, platform }: { board: BoardDefinition; platform: string }) {
  const Icon = boardIcons[board.icon];
  return (
    <article className="section-board">
      <h2>
        <Link to={byTopic(board.id, platform)}>
          <Icon size={20} color={board.tint} /> {board.fullName || board.name} <ChevronRight size={17} />
        </Link>
      </h2>
      <div className="section-subjects">
        {board.topics.filter(t => supportsPlatform(board, platform, t)).map(t => (
          <Link key={t} to={byTopic(board.id, platform, t)}>{t}</Link>
        ))}
      </div>
    </article>
  );
}

export function BoardsPage() {
  const { category } = useParams();
  const [params, setParams] = useSearchParams();
  const platform = platforms.find(p => params.get('platform') === p) || '';
  const section = sections.find(s => s.id === category);
  usePageMeta({ title: (section?.title ?? 'Forums') + ' | Homebrewt.com', description: section?.description,
    canonicalPath: section ? bySection(section.id) : '/' });
  if (!section) return <Navigate replace to={forumsPath(platform)} />;
  return (
    <div className="brew">
      <div className="inset universe category-directory">
        <Link className="btnlink returnlink" to={forumsPath(platform, section.id)}><ArrowLeft size={17} /> Forums</Link>
        <h1>{section.title}<em>.</em></h1>
        <p>{section.description}</p>
        <PlatformBar value={platform} select={p => setParams(p ? { platform: p } : {}, { replace: true })} />
        <div className="category-list">
          {section.boards.filter(b => supportsPlatform(b, platform)).map(board => (
            <SectionBoard key={board.id} board={board} platform={platform} />
          ))}
        </div>
        <Link className="btnlink returnlink" to={forumsPath(platform, section.id)}><ArrowLeft size={17} /> Forums</Link>
      </div>
    </div>
  );
}
