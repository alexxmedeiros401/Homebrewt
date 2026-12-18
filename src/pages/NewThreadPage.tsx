import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { BarChart3, Eye, Film, Plus, Send, Sparkles, Trash2 } from 'lucide-react';
import { apiFetch } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { MediaUploader, type PendingMediaAttachment } from '../components/MediaUploader';
import {
  topics,
  sections,
  channels,
  platforms,
  platformIcons,
  boardById,
  supportsPlatform,
  forumFor,
  suggestTopic,
} from '../lib/directory';
import type { ForumNode } from '../../shared/types';
import { RichContent } from '../components/RichContent';

export function NewThreadPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, openAuthModal, toast } = useAuth();

  const [forums, setForums] = useState<ForumNode[]>([]);
  const [loadError, setLoadError] = useState(false);
  const initial = boardById(searchParams.get('topic'));
  const initialSubject = initial?.topics.find(t => searchParams.get('subject') === t) || '';
  const [subject, setSubject] = useState(initialSubject);
  const [section, setSection] = useState(initial ? String(initial.group) : '');
  const [topic, setTopic] = useState(initial?.id || '');
  const [devices, chooseDevices] = useState(platforms.filter(p =>
    searchParams.get('platform') === p && (!initial || supportsPlatform(initial, p, initialSubject))));
  const [store, chooseStore] = useState(
    channels.find(c => c.type === 'outlets' && c.id === (searchParams.get('store') || initial?.id))?.name || '',
  );
  const [prefixes, setPrefixes] = useState<any[]>([]);
  const [forumId, setForumId] = useState(searchParams.get('forum') || '');
  const [prefixId, setPrefixId] = useState('');
  const [threadType, setThreadType] = useState(
    searchParams.get('type') === 'question' ? 'question' : initial?.id === 'log' ? 'devlog' : 'discussion',
  );
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [previewMode, setPreviewMode] = useState(false);

  const [engine, setEngine] = useState(
    channels.find(c => c.type !== 'outlets' && c.id === (searchParams.get('engine') || initial?.id))?.name || '',
  );
  const [aiStackInput, setAiStackInput] = useState('');
  const [tagsInput, setTagsInput] = useState('');
  const [progressPct, setProgressPct] = useState('');
  const [buildUrl, setBuildUrl] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [bountyPoints, setBountyPoints] = useState('');

  const [media, setMedia] = useState<PendingMediaAttachment[]>([]);

  // Optional Blueprint
  const [includeBp, setIncludeBp] = useState(false);
  const [bpTitle, setBpTitle] = useState('');
  const [bpTool, setBpTool] = useState('ComfyUI + Flux.1');
  const [bpCategory, setBpCategory] = useState('2d-sprites');
  const [bpModel, setBpModel] = useState('');
  const [bpPrompt, setBpPrompt] = useState('');
  const [bpNeg, setBpNeg] = useState('');
  const [bpNotes, setBpNotes] = useState('');

  // Optional Poll
  const [includePoll, setIncludePoll] = useState(false);
  const [pollQuestion, setPollQuestion] = useState('');
  const [pollOptions, setPollOptions] = useState(['', '']);

  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    let active = true;
    apiFetch('/api/forums')
      .then((res) => {
        if (!active) return;
        setForums(
          res.categories
            .flatMap((cat: { forums: ForumNode[] }) => cat.forums)
            .filter((f: ForumNode) => !f.is_marketplace),
        );
        setPrefixes(res.prefixes || []);
        setLoadError(false);
      })
      .catch(() => {
        if (active) setLoadError(true);
      });
    return () => {
      active = false;
    };
  }, [user?.id, user?.role]);

  const selected = topics.find((t) => t.id === topic);
  const target = selected
    ? forums.find((f) => f.slug === forumFor(selected, engine))
    : forums.find((f) => String(f.id) === forumId);
  const suggested = suggestTopic(title);
  const extra = forums.filter(
    (f) =>
      f.can_post && (!topics.some((t) => t.forum === f.slug) || String(f.id) === searchParams.get('forum')),
  );
  const chooseTopic = (id: string) => {
    setTopic(id);
    setSubject('');
    setForumId('');
    const t = topics.find((b) => b.id === id);
    if (t) {
      setSection(String(t.group));
      chooseDevices(devices.filter(p => supportsPlatform(t, p)));
    }
    const channel = channels.find(c => c.id === id);
    if (channel?.type === 'outlets') chooseStore(channel.name);
    else if (channel) setEngine(channel.name);
    if (selected?.section === 'distribution' && channel?.type !== 'outlets') chooseStore('');
    if (selected?.section === 'engines' && t?.section !== 'engines') setEngine('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (uploading || submitting) return;
    if (!user) {
      openAuthModal('login');
      return;
    }
    if (!target?.can_post) {
      toast('Choose a board you can post in.', 'error');
      return;
    }
    if (!content.trim()) {
      setPreviewMode(false);
      toast('Add a message to your thread.', 'error');
      return;
    }
    const tags = [
      ...new Set(
        [selected?.name, subject, ...devices, store, ...tagsInput.split(',').map((s) => s.trim())].filter(Boolean),
      ),
    ];
    if (tags.length > 8) {
      toast('Use up to eight tags, including your board, topic, platforms and store.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiFetch('/api/threads', {
        method: 'POST',
        body: JSON.stringify({
          forum_id: target.id,
          prefix_id: prefixId ? Number(prefixId) : null,
          thread_type: threadType,
          title,
          content,
          engine: engine || null,
          ai_stack: aiStackInput
            .split(',')
            .map((s) => s.trim())
            .filter(Boolean),
          tags,
          progress_pct: progressPct !== '' ? Number(progressPct) : null,
          build_url: buildUrl || null,
          repo_url: repoUrl || null,
          bounty_points: bountyPoints ? Number(bountyPoints) : 0,
          media,
          blueprint:
            includeBp && bpTitle.trim() && bpPrompt.trim()
              ? {
                  title: bpTitle,
                  tool_name: bpTool,
                  category: bpCategory,
                  model_version: bpModel || null,
                  prompt_text: bpPrompt,
                  negative_prompt: bpNeg || null,
                  output_notes: bpNotes || null,
                }
              : null,
          poll:
            includePoll && pollQuestion.trim()
              ? {
                  question: pollQuestion,
                  options: pollOptions.filter((o) => o.trim().length > 0),
                }
              : null,
        }),
      });
      if (res.pending) { toast('Your thread is waiting for a moderator to review its links.','info'); navigate('/'); return; }
      toast('Thread published to Homebrewt.com!', 'success');
      navigate(`/t/${res.slug}`);
    } catch (err: any) {
      toast(err.message || 'Could not create thread', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="composer max-w-4xl mx-auto space-y-5">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-xl font-black text-white">New thread</h1>
          <p className="text-xs text-slate-400">Choose one board and tag every platform that applies.</p>
        </div>
      </div>

      <div className="hb-card p-5 space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">Prefix Badge</label>
            <select
              value={prefixId}
              onChange={(e) => setPrefixId(e.target.value)}
              className="w-full rounded-lg border border-[#323646] bg-[#111218] px-3 py-2 text-xs text-white focus:border-[#c2f538] focus:outline-none"
            >
              <option value="">(No Prefix)</option>
              {prefixes.map((p) => (
                <option key={p.id} value={p.id}>
                  [{p.name}]
                </option>
              ))}
            </select>
          </div>
          <div className="sm:col-span-3">
            <label className="block text-xs font-bold text-slate-300 mb-1">Thread Title</label>
            <input
              required
              minLength={4}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g. Godot 4.4 + Claude Code MCP: Stopping GDScript signal hallucinations"
              className="w-full rounded-lg border border-[#323646] bg-[#111218] px-3.5 py-2 text-sm text-white focus:border-[#c2f538] focus:outline-none"
            />
            <p className="text-[11px] text-slate-400 mt-1">
              Tip: Include your <strong>engine + AI tool + specific outcome</strong> so other builders and search engines find your thread fast.
            </p>
          </div>
        </div>

        {loadError && <p role="alert">Could not load boards. Please reload this page.</p>}
        {suggested && suggested.id !== topic && (
          <button className="topic-suggestion" type="button" onClick={() => chooseTopic(suggested.id)}>
            Suggested board · {sections[suggested.group].title} › {suggested.name} <strong>Use board</strong>
          </button>
        )}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <label className="field-label">
            Category
            <select
              aria-label="Category"
              required
              value={forumId ? 'extra' : section}
              onChange={(e) => {
                setSection(e.target.value);
                chooseTopic('');
              }}
            >
              <option value="">Choose a category</option>
              {sections.map((s, i) => (
                <option key={s.title} value={i}>
                  {s.title}
                </option>
              ))}
              {(extra.length > 0 || forumId) && <option value="extra">Other boards</option>}
            </select>
          </label>
          <label className="field-label">
            Board
            {section === 'extra' || forumId ? (
              <select
                required
                aria-label="Board"
                value={forumId}
                onChange={(e) => setForumId(e.target.value)}
              >
                <option value="">Choose a board</option>
                {extra.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.name}
                  </option>
                ))}
              </select>
            ) : (
              <select required aria-label="Board" value={topic} onChange={(e) => chooseTopic(e.target.value)}>
                <option value="">Choose a board</option>
                {topics
                  .filter(
                    (t) =>
                      (section === '' || t.group === Number(section)) &&
                      (!devices.length || devices.some(p => supportsPlatform(t, p))) &&
                      (t.id !== 'notice' || user?.role_meta.isStaff),
                  )
                  .map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.name}
                    </option>
                  ))}
              </select>
            )}
          </label>
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">Thread Type</label>
            <select
              value={threadType}
              onChange={(e) => setThreadType(e.target.value)}
              className="w-full rounded-lg border border-[#323646] bg-[#111218] px-3 py-2 text-xs text-white focus:border-[#c2f538] focus:outline-none"
            >
              <option value="discussion">General Discussion</option>
              <option value="devlog">My AI Game Journey / Devlog</option>
              <option value="showcase">Visual / Video Showcase</option>
              <option value="playtest">Playtest Lab Request</option>
              <option value="question">Help / Technical Question</option>
              <option value="resource">Guide / Pipeline / Resource</option>
              <option value="bounty">Community Bounty</option>
            </select>
          </div>
        </div>

        {selected && (
          <label className="field-label">
            Topic in {selected.name}
            <select aria-label="Topic" value={subject} onChange={e => setSubject(e.target.value)}>
              <option value="">General discussion</option>
              {selected.topics.filter(t => devices.every(p => supportsPlatform(selected, p, t))).map(t => (
                <option key={t} value={t}>{t}</option>
              ))}
            </select>
          </label>
        )}
        <div className="brew post-devices">
          <div className="entry">
            <div className="postplatform" role="group" aria-label="Platforms">
              <span>
                Platforms <span className="fine">· Select all that apply</span>
              </span>
              <div>
                {platforms.map((p, i) => {
                  if (selected && !supportsPlatform(selected, p, subject)) return null;
                  const Icon = platformIcons[i + 1],
                    active = devices.includes(p);
                  return (
                    <button
                      className="pickdevice"
                      type="button"
                      key={p}
                      aria-pressed={active}
                      onClick={() => chooseDevices(active ? devices.filter((x) => x !== p) : [...devices, p])}
                    >
                      <Icon size={16} />
                      {p}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
        <label className="field-label">
          Distribution & monetization
          <select
            value={store}
            onChange={(e) => chooseStore(e.target.value)}
            aria-label="Distribution and monetization"
          >
            <option value="">Optional</option>
            {channels
              .filter((c) => c.type === 'outlets' && (store === c.name || !devices.length || devices.some(p => c.platforms.includes(p))))
              .map((c) => (
                <option key={c.id} value={c.name}>
                  {c.label}
                </option>
              ))}
          </select>
        </label>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-[#262a36]">
          <div>
            <label className="block text-[11px] font-bold text-slate-400 mb-1" htmlFor="engine">
              Engine or technology
            </label>
            <select
              id="engine"
              value={engine}
              onChange={(e) => setEngine(e.target.value)}
              className="w-full rounded-lg border border-[#323646] bg-[#111218] px-3 py-1.5 text-xs text-white"
            >
              <option value="">Any engine</option>
              {channels
                .filter((c) => c.type !== 'outlets' && (engine === c.name || !devices.length || devices.some(p => c.platforms.includes(p))))
                .map((c) => (
                  <option key={c.id}>{c.name}</option>
                ))}
              <option>Custom Engine</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-400 mb-1">
              AI Stack (comma separated)
            </label>
            <input
              value={aiStackInput}
              onChange={(e) => setAiStackInput(e.target.value)}
              placeholder="Claude Code, ComfyUI, Tripo3D"
              className="w-full rounded-lg border border-[#323646] bg-[#111218] px-3 py-1.5 text-xs text-white"
            />
          </div>
          <div>
            <label className="block text-[11px] font-bold text-slate-400 mb-1">Tags</label>
            <input
              value={tagsInput}
              onChange={(e) => setTagsInput(e.target.value)}
              placeholder="roguelike, pbr, shaders"
              className="w-full rounded-lg border border-[#323646] bg-[#111218] px-3 py-1.5 text-xs text-white"
            />
          </div>
        </div>

        {(threadType === 'devlog' ||
          threadType === 'playtest' ||
          threadType === 'showcase' ||
          threadType === 'bounty') && (
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-3 rounded-lg border border-[#2c3040] bg-[#12141a] p-3">
            <div>
              <label className="block text-[11px] font-bold text-[#c2f538] mb-1">Completion % (Devlog)</label>
              <input
                type="number"
                min={0}
                max={100}
                value={progressPct}
                onChange={(e) => setProgressPct(e.target.value)}
                placeholder="e.g. 35"
                className="w-full rounded border border-[#323646] bg-[#181a22] px-2.5 py-1.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">Playable Build URL</label>
              <input
                value={buildUrl}
                onChange={(e) => setBuildUrl(e.target.value)}
                placeholder="https://itch.io/..."
                className="w-full rounded border border-[#323646] bg-[#181a22] px-2.5 py-1.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-slate-300 mb-1">
                GitHub / Resource Repo
              </label>
              <input
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                placeholder="https://github.com/..."
                className="w-full rounded border border-[#323646] bg-[#181a22] px-2.5 py-1.5 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-[11px] font-bold text-amber-300 mb-1">
                Bounty Points (Optional)
              </label>
              <input
                type="number"
                min={0}
                value={bountyPoints}
                onChange={(e) => setBountyPoints(e.target.value)}
                placeholder="0"
                className="w-full rounded border border-[#323646] bg-[#181a22] px-2.5 py-1.5 text-xs text-white"
              />
            </div>
          </div>
        )}

        {/* Content Editor with Write / Preview Toggle */}
        <div>
          <div className="flex items-center justify-between mb-1.5">
            <label className="text-xs font-bold text-slate-300">
              Post Body (Markdown + BBCode [SPOILER], [CALLOUT], [QUOTE])
            </label>
            <button
              type="button"
              onClick={() => setPreviewMode((v) => !v)}
              className="inline-flex items-center gap-1 text-xs font-bold text-[#c2f538] hover:underline cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" /> {previewMode ? 'Back to Editor' : 'Live Preview'}
            </button>
          </div>
          {previewMode ? (
            <div className="min-h-[200px] rounded-lg border border-[#323646] bg-[#111218] p-4">
              <RichContent content={content || '*Nothing to preview yet...*'} />
            </div>
          ) : (
            <textarea
              required
              rows={9}
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="Break down your build, workflow, metrics, or question..."
              className="w-full rounded-lg border border-[#323646] bg-[#111218] p-3.5 text-sm text-white focus:border-[#c2f538] focus:outline-none"
            />
          )}
        </div>

        {/* Media Uploader (Always readily accessible!) */}
        {user ? (
          <MediaUploader items={media} onChange={setMedia} onBusy={setUploading} />
        ) : (
          <button
            type="button"
            onClick={() => openAuthModal('login')}
            className="text-sm font-semibold text-lime-300 cursor-pointer"
          >
            Log in to attach images or videos
          </button>
        )}

        {/* Optional Power Add-ons: Prompt Blueprint & Poll */}
        <div className="flex flex-wrap gap-2 pt-2">
          <button
            type="button"
            onClick={() => setIncludeBp((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-bold cursor-pointer ${
              includeBp
                ? 'border-[#c2f538] bg-[#c2f538]/15 text-[#c2f538]'
                : 'border-[#323646] bg-[#1b1d26] text-slate-300'
            }`}
          >
            <Sparkles className="w-4 h-4" />{' '}
            {includeBp ? 'Remove Prompt Blueprint' : '+ Attach AI Prompt Blueprint'}
          </button>
          <button
            type="button"
            onClick={() => setIncludePoll((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-bold cursor-pointer ${
              includePoll
                ? 'border-sky-400 bg-sky-500/15 text-sky-300'
                : 'border-[#323646] bg-[#1b1d26] text-slate-300'
            }`}
          >
            <BarChart3 className="w-4 h-4" /> {includePoll ? 'Remove Poll' : '+ Add Community Poll'}
          </button>
        </div>

        {includeBp && (
          <div className="rounded-xl border border-[#c2f538]/35 bg-[#141715] p-4 space-y-3">
            <div className="text-xs font-black uppercase tracking-wider text-[#c2f538]">
              AI Prompt / Workflow Blueprint Card
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                value={bpTitle}
                onChange={(e) => setBpTitle(e.target.value)}
                placeholder="Blueprint Title"
                className="rounded-md border border-[#323646] bg-[#111218] px-3 py-1.5 text-xs text-white"
              />
              <input
                value={bpTool}
                onChange={(e) => setBpTool(e.target.value)}
                placeholder="Tool (ComfyUI, Tripo3D, llama.cpp...)"
                className="rounded-md border border-[#323646] bg-[#111218] px-3 py-1.5 text-xs text-white"
              />
              <input
                value={bpModel}
                onChange={(e) => setBpModel(e.target.value)}
                placeholder="Model Version (e.g. Flux.1 Dev)"
                className="rounded-md border border-[#323646] bg-[#111218] px-3 py-1.5 text-xs text-white"
              />
            </div>
            <textarea
              rows={3}
              value={bpPrompt}
              onChange={(e) => setBpPrompt(e.target.value)}
              placeholder="Exact copyable prompt or system instructions..."
              className="w-full rounded-md border border-[#323646] bg-[#111218] p-2.5 text-xs font-mono text-[#e7f7b8]"
            />
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <input
                value={bpNeg}
                onChange={(e) => setBpNeg(e.target.value)}
                placeholder="Negative prompt (optional)"
                className="rounded-md border border-[#323646] bg-[#111218] px-3 py-1.5 text-xs text-white"
              />
              <input
                value={bpNotes}
                onChange={(e) => setBpNotes(e.target.value)}
                placeholder="Pipeline tip / output notes (optional)"
                className="rounded-md border border-[#323646] bg-[#111218] px-3 py-1.5 text-xs text-white"
              />
            </div>
            <input type="hidden" value={bpCategory} onChange={(e) => setBpCategory(e.target.value)} />
          </div>
        )}

        {includePoll && (
          <div className="rounded-xl border border-sky-500/35 bg-[#131720] p-4 space-y-2.5">
            <div className="text-xs font-black uppercase tracking-wider text-sky-300">Thread Poll</div>
            <input
              value={pollQuestion}
              onChange={(e) => setPollQuestion(e.target.value)}
              placeholder="Poll question..."
              className="w-full rounded-md border border-[#323646] bg-[#111218] px-3 py-2 text-xs text-white"
            />
            {pollOptions.map((opt, idx) => (
              <div key={idx} className="flex gap-2">
                <input
                  value={opt}
                  onChange={(e) => {
                    const copy = [...pollOptions];
                    copy[idx] = e.target.value;
                    setPollOptions(copy);
                  }}
                  placeholder={`Option ${idx + 1}`}
                  className="flex-1 rounded-md border border-[#323646] bg-[#111218] px-3 py-1.5 text-xs text-white"
                />
                {pollOptions.length > 2 && (
                  <button
                    type="button"
                    onClick={() => setPollOptions(pollOptions.filter((_, i) => i !== idx))}
                    className="text-slate-400 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
              </div>
            ))}
            {pollOptions.length < 8 && (
              <button
                type="button"
                onClick={() => setPollOptions([...pollOptions, ''])}
                className="inline-flex items-center gap-1 text-xs font-bold text-sky-300 hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" /> Add Poll Option
              </button>
            )}
          </div>
        )}

        <div className="flex justify-end pt-3 border-t border-[#262a36]">
          <button
            disabled={submitting || uploading}
            type="submit"
            className="inline-flex items-center gap-2 rounded-lg bg-[#c2f538] px-6 py-2.5 text-sm font-black text-[#141518] hover:bg-[#d2ff57] disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-4 h-4" />{' '}
            {submitting ? 'Publishing...' : user ? 'Publish thread' : 'Log in to publish'}
          </button>
        </div>
      </div>
    </form>
  );
}
