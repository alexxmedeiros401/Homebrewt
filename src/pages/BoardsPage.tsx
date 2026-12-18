import { useEffect, useState } from 'react';
import { Link, Navigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft, ArrowUp, ChevronDown, ChevronRight, ChevronUp, Plus } from 'lucide-react';
import { Tile } from '../components/PixelArt';
import { TopicLabel } from '../components/TopicBar';
import { ForumDialog } from '../components/ForumDialog';
import {
  sections, platforms, platformIcons, topics, boardIcons, byTopic, bySection, forumsPath, supportsPlatform,
} from '../lib/directory';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useTranslation, type ClientTranslationItem } from '../context/TranslationContext';
import { usePageMeta } from '../lib/usePageMeta';
import type { UiKey } from '../../shared/ui-i18n';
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
  const { t } = useTranslation();
  return (
    <nav className="platbar" aria-label="Filter by game platform">
      {['', ...options].map((p) => {
        const Icon = platformIcons[platforms.indexOf(p) + 1];
        const label = p ? t(('platform_' + p) as UiKey) : null;
        return (
          <button
            className={'platform ' + (p === value ? 'on' : '')}
            key={p}
            aria-pressed={p === value}
            onClick={() => select(p)}
          >
            <Icon size={18} />
            <span>
              {label || (
                <>
                  {t('platform_all')}<span className="plong">{t('platform_all_long')}</span>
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
  const { t } = useTranslation();
  const label = t('nav_new_thread');
  return (
    <Link className="primary leadstart" aria-label={label} title={label} to={'/new-thread' + (params?.size ? '?' + params : '')}>
      <Plus size={18} />
      <span>{label}</span>
    </Link>
  );
}


type Section = typeof sections[number];

function DirectoryCard({ section, platform, counts }: {
  section: Section;
  platform: string;
  counts?: Record<string, number>;
}) {
  const { lang, t, tCategory, getTranslation } = useTranslation();
  const [open, setOpen] = useState(false);
  const boards = section.boards.filter(b => supportsPlatform(b, platform));
  const numbered = section.id === 'engines' || section.id === 'distribution';
  if (!boards.length) return null;
  const id = 'group-' + section.id;
  const sectionHeading = tCategory(section.id, section.title);
  return (
    <section className="forum-category" id={id} aria-labelledby={id + '-title'}>
      <h3 id={id + '-title'}>
        <Link className="category-link" to={bySection(section.id, platform)}>
          <Tile i={section.pixel} />
          <span>{sectionHeading}</span>
          <ChevronRight size={17} />
        </Link>
      </h3>
      <div className="board-cells" id={id + '-boards'}>
        {boards.slice(0, open ? undefined : 12).map(board => {
          const Icon = boardIcons[board.icon];
          const count = counts ? counts[board.id] ?? 0 : undefined;
          const boardLabel =
            lang !== 'en' ? getTranslation('catalog', `board:${board.id}:name`)?.text || board.name : board.name;
          return (
            <Link key={board.id} className="board-cell" to={byTopic(board.id, platform)}
              aria-label={boardLabel + (count == null ? '' : ', ' + count + (count === 1 ? ' thread' : ' threads'))}>
              <Icon size={17} color={board.tint} aria-hidden="true" />
              <span>{boardLabel}</span>
              {numbered && <small>{count ?? '–'}</small>}
            </Link>
          );
        })}
      </div>
      {boards.length > 12 && (
        <button className="more-boards" aria-expanded={open} aria-controls={id + '-boards'} onClick={() => setOpen(!open)}>
          {open ? <>{t('show_fewer')} <ChevronUp size={16} /></> : <>{t('show_more')} <ChevronDown size={16} /></>}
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
  const { lang, autoTranslate, t, tCategory, requestTranslations } = useTranslation();
  const [jump, setJump] = useState(false);

  useEffect(() => {
    if (lang === 'en' || !autoTranslate) return;
    const items: ClientTranslationItem[] = sections
      .flatMap((s) => s.boards.filter((b) => supportsPlatform(b, platform)))
      .map((b) => ({ entity_type: 'catalog', entity_id: `board:${b.id}:name` }));
    void requestTranslations(items, lang);
  }, [lang, autoTranslate, platform, requestTranslations]);

  return (
    <section className="directory-home universe" id="forums" aria-label={t('forums_heading')}>
      <div className="forum-heading">
        <h2>
          <button onClick={() => setJump(true)} aria-label={`${t('forums_heading')}. ${t('jump_to_category')}`}>
            <span>{t('forums_heading')}<em>.</em></span> <ChevronDown size={20} />
          </button>
        </h2>
        <NewThread params={new URLSearchParams(platform ? { platform } : {})} />
      </div>
      <PlatformBar value={platform} select={select} />
      <div className="forum-groups">
        {sections.map(section => <DirectoryCard key={section.id + platform} {...{ section, platform, counts }} />)}
      </div>
      <AdditionalForums />
      <button className="back-latest" onClick={() => window.scrollTo(0, 0)}>{t('back_to_latest')} <ArrowUp size={16} /></button>
      {jump && (
        <ForumDialog title={t('jump_to_category')} close={() => setJump(false)}>
          <div className="dialog-links">
            {sections.map(s => (
              <button key={s.id} onClick={() => {
                setJump(false);
                requestAnimationFrame(() => document.getElementById('group-' + s.id)?.scrollIntoView());
              }}>
                <Tile i={s.pixel} /> {tCategory(s.id, s.title)}
              </button>
            ))}
          </div>
        </ForumDialog>
      )}
    </section>
  );
}

function SectionBoard({ board, platform }: { board: BoardDefinition; platform: string }) {
  const { lang, getTranslation } = useTranslation();
  const Icon = boardIcons[board.icon];
  const heading =
    lang !== 'en'
      ? getTranslation('catalog', board.fullName ? `board:${board.id}:full` : `board:${board.id}:name`)?.text ||
        board.fullName ||
        board.name
      : board.fullName || board.name;
  return (
    <article className="section-board">
      <h2>
        <Link to={byTopic(board.id, platform)}>
          <Icon size={20} color={board.tint} /> {heading} <ChevronRight size={17} />
        </Link>
      </h2>
      <div className="topic-grid section-subjects">
        {board.topics
          .map((topic, idx) => ({ topic, idx }))
          .filter(({ topic }) => supportsPlatform(board, platform, topic))
          .map(({ topic, idx }) => {
            const topicLabel =
              lang !== 'en' ? getTranslation('catalog', `topic:${board.id}:${idx}`)?.text || topic : topic;
            return (
              <Link key={topic} to={byTopic(board.id, platform, topic)}>
                <TopicLabel topic={topic} label={topicLabel} />
                <ChevronRight size={14} aria-hidden="true" />
              </Link>
            );
          })}
      </div>
    </article>
  );
}

export function BoardsPage() {
  const { category } = useParams();
  const [params, setParams] = useSearchParams();
  const { lang, autoTranslate, t, tCategory, getTranslation, requestTranslations } = useTranslation();
  const platform = platforms.find(p => params.get('platform') === p) || '';
  const section = sections.find(s => s.id === category);

  useEffect(() => {
    if (!section || lang === 'en' || !autoTranslate) return;
    const items: ClientTranslationItem[] = [];
    if (section.description) items.push({ entity_type: 'catalog', entity_id: `cat:${section.id}:desc` });
    for (const board of section.boards.filter((b) => supportsPlatform(b, platform))) {
      items.push({ entity_type: 'catalog', entity_id: board.fullName ? `board:${board.id}:full` : `board:${board.id}:name` });
      board.topics.forEach((topic, idx) => {
        if (supportsPlatform(board, platform, topic)) {
          items.push({ entity_type: 'catalog', entity_id: `topic:${board.id}:${idx}` });
        }
      });
    }
    void requestTranslations(items, lang);
  }, [section, lang, autoTranslate, platform, requestTranslations]);

  usePageMeta({ title: (section?.title ?? 'Forums') + ' | Homebrewt.com', description: section?.description,
    canonicalPath: section ? bySection(section.id) : '/' });
  if (!section) return <Navigate replace to={forumsPath(platform)} />;
  const heading = tCategory(section.id, section.title);
  const desc = lang !== 'en' ? getTranslation('catalog', `cat:${section.id}:desc`)?.text || section.description : section.description;
  return (
    <div className="brew">
      <div className="inset universe category-directory">
        <Link className="btnlink returnlink" to={forumsPath(platform, section.id)}><ArrowLeft size={17} /> {t('nav_forums')}</Link>
        <h1>{heading}<em>.</em></h1>
        <p>{desc}</p>
        <PlatformBar value={platform} select={p => setParams(p ? { platform: p } : {}, { replace: true })} />
        <div className="category-list">
          {section.boards.filter(b => supportsPlatform(b, platform)).map(board => (
            <SectionBoard key={board.id} board={board} platform={platform} />
          ))}
        </div>
        <Link className="btnlink returnlink" to={forumsPath(platform, section.id)}><ArrowLeft size={17} /> {t('nav_forums')}</Link>
      </div>
    </div>
  );
}
