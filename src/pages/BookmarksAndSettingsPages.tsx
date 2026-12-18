import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ProfilePicture } from '../components/ProfilePicture';
import { Bell, Bookmark, Crown, Languages, Save, Settings } from 'lucide-react';
import { apiFetch, timeAgo } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from '../context/TranslationContext';
import { SUPPORTED_LANGUAGES, type LangCode } from '../../shared/languages';

export function BookmarksPage() {
  const { user, openAuthModal } = useAuth();
  const [bookmarks, setBookmarks] = useState<any[]>([]);
  const [watched, setWatched] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) return;
    setLoading(true);
    Promise.all([apiFetch('/api/bookmarks'), apiFetch('/api/watched')])
      .then(([b, w]) => {
        setBookmarks(b.bookmarks || []);
        setWatched(w.threads || []);
      })
      .finally(() => setLoading(false));
  }, [user?.id]);

  if (!user) {
    return (
      <div className="max-w-lg mx-auto my-12 hb-card p-8 text-center space-y-3">
        <h1 className="text-lg font-black text-white">Bookmarks & Watched Threads</h1>
        <button onClick={() => openAuthModal('login')} className="rounded-lg bg-[#c2f538] px-5 py-2 text-xs font-black text-[#141518] cursor-pointer">
          Log In
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
      <div className="hb-card overflow-hidden">
        <div className="px-4 py-3 border-b border-[#282c38] bg-[#1b1e27] text-xs font-black uppercase text-white flex items-center gap-2">
          <Bookmark className="w-4 h-4 text-[#c2f538]" /> Saved Post Bookmarks ({bookmarks.length})
        </div>
        <div className="divide-y divide-[#252834]">
          {loading ? (
            <div className="p-6 text-xs text-slate-400">Loading...</div>
          ) : bookmarks.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">No bookmarks yet. Click the bookmark icon on any post!</div>
          ) : (
            bookmarks.map((b) => (
              <div key={b.id} className="p-3.5 space-y-1">
                <Link to={`/t/${b.thread_slug}#post-${b.post_number}`} className="text-xs font-bold text-[#c2f538] hover:underline">
                  {b.thread_title} (#{b.post_number})
                </Link>
                <p className="text-xs text-slate-300 line-clamp-2">{b.post_excerpt}</p>
                <div className="text-[10px] text-slate-500">Saved {timeAgo(b.created_at)}</div>
              </div>
            ))
          )}
        </div>
      </div>

      <div className="hb-card overflow-hidden">
        <div className="px-4 py-3 border-b border-[#282c38] bg-[#1b1e27] text-xs font-black uppercase text-white flex items-center gap-2">
          <Bell className="w-4 h-4 text-[#c2f538]" /> Watched Threads ({watched.length})
        </div>
        <div className="divide-y divide-[#252834]">
          {watched.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">You are not watching any threads yet.</div>
          ) : (
            watched.map((t) => (
              <div key={t.id} className="p-3.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <Link to={`/t/${t.slug}`} className="text-xs font-bold text-white hover:text-[#c2f538] truncate block">
                    {t.title}
                  </Link>
                  <div className="text-[11px] text-slate-500">{t.forum_name} • Last reply {timeAgo(t.last_post_at)}</div>
                </div>
                <span className="text-xs text-slate-400 shrink-0">{t.reply_count} replies</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}

export function SettingsPage() {
  const { user, openAuthModal, refreshMe, toast } = useAuth();
  const { lang, autoTranslate, setLang, setAutoTranslate } = useTranslation();
  const [bio, setBio] = useState(user?.bio || '');
  const [location, setLocation] = useState(user?.location || '');
  const [website, setWebsite] = useState(user?.website || '');
  const [customTitle, setCustomTitle] = useState(user?.custom_title || '');
  const [signature, setSignature] = useState(user?.signature || '');
  const [engines, setEngines] = useState((user?.engine_tags || []).join(', '));
  const [aiStack, setAiStack] = useState((user?.ai_stack_tags || []).join(', '));
  const [showSigs, setShowSigs] = useState(user?.show_signatures ?? true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (user) {
      setBio(user.bio || '');
      setLocation(user.location || '');
      setWebsite(user.website || '');
      setCustomTitle(user.custom_title || '');
      setSignature(user.signature || '');
      setEngines(user.engine_tags.join(', '));
      setAiStack(user.ai_stack_tags.join(', '));
      setShowSigs(user.show_signatures);
    }
  }, [user?.id]);

  if (!user) {
    return (
      <div className="max-w-lg mx-auto my-12 hb-card p-8 text-center space-y-3">
        <h1 className="text-lg font-black text-white">Account Settings</h1>
        <button onClick={() => openAuthModal('login')} className="rounded-lg bg-[#c2f538] px-5 py-2 text-xs font-black text-[#141518] cursor-pointer">
          Log In
        </button>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiFetch('/api/auth/preferences', {
        method: 'PATCH',
        body: JSON.stringify({
          bio,
          location,
          website,
          custom_title: customTitle,
          signature,
          engine_tags: engines.split(',').map((s) => s.trim()).filter(Boolean),
          ai_stack_tags: aiStack.split(',').map((s) => s.trim()).filter(Boolean),
          show_signatures: showSigs,
        }),
      });
      await refreshMe();
      toast('Profile & preferences saved!', 'success');
    } catch (err: any) {
      toast(err.message, 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="max-w-3xl mx-auto hb-card p-6 space-y-4">
      <h1 className="text-xl font-black text-white flex items-center gap-2">
        <Settings className="w-5 h-5 text-[#c2f538]" /> Account, Signature & AI Stack Settings
      </h1>

      <ProfilePicture key={user.id} />

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1">Location</label>
          <input value={location} onChange={(e) => setLocation(e.target.value)} className="w-full rounded-lg border border-[#323646] bg-[#111218] px-3 py-2 text-xs text-white" />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1">Website / Studio URL</label>
          <input value={website} onChange={(e) => setWebsite(e.target.value)} className="w-full rounded-lg border border-[#323646] bg-[#111218] px-3 py-2 text-xs text-white" />
        </div>
      </div>

      <div>
        <label className="block text-xs font-bold text-slate-300 mb-1">Bio</label>
        <textarea rows={3} value={bio} onChange={(e) => setBio(e.target.value)} className="w-full rounded-lg border border-[#323646] bg-[#111218] p-3 text-xs text-white" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1">Game Engines (comma separated)</label>
          <input value={engines} onChange={(e) => setEngines(e.target.value)} className="w-full rounded-lg border border-[#323646] bg-[#111218] px-3 py-2 text-xs text-white" />
        </div>
        <div>
          <label className="block text-xs font-bold text-slate-300 mb-1">AI Stack Tags (comma separated)</label>
          <input value={aiStack} onChange={(e) => setAiStack(e.target.value)} className="w-full rounded-lg border border-[#323646] bg-[#111218] px-3 py-2 text-xs text-white" />
        </div>
      </div>

      <div className="rounded-xl border border-sky-500/30 bg-sky-950/15 p-4 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs font-black text-sky-300 flex items-center gap-1.5">
            <Crown className="w-4 h-4" /> Custom Title & Post Signature (Jr. VIP / Verified Studio / Staff)
          </span>
          {!user.role_meta.canUseSignature && (
            <Link to="/upgrades" className="text-[11px] font-bold text-[#c2f538] hover:underline">
              Unlock with Jr. VIP →
            </Link>
          )}
        </div>
        <input
          disabled={!user.role_meta.canUseSignature}
          value={customTitle}
          onChange={(e) => setCustomTitle(e.target.value)}
          placeholder="Custom User Title"
          className="w-full rounded-lg border border-[#323646] bg-[#111218] px-3 py-2 text-xs text-white disabled:opacity-50"
        />
        <textarea
          disabled={!user.role_meta.canUseSignature}
          rows={2}
          value={signature}
          onChange={(e) => setSignature(e.target.value)}
          placeholder="Your post signature (links to your Steam game, devlog, or open-source repo)..."
          className="w-full rounded-lg border border-[#323646] bg-[#111218] p-2.5 text-xs text-white disabled:opacity-50"
        />
      </div>

      <div className="rounded-xl border border-[#c2f538]/25 bg-[#15181b] p-4 space-y-3">
        <div className="text-xs font-black text-[#c2f538] flex items-center gap-1.5">
          <Languages className="w-4 h-4" /> Forum Language &amp; Instant Translation
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">Display Language</label>
            <select
              value={lang}
              onChange={(e) => setLang(e.target.value as LangCode)}
              className="w-full rounded-lg border border-[#323646] bg-[#111218] px-3 py-2 text-xs text-white"
            >
              {SUPPORTED_LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.nativeName} ({l.name})
                </option>
              ))}
            </select>
          </div>
          <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer pt-4">
            <input
              type="checkbox"
              checked={autoTranslate}
              onChange={(e) => setAutoTranslate(e.target.checked)}
              className="accent-[#c2f538]"
            />
            Auto-translate threads &amp; posts (uncheck for Click-to-Translate mode)
          </label>
        </div>
      </div>

      <label className="inline-flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
        <input type="checkbox" checked={showSigs} onChange={(e) => setShowSigs(e.target.checked)} className="accent-[#c2f538]" />
        Display member signatures underneath forum posts
      </label>

      <div className="flex justify-end pt-2">
        <button disabled={saving} type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2f538] px-5 py-2.5 text-xs font-black text-[#141518] cursor-pointer">
          <Save className="w-4 h-4" /> {saving ? 'Saving...' : 'Save Preferences'}
        </button>
      </div>
    </form>
  );
}
