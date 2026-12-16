import React, { useCallback, useEffect, useRef, useState } from 'react';
import { StarterGuide } from '../components/StarterGuide';
import { guideSlug, guideTitle } from '../../shared/discussions';
import { topicFor, sections, bySection, byTopic, channels, platforms, hubURL } from '../lib/directory';
import { markSeen } from '../lib/useDiscussions';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  ArrowUpCircle,
  Award,
  Bell,
  BellOff,
  Bookmark,
  Reply,
  CheckCircle2,
  ChevronRight,
  Code2,
  Edit3,
  ExternalLink,
  Film,
  Flag,
  Flame,
  Gamepad2,
  GitBranch,
  History,
  Image as ImageIcon,
  Languages,
  Layers,
  Loader2,
  Lock,
  Mail,
  Maximize2,
  MessageSquare,
  Pin,
  Play,
  Quote,
  Send,
  Shield,
  Sparkles,
  ThumbsUp,
  Trophy,
  Unlock,
} from 'lucide-react';
import { apiFetch, formatJoinDate, formatNumber, getEmbedUrl, timeAgo } from '../lib/api';
import { usePageMeta } from '../lib/usePageMeta';
import { SITE_NAME } from '../../shared/seo-content';
import { useAuth } from '../context/AuthContext';
import { useTranslation, type ClientTranslationItem } from '../context/TranslationContext';
import { isLikelyDifferentLanguage } from '../../shared/languages';
import { PostTranslationStrip } from '../components/LanguageSelector';
import { RolePill, UserAvatar, UsernameLink } from '../components/UserBadge';
import { RichContent } from '../components/RichContent';
import { BeforeAfterSlider } from '../components/BeforeAfterSlider';
import { BlueprintCard } from '../components/BlueprintCard';
import { MediaLightbox } from '../components/MediaLightbox';
import { MediaUploader, type PendingMediaAttachment } from '../components/MediaUploader';
import type { MediaItem, PlaytestReport, PollData, PostItem, ReactionType } from '../../shared/types';

const REACTION_META: { type: ReactionType; emoji: string; label: string }[] = [
  { type: 'like', emoji: '👍', label: 'Like' },
  { type: 'helpful', emoji: '🧠', label: 'Helpful' },
  { type: 'fire', emoji: '🔥', label: 'Insane' },
  { type: 'mindblown', emoji: '🤯', label: 'Mindblown' },
  { type: 'code', emoji: '💻', label: 'Clean Code' },
  { type: 'shipit', emoji: '🚀', label: 'Ship It' },
];

export function ThreadDetailPage() {
  const { slug } = useParams();
  const location=useLocation();
  const navigate=useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { user, openAuthModal, quotes, toggleQuote, clearQuotes, toast } = useAuth();
  const {
    lang,
    langMeta,
    autoTranslate,
    t,
    tCategory,
    getTranslation,
    isPending,
    isShowingOriginal,
    toggleOriginal,
    requestTranslations,
    translateSingle,
  } = useTranslation();

  const page = Number(searchParams.get('page') || 1);
  const opOnly = searchParams.get('op_only') === '1';

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');

  usePageMeta({
    title: data?.thread?.title ? `${data.thread.title} — ${SITE_NAME}` : `Discussion — ${SITE_NAME}`,
    description: data?.posts?.[0]?.content
      ? String(data.posts[0].content).replace(/[#*`[\]]/g, '').slice(0, 160)
      : undefined,
    canonicalPath: data?.thread?.slug
      ? page > 1
        ? `/t/${data.thread.slug}?page=${page}`
        : `/t/${data.thread.slug}`
      : undefined,
  });

  // Lightbox state across ALL thread media
  const [lightboxIdx, setLightboxIdx] = useState<number | null>(null);
  const [focusedPostIdx, setFocusedPostIdx] = useState(0);

  // Quick Reply state
  const replyBoxRef = useRef<HTMLTextAreaElement>(null);
  const [replyContent, setReplyContent] = useState('');
  const [replyMedia, setReplyMedia] = useState<PendingMediaAttachment[]>([]);
  const [showReplyMedia, setShowReplyMedia] = useState(false);
  const [showReplyBlueprint, setShowReplyBlueprint] = useState(false);
  const [bpTitle, setBpTitle] = useState('');
  const [bpTool, setBpTool] = useState('ComfyUI / Flux.1');
  const [bpPrompt, setBpPrompt] = useState('');
  const [isOpUpdate, setIsOpUpdate] = useState(false);
  const [newProgressPct, setNewProgressPct] = useState<string>('');
  const [postingReply, setPostingReply] = useState(false);

  // Modals: Edit Post, Rep Post, Report Post, Edit History, Playtest Form
  const [editingPost, setEditingPost] = useState<PostItem | null>(null);
  const [editText, setEditText] = useState('');
  const [editReason, setEditReason] = useState('');
  const [repTarget, setRepTarget] = useState<PostItem | null>(null);
  const [repComment, setRepComment] = useState('');
  const [repDir, setRepDir] = useState<'up' | 'down'>('up');
  const [reportTarget, setReportTarget] = useState<PostItem | null>(null);
  const [reportReason, setReportReason] = useState('');
  const [historyEdits, setHistoryEdits] = useState<any[] | null>(null);

  // Playtest Form
  const [showPlaytestForm, setShowPlaytestForm] = useState(false);
  const [ptPlatform, setPtPlatform] = useState('Windows 11 • RTX 4070');
  const [ptFps, setPtFps] = useState('90');
  const [ptControls, setPtControls] = useState(5);
  const [ptAi, setPtAi] = useState(5);
  const [ptVisuals, setPtVisuals] = useState(5);
  const [ptFun, setPtFun] = useState(5);
  const [ptSummary, setPtSummary] = useState('');
  const [ptBugs, setPtBugs] = useState('');

  const loadThread = useCallback(async () => {
    try {
      const res = await apiFetch(
        `/api/threads/${slug}?page=${page}${opOnly ? '&op_only=1' : ''}`,
      );
      setData(res);
      if (res.thread?.public_page) window.dispatchEvent(new CustomEvent('hb-public-page', { detail: '/t/' + slug }));
      setErrorMsg('');
      if (res.thread?.progress_pct !== null && res.thread?.progress_pct !== undefined) {
        setNewProgressPct(String(res.thread.progress_pct));
      }
    } catch (e: any) {
      setErrorMsg(e.message || 'Could not load thread.');
    } finally {
      setLoading(false);
    }
  }, [slug, page, opOnly]);

  useEffect(() => {
    setLoading(true);
    loadThread();
  }, [loadThread, user?.id]);

  // Batch-translate thread title, all visible posts, and poll in ONE fast Gemini call when Auto-Translate is active
  useEffect(() => {
    if (lang === 'en' || !autoTranslate || !data?.thread) return;
    const items: ClientTranslationItem[] = [
      { entity_type: 'thread_title', entity_id: String(data.thread.id) },
    ];
    for (const p of (data.posts || []) as PostItem[]) {
      items.push({ entity_type: 'post', entity_id: String(p.id) });
    }
    if (data.poll) {
      items.push({ entity_type: 'poll_question', entity_id: String(data.poll.id) });
      for (const opt of data.poll.options || []) {
        items.push({ entity_type: 'poll_option', entity_id: String(opt.id) });
      }
    }
    void requestTranslations(items, lang);
  }, [lang, autoTranslate, data, requestTranslations]);

  useEffect(()=>{
    if(!data?.thread||loading)return;
    markSeen(data.thread,user?.id);
    if(!location.hash)return;
    const frame=requestAnimationFrame(()=>{
      if(location.hash==='#reply'){
        const reply=replyBoxRef.current??document.getElementById('thread-reply');
        reply?.scrollIntoView({block:'center'});
        replyBoxRef.current?.focus({preventScroll:true});
      }else if(/^#post-\d+$/.test(location.hash)){
        document.getElementById(location.hash.slice(1))?.scrollIntoView({block:'start'});
      }
    });
    return ()=>cancelAnimationFrame(frame);
  },[loading,location.hash,data?.thread?.slug,user?.id]);

  // Power-user keyboard shortcuts: M = Open Media Lightbox, J/K = next/prev post, R = jump to Quick Reply
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        lightboxIdx !== null ||
        document.activeElement?.tagName === 'INPUT' ||
        document.activeElement?.tagName === 'TEXTAREA' ||
        document.activeElement?.tagName === 'SELECT'
      ) {
        return;
      }
      const posts: PostItem[] = data?.posts || [];
      const media: MediaItem[] = data?.all_media || [];
      if (e.key.toLowerCase() === 'm' && media.length > 0) {
        e.preventDefault();
        setLightboxIdx(0);
      } else if (e.key.toLowerCase() === 'j' && posts.length > 0) {
        const next = Math.min(posts.length - 1, focusedPostIdx + 1);
        setFocusedPostIdx(next);
        document.getElementById(`post-${posts[next].post_number}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (e.key.toLowerCase() === 'k' && posts.length > 0) {
        const prev = Math.max(0, focusedPostIdx - 1);
        setFocusedPostIdx(prev);
        document.getElementById(`post-${posts[prev].post_number}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      } else if (e.key.toLowerCase() === 'r') {
        e.preventDefault();
        replyBoxRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [data, focusedPostIdx, lightboxIdx]);

  if (loading) {
    return <div className="h-[520px] rounded-xl bg-[#17171a] border border-[#2a2d38] animate-pulse" />;
  }

  if (errorMsg || !data) {
    return (
      <div className="max-w-xl mx-auto my-12 hb-card p-8 text-center space-y-3">
        <Lock className="w-10 h-10 text-amber-400 mx-auto" />
        <h1 className="text-lg font-bold text-white">{errorMsg || 'Thread unavailable'}</h1>
        <Link to="/" className="inline-block text-xs font-bold text-[#c2f538] hover:underline">
          ← Return to Homebrewt Forums
        </Link>
      </div>
    );
  }

  const { thread, posts, all_media, poll, playtests, pagination, prefixes, forums_list } = data as {
    thread: any;
    posts: PostItem[];
    all_media: MediaItem[];
    poll: PollData | null;
    playtests: PlaytestReport[];
    pagination: { page: number; total_pages: number; total: number };
    prefixes: any[];
    forums_list: any[];
  };

  const topic=topicFor(thread);
  const starter=thread.slug===guideSlug;
  const isOp = user && Number(user.id) === Number(thread.user_id);
  const isStaff = Boolean(user?.role_meta.isStaff);

  const rawThreadTitle = starter ? guideTitle : String(thread.title || '');
  const titleTranslation = getTranslation('thread_title', thread.id);
  const titleShowOriginal = isShowingOriginal('thread_title', thread.id);
  const titleTranslated = Boolean(titleTranslation && !titleTranslation.same_language);
  const displayThreadTitle =
    titleTranslated && !titleShowOriginal ? titleTranslation!.text : rawThreadTitle;
  const titleTranslating = isPending('thread_title', thread.id);
  const showThreadTranslateBtn =
    lang !== 'en' || isLikelyDifferentLanguage(rawThreadTitle, lang) || titleTranslated;

  const translateEntireThread = async () => {
    if (titleTranslated) {
      toggleOriginal('thread_title', thread.id);
      return;
    }
    await translateSingle('thread_title', thread.id);
    const items: ClientTranslationItem[] = posts.map((p) => ({
      entity_type: 'post',
      entity_id: String(p.id),
    }));
    if (poll) {
      items.push({ entity_type: 'poll_question', entity_id: String(poll.id) });
      for (const opt of poll.options) {
        items.push({ entity_type: 'poll_option', entity_id: String(opt.id) });
      }
    }
    if (items.length) await requestTranslations(items, lang);
  };

  const openMediaById = (mediaId: number) => {
    const idx = all_media.findIndex((m) => m.id === mediaId);
    setLightboxIdx(idx >= 0 ? idx : 0);
  };

  const jumpToPost = (postNumber: number) => {
    const el = document.getElementById(`post-${postNumber}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } else {
      const targetPage = Math.ceil(postNumber / 15);
      const next = new URLSearchParams(searchParams);
      next.set('page', String(targetPage));
      setSearchParams(next);
    }
  };

  const handleReact = async (post: PostItem, type: ReactionType) => {
    if (!user) return openAuthModal('login');
    try {
      const res = await apiFetch(`/api/posts/${post.id}/react`, {
        method: 'POST',
        body: JSON.stringify({ reaction_type: type }),
      });
      setData((prev: any) => ({
        ...prev,
        posts: prev.posts.map((p: PostItem) =>
          p.id === post.id ? { ...p, reactions: res.reactions, my_reaction: res.my_reaction } : p,
        ),
      }));
    } catch (e: any) {
      toast(e.message, 'error');
    }
  };

  const handleBookmark = async (post: PostItem) => {
    if (!user) return openAuthModal('login');
    try {
      const res = await apiFetch(`/api/posts/${post.id}/bookmark`, { method: 'POST', body: JSON.stringify({}) });
      setData((prev: any) => ({
        ...prev,
        posts: prev.posts.map((p: PostItem) => (p.id === post.id ? { ...p, is_bookmarked: res.bookmarked } : p)),
      }));
      toast(res.bookmarked ? `Bookmarked Post #${post.post_number}` : 'Removed bookmark', 'success');
    } catch (e: any) {
      toast(e.message, 'error');
    }
  };

  const handleSolution = async (post: PostItem) => {
    try {
      await apiFetch(`/api/posts/${post.id}/solution`, { method: 'POST' });
      toast('Updated Accepted Solution!', 'success');
      await loadThread();
    } catch (e: any) {
      toast(e.message, 'error');
    }
  };

  const handleWatch = async () => {
    if (!user) return openAuthModal('login');
    const res = await apiFetch(`/api/threads/${thread.id}/watch`, { method: 'POST' });
    setData((prev: any) => ({ ...prev, thread: { ...prev.thread, is_watched: res.watched } }));
    toast(res.watched ? 'Watching thread — you will get reply alerts!' : 'Unwatched thread', 'info');
  };

  const handleBump = async () => {
    try {
      const res = await apiFetch(`/api/threads/${thread.id}/bump`, { method: 'POST' });
      toast(res.message, 'success');
    } catch (e: any) {
      toast(e.message, 'error');
    }
  };

  const handleModerate = async (patch: Record<string, any>) => {
    try {
      await apiFetch(`/api/threads/${thread.id}/moderate`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      toast('Thread updated', 'success');
      await loadThread();
    } catch (e: any) {
      toast(e.message, 'error');
    }
  };

  const handleVotePoll = async (optionId: number) => {
    if (!user) return openAuthModal('login');
    try {
      const res = await apiFetch(`/api/threads/${thread.id}/poll/vote`, {
        method: 'POST',
        body: JSON.stringify({ option_id: optionId }),
      });
      setData((prev: any) => ({ ...prev, poll: res.poll }));
      toast('Poll vote recorded!', 'success');
    } catch (e: any) {
      toast(e.message, 'error');
    }
  };

  const insertFormat = (before: string, after = '') => {
    const el = replyBoxRef.current;
    if (!el) return;
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const sel = replyContent.slice(start, end) || 'text';
    setReplyContent(replyContent.slice(0, start) + before + sel + after + replyContent.slice(end));
    el.focus();
  };

  const insertMultiQuotes = () => {
    const block = quotes
      .map(
        (q) =>
          `[QUOTE=${q.authorUsername};post=${q.postNumber}]\n${q.content.slice(0, 320)}\n[/QUOTE]\n\n`,
      )
      .join('');
    setReplyContent((prev) => block + prev);
    clearQuotes();
    replyBoxRef.current?.focus();
  };

  const handlePostReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return openAuthModal('login');
    if (replyContent.trim().length < 2) return;
    setPostingReply(true);
    try {
      await apiFetch(`/api/threads/${thread.id}/posts`, {
        method: 'POST',
        body: JSON.stringify({
          content: replyContent,
          is_op_update: isOpUpdate,
          progress_pct: isOp && thread.progress_pct !== null && newProgressPct !== '' ? Number(newProgressPct) : undefined,
          media: replyMedia,
          blueprint:
            showReplyBlueprint && bpTitle.trim() && bpPrompt.trim()
              ? { title: bpTitle, tool_name: bpTool, category: 'workflow', prompt_text: bpPrompt }
              : undefined,
        }),
      });
      setReplyContent('');
      setReplyMedia([]);
      setShowReplyMedia(false);
      setShowReplyBlueprint(false);
      setBpTitle('');
      setBpPrompt('');
      toast('Reply posted!', 'success');
      await loadThread();
    } catch (err: any) {
      toast(err.message || 'Failed to post reply', 'error');
    } finally {
      setPostingReply(false);
    }
  };

  const submitPlaytest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return openAuthModal('login');
    try {
      const res = await apiFetch(`/api/threads/${thread.id}/playtests`, {
        method: 'POST',
        body: JSON.stringify({
          platform: ptPlatform,
          fps_avg: Number(ptFps) || null,
          controls_score: ptControls,
          ai_behavior_score: ptAi,
          visuals_score: ptVisuals,
          fun_score: ptFun,
          summary: ptSummary,
          bugs_found: ptBugs,
        }),
      });
      setData((prev: any) => ({ ...prev, playtests: res.playtests }));
      setShowPlaytestForm(false);
      setPtSummary('');
      setPtBugs('');
      toast('Playtest Scorecard submitted!', 'success');
    } catch (err: any) {
      toast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-4 live-thread">
      {location.state?.from&&<button className="backlink" onClick={()=>navigate(-1)}>← Back to {location.state.from}</button>}
      {/* Breadcrumbs */}
      <div className="flex items-center gap-1.5 text-xs text-slate-400 flex-wrap">
        <Link to="/#forums" className="hover:text-[#c2f538]">{t('nav_forums')}</Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <Link to={topic ? bySection(topic.section) : '/#forums'}>
          {topic ? tCategory(sections[topic.group].id, sections[topic.group].title) : thread.category_name}
        </Link>
        <ChevronRight className="w-3.5 h-3.5" />
        <Link to={topic?byTopic(topic.id):`/f/${thread.forum_slug}`} className="hover:text-[#c2f538]">
          {lang !== 'en' && topic
            ? getTranslation('catalog', `board:${topic.id}:name`)?.text || topic.name
            : topic?.name ?? thread.forum_name}
        </Link>
        {topic && topic.topics.includes(thread.tags[1]) && (
          <Link to={byTopic(topic.id, '', thread.tags[1])} className="hover:text-[#c2f538]">› {thread.tags[1]}</Link>
        )}
      </div>

      {/* Thread Header Card */}
      <div className="thread-top hb-card p-5 space-y-3">
        <div className="flex flex-wrap items-center gap-2">
          {(thread.is_pinned||starter) && (
            <span className="inline-flex items-center gap-1 rounded bg-[#c2f538]/15 border border-[#c2f538]/40 px-2 py-0.5 text-[10px] font-black uppercase text-[#c2f538]">
              <Pin className="w-3 h-3" /> Sticky thread
            </span>
          )}
          {thread.is_locked && (
            <span className="inline-flex items-center gap-1 rounded bg-rose-500/15 border border-rose-500/40 px-2 py-0.5 text-[10px] font-black uppercase text-rose-300">
              <Lock className="w-3 h-3" /> Locked
            </span>
          )}
          {thread.is_solved && (
            <span className="inline-flex items-center gap-1 rounded bg-emerald-500/20 border border-emerald-400/50 px-2 py-0.5 text-[10px] font-black uppercase text-emerald-300">
              <CheckCircle2 className="w-3 h-3" /> Solved
            </span>
          )}
          {thread.prefix && !starter && (
            <span
              className="rounded px-2 py-0.5 text-[11px] font-black uppercase tracking-wider"
              style={{ color: thread.prefix.color, backgroundColor: thread.prefix.bg_color }}
            >
              {thread.prefix.name}
            </span>
          )}
          {thread.bounty_points > 0 && (
            <span className="inline-flex items-center gap-1 rounded bg-amber-500/20 border border-amber-400/50 px-2 py-0.5 text-[11px] font-black text-amber-300">
              <Trophy className="w-3.5 h-3.5" /> {thread.bounty_points} Bounty Points
            </span>
          )}
        </div>

        <h1 className="text-xl sm:text-2xl font-black text-white leading-snug">
          {displayThreadTitle}
          {titleTranslated && !titleShowOriginal && (
            <span className="ml-2 inline-flex items-center gap-1 rounded bg-[#c2f538]/15 border border-[#c2f538]/35 px-1.5 py-0.5 text-[10px] font-bold text-[#d8ff72] align-middle">
              <Languages className="w-3 h-3" /> {langMeta.shortCode}
            </span>
          )}
        </h1>

        <div className="thread-info">
          {posts[0]?.post_number===1&&<Link to={'/u/'+posts[0].author.username}>{posts[0].author.username}</Link>}
          <span>{thread.reply_count} {thread.reply_count===1?'reply':'replies'}</span>
          <span>{formatNumber(thread.view_count)} {thread.view_count===1?'view':'views'}</span>
        </div>
        {!starter&&<>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {thread.engine && (
            <span className="rounded-md border border-[#34394b] bg-[#1e212b] px-2.5 py-1 font-bold text-white">
              Engine: {thread.engine}
            </span>
          )}
          {platforms.filter(p=>thread.tags?.includes(p)).map(p=><Link className="chip-link" to={hubURL('all',p)} key={p}>{p}</Link>)}
          {channels.filter(c=>c.type==='outlets'&&thread.tags?.includes(c.name)).map(c=><Link className="chip-link" key={c.id} to={hubURL(c.id)}>{c.label}</Link>)}
          {thread.ai_stack?.map((s: string) => (
            <span
              key={s}
              className="rounded-md border border-[#c2f538]/25 bg-[#c2f538]/10 px-2 py-0.5 text-[11px] font-semibold text-[#d9ff70]"
            >
              {s}
            </span>
          ))}
          {thread.build_url && (
            <a
              href={thread.build_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 border border-emerald-400/40 px-2.5 py-1 font-bold text-emerald-300 hover:bg-emerald-500/25"
            >
              <Gamepad2 className="w-3.5 h-3.5" /> Play Build <ExternalLink className="w-3 h-3" />
            </a>
          )}
          {thread.repo_url && (
            <a
              href={thread.repo_url}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 rounded-md bg-[#222531] border border-[#363b4d] px-2.5 py-1 font-bold text-slate-200 hover:border-white/40"
            >
              <GitBranch className="w-3.5 h-3.5" /> Repo / Files <ExternalLink className="w-3 h-3" />
            </a>
          )}
        </div>

        {thread.progress_pct !== null && (
          <div className="rounded-lg border border-[#2d3240] bg-[#12141a] p-3">
            <div className="flex items-center justify-between text-xs mb-1.5">
              <span className="font-bold text-slate-200 flex items-center gap-1.5">
                <Flame className="w-4 h-4 text-[#c2f538]" /> Journey / Devlog Completion Milestone
              </span>
              <span className="font-black text-[#c2f538]">{thread.progress_pct}%</span>
            </div>
            <div className="h-2.5 rounded-full bg-[#1e212b] overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-[#9ed818] to-[#ccff4a] transition-all"
                style={{ width: `${thread.progress_pct}%` }}
              />
            </div>
          </div>
        )}

        </>}
        {/* Thread Power Actions Bar */}
        <div className="reader-actions flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[#282c38]">
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={handleWatch}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                thread.is_watched
                  ? 'border-[#c2f538]/50 bg-[#c2f538]/15 text-[#c2f538]'
                  : 'border-[#333848] bg-[#1d2029] text-slate-200 hover:border-[#c2f538]/40'
              }`}
            >
              {thread.is_watched ? <BellOff className="w-3.5 h-3.5" /> : <Bell className="w-3.5 h-3.5" />}
              {thread.is_watched ? t('watching') : t('watch')}
            </button>

            <button
              onClick={() => {
                const next = new URLSearchParams(searchParams);
                if (opOnly) next.delete('op_only');
                else next.set('op_only', '1');
                next.delete('page');
                setSearchParams(next);
              }}
              className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                opOnly
                  ? 'border-sky-400 bg-sky-500/20 text-sky-300'
                  : 'border-[#333848] bg-[#1d2029] text-slate-200 hover:border-sky-400/50'
              }`}
              title="Read only OP's devlog milestones without scrolling through chatter"
            >
              <Sparkles className="w-3.5 h-3.5" />
              {opOnly ? t('show_all') : thread.thread_type==='devlog' ? t('devlog_only') : t('author_only')}
            </button>

            {showThreadTranslateBtn && (
              <button
                type="button"
                disabled={titleTranslating}
                onClick={translateEntireThread}
                className={`inline-flex items-center gap-1.5 rounded-md border px-3 py-1.5 text-xs font-bold cursor-pointer ${
                  titleTranslated && !titleShowOriginal
                    ? 'border-[#c2f538]/50 bg-[#c2f538]/15 text-[#c2f538]'
                    : 'border-[#333848] bg-[#1d2029] text-slate-200 hover:border-[#c2f538]/50'
                }`}
              >
                {titleTranslating ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Languages className="w-3.5 h-3.5" />
                )}
                {titleTranslating
                  ? t('translating')
                  : titleTranslated
                    ? titleShowOriginal
                      ? t('show_translation')
                      : t('show_original')
                    : t('translate_thread')}
              </button>
            )}

            {posts[0]?.post_number===1&&<button type="button" aria-label={posts[0].is_bookmarked?'Remove bookmark':'Bookmark thread'} onClick={()=>handleBookmark(posts[0])} className="rounded-md border border-[#333848] bg-[#1d2029]">
             <Bookmark size={16} className={posts[0].is_bookmarked?'text-lime-300 fill-current':''}/>
            </button>}
            {all_media.length > 0 && (
              <button
                onClick={() => setLightboxIdx(0)}
                className="inline-flex items-center gap-1.5 rounded-md bg-[#c2f538] px-3 py-1.5 text-xs font-black text-[#141518] hover:bg-[#d2ff57] cursor-pointer"
              >
                <Film className="w-3.5 h-3.5" /> Media ({all_media.length})
              </button>
            )}

            {(isOp || isStaff) && (user?.role_meta.canBumpThread || isStaff) && (
              <button
                onClick={handleBump}
                className="inline-flex items-center gap-1.5 rounded-md border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs font-bold text-sky-300 hover:bg-sky-500/20 cursor-pointer"
              >
                <ArrowUpCircle className="w-3.5 h-3.5" /> Bump Thread
              </button>
            )}
          </div>

          {!thread.is_locked&&<button className="reply-link" onClick={()=>{
            if(!user)return openAuthModal('login');
            replyBoxRef.current?.scrollIntoView({block:'center'});
            replyBoxRef.current?.focus({preventScroll:true});
          }}><Reply size={17}/>{t('reply')}</button>}
        </div>

        {/* Staff Moderation Strip */}
        {isStaff && (
          <div className="flex flex-wrap items-center gap-2 pt-2.5 border-t border-rose-500/20 text-xs">
            <span className="font-bold text-rose-300 inline-flex items-center gap-1">
              <Shield className="w-3.5 h-3.5" /> Mod Tools:
            </span>
            <button
              onClick={() => handleModerate({ is_pinned: !thread.is_pinned })}
              className="rounded border border-[#353a4c] bg-[#1b1e28] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-[#c2f538] cursor-pointer"
            >
              {thread.is_pinned ? 'Unpin' : 'Pin'}
            </button>
            <button
              onClick={() => handleModerate({ is_locked: !thread.is_locked })}
              className="rounded border border-[#353a4c] bg-[#1b1e28] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-rose-400 cursor-pointer inline-flex items-center gap-1"
            >
              {thread.is_locked ? <Unlock className="w-3 h-3" /> : <Lock className="w-3 h-3" />}
              {thread.is_locked ? 'Unlock' : 'Lock'}
            </button>
            <button
              onClick={() => handleModerate({ is_featured: !thread.is_featured })}
              className="rounded border border-[#353a4c] bg-[#1b1e28] px-2.5 py-1 text-[11px] font-semibold text-slate-200 hover:border-[#c2f538] cursor-pointer"
            >
              {thread.is_featured ? 'Unfeature' : 'Feature on Home'}
            </button>
            <select
              value={thread.prefix?.id || ''}
              onChange={(e) => handleModerate({ prefix_id: e.target.value ? Number(e.target.value) : null })}
              className="rounded border border-[#353a4c] bg-[#12141a] px-2 py-1 text-[11px] text-slate-200"
            >
              <option value="">Change Prefix...</option>
              {prefixes.map((p) => (
                <option key={p.id} value={p.id}>{p.name}</option>
              ))}
            </select>
            <select
              value={thread.forum_id}
              onChange={(e) => handleModerate({ forum_id: Number(e.target.value) })}
              className="rounded border border-[#353a4c] bg-[#12141a] px-2 py-1 text-[11px] text-slate-200"
            >
              {forums_list.map((f) => (
                <option key={f.id} value={f.id}>Move → {f.name}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {/* THREAD MEDIA NAVIGATOR RAIL — Easy Maneuvering Across ALL Pics & Videos! */}
      {all_media.length > 0 && (
        <div className="hb-card p-3.5 border-[#c2f538]/30 bg-[#15171c]">
          <div className="flex items-center justify-between mb-2.5">
            <div className="text-xs font-extrabold uppercase tracking-wider text-white flex items-center gap-2">
              <Film className="w-4 h-4 text-[#c2f538]" />
              Thread Media Navigator ({all_media.length} {all_media.length === 1 ? 'item' : 'items'} across all pages)
            </div>
            <button
              onClick={() => setLightboxIdx(0)}
              className="text-xs font-bold text-[#c2f538] hover:underline inline-flex items-center gap-1 cursor-pointer"
            >
              <Maximize2 className="w-3.5 h-3.5" /> Open Fullscreen Lightbox
            </button>
          </div>
          <div className="flex gap-2.5 overflow-x-auto pb-1">
            {all_media.map((m, idx) => {
              const thumb = m.thumbnail_url || (m.media_type === 'before_after' ? m.secondary_url || m.url : m.url);
              return (
                <button
                  key={m.id}
                  onClick={() => setLightboxIdx(idx)}
                  className="group relative w-44 shrink-0 rounded-lg overflow-hidden border border-[#2f3444] hover:border-[#c2f538] bg-black text-left cursor-pointer transition-all"
                >
                  <div className="aspect-video w-full overflow-hidden relative">
                    <img
                      src={thumb}
                      alt={m.title || ''}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent" />
                    <span className="absolute top-1.5 left-1.5 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-bold text-[#c2f538] inline-flex items-center gap-1">
                      {m.media_type === 'video' || m.media_type === 'embed' ? (
                        <>
                          <Play className="w-2.5 h-2.5 fill-current" /> VIDEO
                        </>
                      ) : m.media_type === 'before_after' ? (
                        <>
                          <Layers className="w-2.5 h-2.5" /> COMPARE
                        </>
                      ) : (
                        <>
                          <ImageIcon className="w-2.5 h-2.5" /> IMG
                        </>
                      )}
                    </span>
                    <span className="absolute top-1.5 right-1.5 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-bold text-slate-200">
                      Post #{m.post_number}
                    </span>
                  </div>
                  <div className="p-2 bg-[#1a1c24]">
                    <div className="text-[11px] font-semibold text-white truncate">{m.title || 'Media Item'}</div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Thread Poll Widget */}
      {poll && (
        <div className="hb-card p-4 border-sky-500/30 bg-[#161922] space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-black text-white flex items-center gap-2">
              📊 Poll: {(!titleShowOriginal && getTranslation('poll_question', poll.id)?.text) || poll.question}
            </h3>
            <span className="text-xs text-slate-400">{poll.total_votes} votes</span>
          </div>
          <div className="space-y-2">
            {poll.options.map((opt) => {
              const voted = poll.user_votes.includes(opt.id);
              return (
                <button
                  key={opt.id}
                  onClick={() => handleVotePoll(opt.id)}
                  className={`w-full text-left rounded-lg border p-2.5 relative overflow-hidden cursor-pointer transition-colors ${
                    voted
                      ? 'border-[#c2f538] bg-[#c2f538]/10'
                      : 'border-[#2d3242] bg-[#12141c] hover:border-slate-500'
                  }`}
                >
                  <div
                    className="absolute inset-y-0 left-0 bg-[#c2f538]/15 transition-all duration-300"
                    style={{ width: `${opt.pct}%` }}
                  />
                  <div className="relative flex items-center justify-between text-xs">
                    <span className="font-semibold text-white flex items-center gap-1.5">
                      {voted && <CheckCircle2 className="w-3.5 h-3.5 text-[#c2f538]" />}
                      {(!titleShowOriginal && getTranslation('poll_option', opt.id)?.text) || opt.label}
                    </span>
                    <span className="font-mono font-bold text-slate-300">
                      {opt.pct}% ({opt.votes})
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Playtest Lab Scorecards Panel */}
      {(thread.thread_type === 'playtest' || playtests.length > 0) && (
        <div className="hb-card p-4 border-emerald-500/30 bg-[#141a18] space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="text-sm font-black text-emerald-300 flex items-center gap-2">
              <Gamepad2 className="w-4 h-4" /> Community Playtest Lab Scorecards ({playtests.length})
            </h3>
            <button
              onClick={() => {
                if (!user) return openAuthModal('login');
                setShowPlaytestForm((v) => !v);
              }}
              className="rounded-md bg-emerald-400 px-3 py-1.5 text-xs font-black text-[#121614] hover:bg-emerald-300 cursor-pointer"
            >
              {showPlaytestForm ? 'Cancel' : '+ Submit Playtest Report'}
            </button>
          </div>

          {showPlaytestForm && (
            <form onSubmit={submitPlaytest} className="rounded-lg border border-emerald-500/30 bg-[#101514] p-3.5 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <input
                  required
                  value={ptPlatform}
                  onChange={(e) => setPtPlatform(e.target.value)}
                  placeholder="Hardware / OS (e.g. Win 11 • RTX 4070)"
                  className="rounded-md border border-[#2f3a36] bg-[#151c19] px-3 py-1.5 text-xs text-white"
                />
                <input
                  type="number"
                  value={ptFps}
                  onChange={(e) => setPtFps(e.target.value)}
                  placeholder="Avg FPS"
                  className="rounded-md border border-[#2f3a36] bg-[#151c19] px-3 py-1.5 text-xs text-white"
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                {[
                  ['Controls', ptControls, setPtControls],
                  ['AI Behavior', ptAi, setPtAi],
                  ['Visuals', ptVisuals, setPtVisuals],
                  ['Fun Factor', ptFun, setPtFun],
                ].map(([lbl, val, setter]: any) => (
                  <label key={lbl} className="rounded border border-[#2a3531] bg-[#151c19] p-2">
                    <div className="text-[11px] text-slate-400">{lbl}: <strong className="text-[#c2f538]">{val}/5</strong></div>
                    <input
                      type="range"
                      min={1}
                      max={5}
                      value={val}
                      onChange={(e) => setter(Number(e.target.value))}
                      className="w-full accent-[#c2f538]"
                    />
                  </label>
                ))}
              </div>
              <textarea
                required
                rows={2}
                value={ptSummary}
                onChange={(e) => setPtSummary(e.target.value)}
                placeholder="Overall gameplay & AI feel impressions..."
                className="w-full rounded-md border border-[#2f3a36] bg-[#151c19] p-2.5 text-xs text-white"
              />
              <input
                value={ptBugs}
                onChange={(e) => setPtBugs(e.target.value)}
                placeholder="Bugs / latency spikes observed (optional)"
                className="w-full rounded-md border border-[#2f3a36] bg-[#151c19] px-3 py-1.5 text-xs text-white"
              />
              <button
                type="submit"
                className="rounded-md bg-[#c2f538] px-4 py-1.5 text-xs font-black text-[#141518] cursor-pointer"
              >
                Publish Playtest Scorecard
              </button>
            </form>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {playtests.map((pt) => (
              <div key={pt.id} className="rounded-lg border border-emerald-500/20 bg-[#111514] p-3 text-xs space-y-2">
                <div className="flex items-center justify-between">
                  <UsernameLink username={pt.author_username} role={pt.author_role} />
                  <span className="font-mono text-[11px] text-emerald-300">
                    {pt.platform} {pt.fps_avg ? `• ${pt.fps_avg} FPS` : ''}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1 text-center text-[10px]">
                  <div className="rounded bg-[#1a221f] py-1">Controls <strong className="text-white">{pt.controls_score}/5</strong></div>
                  <div className="rounded bg-[#1a221f] py-1">AI NPC <strong className="text-[#c2f538]">{pt.ai_behavior_score}/5</strong></div>
                  <div className="rounded bg-[#1a221f] py-1">Visuals <strong className="text-white">{pt.visuals_score}/5</strong></div>
                  <div className="rounded bg-[#1a221f] py-1">Fun <strong className="text-emerald-300">{pt.fun_score}/5</strong></div>
                </div>
                <p className="text-slate-200 leading-relaxed">{pt.summary}</p>
                {pt.bugs_found && <p className="text-rose-300/90 text-[11px]">🐛 Bugs: {pt.bugs_found}</p>}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* POSTS LIST — Classic BHW / XenForo Left Postbit + Right Body Layout! */}
      <div className="space-y-4">
        {posts.map((post) => {
          const isPostOp = Number(post.user_id) === Number(thread.user_id);
          const isQuoted = quotes.some((q) => q.postId === post.id);
          const totalReactions = Object.values(post.reactions).reduce((a, b) => a + b, 0);
          const postTr = getTranslation('post', post.id);
          const postTranslated = Boolean(postTr && !postTr.same_language);
          const postPending = isPending('post', post.id);
          const postShowOrig = isShowingOriginal('post', post.id);
          const postDisplayContent = postTranslated && !postShowOrig ? postTr!.text : post.content;
          const showPostTranslate =
            lang !== 'en' ||
            isLikelyDifferentLanguage(post.content, lang) ||
            postTranslated ||
            postPending;

          return (
            <article
              key={post.id}
              id={`post-${post.post_number}`}
              className={`hb-card overflow-hidden grid grid-cols-1 md:grid-cols-12 ${
                post.is_solution ? 'border-emerald-400/60 ring-1 ring-emerald-400/30' : ''
              }`}
            >
              {/* LEFT POSTBIT: Author Profile, Membership Level, Live Stats & AI Stack */}
              <aside className="md:col-span-3 lg:col-span-2 bg-[#14151b] border-b md:border-b-0 md:border-r border-[#272b37] p-4 flex flex-row md:flex-col items-start md:items-center gap-3 md:text-center">
                <UserAvatar
                  username={post.author.username}
                  role={post.author.role}
                  size="lg"
                  isOnline={post.author.is_online}
                />

                <div className="min-w-0 flex-1 md:flex-none md:w-full space-y-1.5">
                  <div className="flex md:justify-center items-center gap-1 flex-wrap">
                    <UsernameLink
                      username={post.author.username}
                      role={post.author.role}
                      isVerifiedDev={post.author.is_verified_dev}
                      className="text-sm"
                    />
                  </div>
                  {post.author.custom_title && (
                    <div className="text-[11px] text-slate-400 leading-tight">{post.author.custom_title}</div>
                  )}

                  {/* Membership Role Banner + Automatic Activity Rank */}
                  <div className="flex md:justify-center flex-wrap gap-1 pt-0.5">
                    <RolePill role={post.author.role} />
                    <span
                      className="rounded px-1.5 py-0.5 text-[10px] font-bold border border-white/10"
                      style={{ color: post.author.rank.color, backgroundColor: post.author.rank.badgeBg }}
                    >
                      {post.author.rank.title}
                    </span>
                  </div>

                  {/* Classic BHW Tracked User Stats Table */}
                  <dl className="hidden md:block pt-2.5 mt-2 border-t border-[#242834] space-y-1 text-[11px] text-left">
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Joined</dt>
                      <dd className="text-slate-300 font-medium">{formatJoinDate(post.author.created_at)}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Messages</dt>
                      <dd className="text-white font-bold">{post.author.post_count.toLocaleString()}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Reaction score</dt>
                      <dd className="text-[#c2f538] font-bold">{post.author.reaction_score.toLocaleString()}</dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Reputation</dt>
                      <dd className={`font-bold ${post.author.reputation_score >= 0 ? 'text-sky-300' : 'text-rose-400'}`}>
                        {post.author.reputation_score >= 0 ? `+${post.author.reputation_score}` : post.author.reputation_score}
                      </dd>
                    </div>
                    <div className="flex justify-between">
                      <dt className="text-slate-500">Trophy pts</dt>
                      <dd className="text-amber-300 font-bold">{post.author.trophy_points}</dd>
                    </div>
                    {post.author.solutions_count > 0 && (
                      <div className="flex justify-between">
                        <dt className="text-slate-500">Solutions</dt>
                        <dd className="text-emerald-300 font-bold">{post.author.solutions_count}</dd>
                      </div>
                    )}
                  </dl>

                  {/* Engine Tags */}
                  {post.author.engine_tags.length > 0 && (
                    <div className="hidden md:flex flex-wrap justify-center gap-1 pt-2 border-t border-[#242834]">
                      {post.author.engine_tags.slice(0, 3).map((en) => (
                        <span
                          key={en}
                          className="rounded bg-[#1e212b] border border-[#2f3444] px-1.5 py-0.5 text-[9px] font-semibold text-slate-300"
                        >
                          {en}
                        </span>
                      ))}
                    </div>
                  )}

                  {user && user.id !== post.author.id && (
                    <div className="hidden md:flex justify-center pt-1.5">
                      <Link
                        to={`/messages?to=${post.author.username}`}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-[#c2f538]"
                      >
                        <Mail className="w-3 h-3" /> Send PM
                      </Link>
                    </div>
                  )}
                </div>
              </aside>

              {/* RIGHT POST BODY */}
              <div className="md:col-span-9 lg:col-span-10 flex flex-col justify-between min-w-0">
                {/* Post Meta Header */}
                <div className="px-4 py-2 border-b border-[#252834] bg-[#1a1c24]/70 flex items-center justify-between gap-2 text-xs text-slate-400">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span>{timeAgo(post.created_at)}</span>
                    {isPostOp && (
                      <span className="rounded bg-[#c2f538]/15 border border-[#c2f538]/40 px-1.5 py-0.2 text-[10px] font-black text-[#c2f538]">
                        OP
                      </span>
                    )}
                    {post.is_op_update && post.post_number > 1 && (
                      <span className="rounded bg-sky-500/15 border border-sky-400/40 px-1.5 py-0.2 text-[10px] font-bold text-sky-300">
                        Milestone Update
                      </span>
                    )}
                    {post.is_solution && (
                      <span className="rounded bg-emerald-500/20 border border-emerald-400/50 px-2 py-0.2 text-[10px] font-black text-emerald-300 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3 h-3" /> ACCEPTED SOLUTION
                      </span>
                    )}
                    {post.edit_count > 0 && (
                      <button
                        onClick={async () => {
                          const r = await apiFetch(`/api/posts/${post.id}/history`);
                          setHistoryEdits(r.edits || []);
                        }}
                        className="inline-flex items-center gap-1 text-[11px] text-slate-500 hover:text-slate-300 cursor-pointer"
                      >
                        <History className="w-3 h-3" /> Edited {post.edit_count}x
                      </button>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => handleBookmark(post)}
                      className={`hover:text-[#c2f538] cursor-pointer ${post.is_bookmarked ? 'text-[#c2f538]' : ''}`}
                      title="Bookmark Post"
                    >
                      <Bookmark className={`w-3.5 h-3.5 ${post.is_bookmarked ? 'fill-current' : ''}`} />
                    </button>
                    <a
                      href={`#post-${post.post_number}`}
                      className="font-mono font-bold text-slate-400 hover:text-white"
                    >
                      #{post.post_number}
                    </a>
                  </div>
                </div>

                {/* Post Content + Media + Blueprints */}
                <div className="p-4 sm:p-5 space-y-4">
                  {showPostTranslate && (
                    <PostTranslationStrip
                      translated={postTranslated}
                      pending={postPending}
                      showingOriginal={postShowOrig}
                      sourceLang={postTr?.source_lang}
                      targetLang={lang}
                      onTranslate={() => {
                        void translateSingle('post', post.id);
                        if (post.post_number === 1) {
                          void translateSingle('thread_title', thread.id);
                        }
                      }}
                      onToggleOriginal={() => toggleOriginal('post', post.id)}
                    />
                  )}
                  {starter && post.post_number===1 ? <>
                   <StarterGuide/>
                   <details className="mt-5"><summary className="cursor-pointer text-sm font-semibold text-lime-300">Original welcome post & community rules</summary>
                    <RichContent content={postDisplayContent}/>
                   </details></>:<RichContent content={postDisplayContent} />}

                  {/* Rich Inline Media (Images, Videos, Interactive Before/After Sliders, Embeds!) */}
                  {post.media.length > 0 && (
                    <div className="space-y-3 pt-1">
                      {post.media.map((m) => (
                        <div
                          key={m.id}
                          className="rounded-xl border border-[#2f3342] bg-[#111218] overflow-hidden"
                        >
                          <div className="flex items-center justify-between gap-2 px-3.5 py-2 border-b border-[#252834] bg-[#181a22] text-xs">
                            <span className="font-bold text-white flex items-center gap-1.5 truncate">
                              {m.media_type === 'video' || m.media_type === 'embed' ? (
                                <Film className="w-3.5 h-3.5 text-[#c2f538]" />
                              ) : m.media_type === 'before_after' ? (
                                <Layers className="w-3.5 h-3.5 text-[#c2f538]" />
                              ) : (
                                <ImageIcon className="w-3.5 h-3.5 text-[#c2f538]" />
                              )}
                              {m.title || 'Attached Media'}
                            </span>
                            <button
                              onClick={() => openMediaById(m.id)}
                              className="inline-flex items-center gap-1 text-[11px] font-bold text-[#c2f538] hover:underline shrink-0 cursor-pointer"
                            >
                              <Maximize2 className="w-3 h-3" /> Lightbox View
                            </button>
                          </div>

                          {m.media_type === 'image' && (
                            <div
                              onClick={() => openMediaById(m.id)}
                              className="cursor-zoom-in bg-black flex justify-center"
                            >
                              <img
                                src={m.url}
                                alt={m.caption || m.title || ''}
                                className="max-h-[520px] w-full object-contain"
                              />
                            </div>
                          )}

                          {m.media_type === 'video' && (
                            <div className="bg-black flex justify-center">
                              <video
                                src={m.url}
                                poster={m.thumbnail_url || undefined}
                                controls
                                loop
                                playsInline
                                className="max-h-[520px] w-full"
                              />
                            </div>
                          )}

                          {m.media_type === 'before_after' && m.secondary_url && (
                            <BeforeAfterSlider beforeUrl={m.url} afterUrl={m.secondary_url} />
                          )}

                          {m.media_type === 'embed' && (
                            <div className="aspect-video w-full bg-black">
                              <iframe
                                src={getEmbedUrl(m.url) || m.url}
                                title={m.title || 'Embedded Video'}
                                allowFullScreen
                                className="w-full h-full"
                              />
                            </div>
                          )}

                          {m.caption && (
                            <div className="px-3.5 py-2 text-xs text-slate-400 border-t border-[#242733]">
                              {m.caption}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Interactive Prompt Blueprint Cards */}
                  {post.blueprints.map((bp) => (
                    <BlueprintCard key={bp.id} blueprint={bp} />
                  ))}

                  {/* Classic BHW User Signature (for Jr. VIP / Studio / Staff!) */}
                  {post.author.signature && (!user || user.show_signatures) && (
                    <div className="mt-5 pt-3 border-t border-dashed border-[#2b2f3d] text-xs text-slate-400">
                      {post.author.signature}
                    </div>
                  )}
                </div>

                {/* Post Footer: Reactions + Rep + Multi-Quote + Reply + Solution + Edit + Report */}
                <div className="px-4 py-2.5 border-t border-[#252834] bg-[#15171e] flex flex-wrap items-center justify-between gap-2">
                  {/* Multi-Reaction Bar */}
                  <div className="flex items-center gap-1 flex-wrap">
                    {REACTION_META.map((rm) => {
                      const count = post.reactions[rm.type] || 0;
                      const active = post.my_reaction === rm.type;
                      return (
                        <button
                          key={rm.type}
                          onClick={() => handleReact(post, rm.type)}
                          title={rm.label}
                          className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-semibold transition-colors cursor-pointer ${
                            active
                              ? 'border-[#c2f538] bg-[#c2f538]/15 text-[#c2f538]'
                              : count > 0
                                ? 'border-[#333849] bg-[#1e212b] text-slate-200 hover:border-slate-500'
                                : 'border-transparent text-slate-400 hover:bg-[#1e212b] hover:text-white'
                          }`}
                        >
                          <span>{rm.emoji}</span>
                          {count > 0 && <span>{count}</span>}
                        </button>
                      );
                    })}
                    {totalReactions === 0 && (
                      <span className="text-[11px] text-slate-600 ml-1 hidden sm:inline">Be first to react</span>
                    )}
                  </div>

                  {/* Right Action Buttons */}
                  <div className="flex items-center gap-1.5 flex-wrap text-xs">
                    {user && user.id !== post.user_id && (
                      <button
                        onClick={() => {
                          setRepTarget(post);
                          setRepComment('');
                          setRepDir('up');
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-[#303546] bg-[#1d202a] px-2.5 py-1 font-semibold text-sky-300 hover:border-sky-400 cursor-pointer"
                        title={`Give Reputation (Your Power: ±${user.role_meta.repPower})`}
                      >
                        <Award className="w-3.5 h-3.5" /> +Rep
                      </button>
                    )}

                    {(isOp || isStaff) && post.post_number > 1 && (
                      <button
                        onClick={() => handleSolution(post)}
                        className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-semibold cursor-pointer ${
                          post.is_solution
                            ? 'border-emerald-400 bg-emerald-500/20 text-emerald-300'
                            : 'border-[#303546] bg-[#1d202a] text-slate-300 hover:border-emerald-400 hover:text-emerald-300'
                        }`}
                      >
                        <CheckCircle2 className="w-3.5 h-3.5" /> {post.is_solution ? 'Solution' : 'Mark Solved'}
                      </button>
                    )}

                    <button
                      onClick={() =>
                        toggleQuote({
                          postId: post.id,
                          postNumber: post.post_number,
                          authorUsername: post.author.username,
                          threadTitle: thread.title,
                          content: post.content,
                        })
                      }
                      className={`inline-flex items-center gap-1 rounded-md border px-2.5 py-1 font-semibold cursor-pointer ${
                        isQuoted
                          ? 'border-[#c2f538] bg-[#c2f538]/15 text-[#c2f538]'
                          : 'border-[#303546] bg-[#1d202a] text-slate-300 hover:border-[#c2f538]/60'
                      }`}
                    >
                      <Quote className="w-3.5 h-3.5" /> {isQuoted ? 'Quoted' : '+ Quote'}
                    </button>

                    <button
                      onClick={() => {
                        setReplyContent(
                          (prev) =>
                            `${prev}${prev ? '\n' : ''}[QUOTE=${post.author.username};post=${post.post_number}]\n${post.content.slice(0, 260)}\n[/QUOTE]\n\n`,
                        );
                        replyBoxRef.current?.focus();
                      }}
                      className="inline-flex items-center gap-1 rounded-md border border-[#303546] bg-[#1d202a] px-2.5 py-1 font-semibold text-white hover:border-[#c2f538] cursor-pointer"
                    >
                      <MessageSquare className="w-3.5 h-3.5" /> Reply
                    </button>

                    {(user?.id === post.user_id || isStaff) && (
                      <button
                        onClick={() => {
                          setEditingPost(post);
                          setEditText(post.content);
                          setEditReason('');
                        }}
                        className="p-1.5 text-slate-400 hover:text-white cursor-pointer"
                        title="Edit Post"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                    )}

                    {user && (
                      <button
                        onClick={() => {
                          setReportTarget(post);
                          setReportReason('');
                        }}
                        className="p-1.5 text-slate-500 hover:text-rose-400 cursor-pointer"
                        title="Report Post"
                      >
                        <Flag className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>

      {/* Pagination */}
      {pagination.total_pages > 1 && (
        <div className="flex items-center justify-center gap-1.5">
          {Array.from({ length: pagination.total_pages }, (_, i) => i + 1).map((p) => (
            <button
              key={p}
              onClick={() => {
                const next = new URLSearchParams(searchParams);
                next.set('page', String(p));
                setSearchParams(next);
              }}
              className={`w-8 h-8 rounded-md text-xs font-bold cursor-pointer ${
                p === pagination.page
                  ? 'bg-[#c2f538] text-[#141518]'
                  : 'border border-[#323646] bg-[#17171a] text-slate-300'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      )}

      {/* QUICK REPLY COMPOSER */}
      {thread.is_locked && !isStaff ? (
        <div className="hb-card p-5 text-center text-xs text-rose-300 flex items-center justify-center gap-2">
          <Lock className="w-4 h-4" /> This thread is locked for new replies.
        </div>
      ) : (
        <form onSubmit={handlePostReply} className="hb-card p-4 sm:p-5 space-y-3">
          <div className="flex items-center justify-between flex-wrap gap-2">
            <h3 className="text-sm font-black text-white flex items-center gap-2">
              <ThumbsUp className="w-4 h-4 text-[#c2f538]" /> {t('quick_reply')}
            </h3>
            <div className="flex items-center gap-1.5 flex-wrap">
              {quotes.length > 0 && (
                <button
                  type="button"
                  onClick={insertMultiQuotes}
                  className="rounded-md bg-[#c2f538]/15 border border-[#c2f538]/50 px-2.5 py-1 text-xs font-bold text-[#c2f538] hover:bg-[#c2f538]/25 cursor-pointer"
                >
                  Insert {quotes.length} Multi-Quote{quotes.length > 1 ? 's' : ''}
                </button>
              )}
              <button
                type="button"
                onClick={() => insertFormat('**', '**')}
                className="rounded border border-[#323646] bg-[#1b1d26] px-2 py-1 text-xs font-bold text-slate-300 hover:text-white cursor-pointer"
              >
                B
              </button>
              <button
                type="button"
                onClick={() => insertFormat('\n```gdscript\n', '\n```\n')}
                className="rounded border border-[#323646] bg-[#1b1d26] px-2 py-1 text-xs text-slate-300 hover:text-white cursor-pointer inline-flex items-center gap-1"
              >
                <Code2 className="w-3.5 h-3.5" /> Code
              </button>
              <button
                type="button"
                onClick={() => insertFormat('\n[SPOILER=Title]\n', '\n[/SPOILER]\n')}
                className="rounded border border-[#323646] bg-[#1b1d26] px-2 py-1 text-xs text-slate-300 hover:text-white cursor-pointer"
              >
                Spoiler
              </button>
              <button
                type="button"
                onClick={() => setShowReplyMedia((v) => !v)}
                className={`rounded border px-2.5 py-1 text-xs font-semibold cursor-pointer inline-flex items-center gap-1 ${
                  showReplyMedia || replyMedia.length > 0
                    ? 'border-[#c2f538] bg-[#c2f538]/15 text-[#c2f538]'
                    : 'border-[#323646] bg-[#1b1d26] text-slate-300'
                }`}
              >
                <Film className="w-3.5 h-3.5" /> Pics / Video {replyMedia.length > 0 ? `(${replyMedia.length})` : ''}
              </button>
              <button
                type="button"
                onClick={() => setShowReplyBlueprint((v) => !v)}
                className={`rounded border px-2.5 py-1 text-xs font-semibold cursor-pointer inline-flex items-center gap-1 ${
                  showReplyBlueprint
                    ? 'border-[#c2f538] bg-[#c2f538]/15 text-[#c2f538]'
                    : 'border-[#323646] bg-[#1b1d26] text-slate-300'
                }`}
              >
                <Sparkles className="w-3.5 h-3.5" /> + Blueprint
              </button>
            </div>
          </div>

          <textarea
            id="thread-reply" ref={replyBoxRef}
            rows={5}
            value={replyContent}
            onChange={(e) => setReplyContent(e.target.value)}
            placeholder={
              user
                ? 'Write your reply... Supports Markdown, @mentions, [SPOILER], [QUOTE], and ```code``` blocks.'
                : 'Log in or register to join the conversation!'
            }
            className="w-full rounded-lg border border-[#303546] bg-[#111218] p-3.5 text-sm text-white placeholder:text-slate-500 focus:border-[#c2f538] focus:outline-none"
          />

          {showReplyMedia && <MediaUploader items={replyMedia} onChange={setReplyMedia} />}

          {showReplyBlueprint && (
            <div className="rounded-lg border border-[#c2f538]/30 bg-[#131618] p-3 space-y-2">
              <div className="text-xs font-bold text-[#c2f538]">Attach Copyable AI Prompt Blueprint</div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  value={bpTitle}
                  onChange={(e) => setBpTitle(e.target.value)}
                  placeholder="Blueprint title..."
                  className="rounded-md border border-[#323646] bg-[#181a22] px-3 py-1.5 text-xs text-white"
                />
                <input
                  value={bpTool}
                  onChange={(e) => setBpTool(e.target.value)}
                  placeholder="Tool / Model (e.g. ComfyUI, Claude, Tripo3D)"
                  className="rounded-md border border-[#323646] bg-[#181a22] px-3 py-1.5 text-xs text-white"
                />
              </div>
              <textarea
                rows={3}
                value={bpPrompt}
                onChange={(e) => setBpPrompt(e.target.value)}
                placeholder="Paste your exact prompt or node parameters..."
                className="w-full rounded-md border border-[#323646] bg-[#181a22] p-2.5 text-xs font-mono text-[#e7f7b8]"
              />
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-300">
              {isOp && (
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isOpUpdate}
                    onChange={(e) => setIsOpUpdate(e.target.checked)}
                    className="accent-[#c2f538]"
                  />
                  Mark as <strong>OP Milestone Update</strong>
                </label>
              )}
              {isOp && thread.progress_pct !== null && (
                <label className="inline-flex items-center gap-2">
                  <span>Update Devlog %:</span>
                  <input
                    type="number"
                    min={0}
                    max={100}
                    value={newProgressPct}
                    onChange={(e) => setNewProgressPct(e.target.value)}
                    className="w-16 rounded border border-[#323646] bg-[#121318] px-2 py-1 text-xs text-[#c2f538] font-bold"
                  />
                </label>
              )}
            </div>

            {user ? (
              <button
                type="submit"
                disabled={postingReply}
                className="inline-flex items-center gap-2 rounded-lg bg-[#c2f538] px-5 py-2.5 text-xs font-black text-[#141518] hover:bg-[#d2ff57] disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" /> {postingReply ? 'Posting...' : t('post_reply')}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => openAuthModal('login')}
                className="rounded-lg bg-[#c2f538] px-5 py-2.5 text-xs font-black text-[#141518] cursor-pointer"
              >
                {t('log_in_to_reply')}
              </button>
            )}
          </div>
        </form>
      )}

      {/* Fullscreen Media Lightbox */}
      {lightboxIdx !== null && (
        <MediaLightbox
          items={all_media}
          index={lightboxIdx}
          onClose={() => setLightboxIdx(null)}
          onChangeIndex={(i) => setLightboxIdx(i)}
          onJumpToPost={jumpToPost}
        />
      )}

      {/* Edit Post Modal */}
      {editingPost && (
        <div className="fixed inset-0 z-[95] bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl hb-card p-5 space-y-3">
            <h3 className="text-sm font-black text-white">Edit Post #{editingPost.post_number}</h3>
            <textarea
              rows={8}
              value={editText}
              onChange={(e) => setEditText(e.target.value)}
              className="w-full rounded-lg border border-[#323646] bg-[#111218] p-3 text-sm text-white"
            />
            <input
              value={editReason}
              onChange={(e) => setEditReason(e.target.value)}
              placeholder="Reason for edit (logged in edit history)"
              className="w-full rounded-lg border border-[#323646] bg-[#111218] px-3 py-2 text-xs text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setEditingPost(null)}
                className="rounded-lg border border-[#353a4c] px-4 py-2 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  await apiFetch(`/api/posts/${editingPost.id}`, {
                    method: 'PATCH',
                    body: JSON.stringify({ content: editText, reason: editReason }),
                  });
                  setEditingPost(null);
                  toast('Post updated & revision logged!', 'success');
                  await loadThread();
                }}
                className="rounded-lg bg-[#c2f538] px-4 py-2 text-xs font-black text-[#141518] cursor-pointer"
              >
                Save Changes
              </button>
            </div>
          </div>
        </div>
      )}

      {/* +Rep / -Rep Modal */}
      {repTarget && (
        <div className="fixed inset-0 z-[95] bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-md hb-card p-5 space-y-3">
            <h3 className="text-sm font-black text-white">
              Give Reputation to {repTarget.author.username}
            </h3>
            <p className="text-xs text-slate-400">
              Your current rank ({user?.role_meta.label}) carries <strong className="text-[#c2f538]">±{user?.role_meta.repPower} Reputation Power</strong>.
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setRepDir('up')}
                className={`rounded-lg border py-2 text-xs font-bold cursor-pointer ${
                  repDir === 'up'
                    ? 'border-[#c2f538] bg-[#c2f538]/15 text-[#c2f538]'
                    : 'border-[#323646] bg-[#14161e] text-slate-300'
                }`}
              >
                +{user?.role_meta.repPower} Positive Rep
              </button>
              <button
                onClick={() => setRepDir('down')}
                className={`rounded-lg border py-2 text-xs font-bold cursor-pointer ${
                  repDir === 'down'
                    ? 'border-rose-400 bg-rose-500/15 text-rose-300'
                    : 'border-[#323646] bg-[#14161e] text-slate-300'
                }`}
              >
                -{user?.role_meta.repPower} Negative Rep
              </button>
            </div>
            <input
              value={repComment}
              onChange={(e) => setRepComment(e.target.value)}
              placeholder="Why are you leaving this reputation? (shown on their profile)"
              className="w-full rounded-lg border border-[#323646] bg-[#111218] px-3 py-2 text-xs text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setRepTarget(null)}
                className="rounded-lg border border-[#353a4c] px-4 py-2 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  try {
                    const r = await apiFetch(`/api/posts/${repTarget.id}/rep`, {
                      method: 'POST',
                      body: JSON.stringify({ direction: repDir, comment: repComment }),
                    });
                    setRepTarget(null);
                    toast(`Awarded ${r.amount > 0 ? `+${r.amount}` : r.amount} Rep to ${repTarget.author.username}!`, 'success');
                    await loadThread();
                  } catch (e: any) {
                    toast(e.message, 'error');
                  }
                }}
                className="rounded-lg bg-[#c2f538] px-4 py-2 text-xs font-black text-[#141518] cursor-pointer"
              >
                Submit Reputation
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Report Post Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-[95] bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-md hb-card p-5 space-y-3">
            <h3 className="text-sm font-black text-rose-300">Report Post #{reportTarget.post_number}</h3>
            <textarea
              rows={3}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder="Describe the rule violation, spam, or issue for Moderators..."
              className="w-full rounded-lg border border-[#323646] bg-[#111218] p-3 text-xs text-white"
            />
            <div className="flex justify-end gap-2">
              <button
                onClick={() => setReportTarget(null)}
                className="rounded-lg border border-[#353a4c] px-4 py-2 text-xs font-bold text-slate-300 cursor-pointer"
              >
                Cancel
              </button>
              <button
                onClick={async () => {
                  try {
                    const r = await apiFetch(`/api/posts/${reportTarget.id}/report`, {
                      method: 'POST',
                      body: JSON.stringify({ reason: reportReason }),
                    });
                    setReportTarget(null);
                    toast(r.message, 'success');
                  } catch (e: any) {
                    toast(e.message, 'error');
                  }
                }}
                className="rounded-lg bg-rose-500 px-4 py-2 text-xs font-black text-white cursor-pointer"
              >
                Send to Mod Queue
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit History Modal */}
      {historyEdits && (
        <div className="fixed inset-0 z-[95] bg-black/80 flex items-center justify-center p-4">
          <div className="w-full max-w-2xl hb-card p-5 space-y-3 max-h-[80vh] overflow-y-auto">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-black text-white">Post Revision History</h3>
              <button onClick={() => setHistoryEdits(null)} className="text-xs text-slate-400 hover:text-white cursor-pointer">
                Close
              </button>
            </div>
            {historyEdits.map((ed) => (
              <div key={ed.id} className="rounded-lg border border-[#2f3444] bg-[#12141a] p-3 space-y-1.5 text-xs">
                <div className="flex justify-between text-slate-400">
                  <span>Edited by <strong>{ed.editor_username}</strong> {ed.reason ? `— "${ed.reason}"` : ''}</span>
                  <span>{timeAgo(ed.created_at)}</span>
                </div>
                <pre className="whitespace-pre-wrap text-slate-300 font-mono text-[11px] bg-[#0d0f14] p-2.5 rounded">
                  {ed.previous_content}
                </pre>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
