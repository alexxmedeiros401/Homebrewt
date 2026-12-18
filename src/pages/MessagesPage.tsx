import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Mail, Plus, Send } from 'lucide-react';
import { apiFetch, timeAgo } from '../lib/api';
import { useAuth } from '../context/AuthContext';
import { UsernameLink } from '../components/UserBadge';

export function MessagesPage() {
  const { user, openAuthModal, refreshMe, toast } = useAuth();
  const [searchParams] = useSearchParams();

  const [convs, setConvs] = useState<any[]>([]);
  const [activeId, setActiveId] = useState<number | null>(
    searchParams.get('c') ? Number(searchParams.get('c')) : null,
  );
  const [activeDetail, setActiveDetail] = useState<any>(null);
  const [replyText, setReplyText] = useState('');

  const [showCompose, setShowCompose] = useState(Boolean(searchParams.get('to')));
  const [toUser, setToUser] = useState(searchParams.get('to') || '');
  const [subject, setSubject] = useState('');
  const [firstMsg, setFirstMsg] = useState('');

  const loadList = async () => {
    const res = await apiFetch('/api/conversations');
    setConvs(res.conversations || []);
    if (!activeId && res.conversations?.length > 0 && !showCompose) {
      setActiveId(res.conversations[0].id);
    }
  };

  const loadConversation = async (id: number) => {
    const res = await apiFetch(`/api/conversations/${id}`);
    setActiveDetail(res);
    refreshMe();
  };

  useEffect(() => {
    if (user) loadList();
  }, [user?.id]);

  useEffect(() => {
    if (user && activeId) loadConversation(activeId);
  }, [user?.id, activeId]);

  if (!user) {
    return (
      <div className="max-w-lg mx-auto my-12 hb-card p-8 text-center space-y-3">
        <Mail className="w-10 h-10 text-[#c2f538] mx-auto" />
        <h1 className="text-lg font-black text-white">Private Conversations</h1>
        <p className="text-xs text-slate-400">Log in to send and receive private DMs on Homebrewt.com.</p>
        <button
          onClick={() => openAuthModal('login')}
          className="rounded-lg bg-[#c2f538] px-5 py-2 text-xs font-black text-[#141518] cursor-pointer"
        >
          Log In
        </button>
      </div>
    );
  }

  const handleStart = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const r = await apiFetch('/api/conversations', {
        method: 'POST',
        body: JSON.stringify({ recipient: toUser, title: subject, content: firstMsg }),
      });
      toast('Conversation started!', 'success');
      setShowCompose(false);
      setToUser('');
      setSubject('');
      setFirstMsg('');
      await loadList();
      setActiveId(r.id);
    } catch (err: any) {
      toast(err.message, 'error');
    }
  };

  const handleReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeId || !replyText.trim()) return;
    try {
      await apiFetch(`/api/conversations/${activeId}/messages`, {
        method: 'POST',body: JSON.stringify({content:replyText}),
      });
    } catch (e) { toast((e as Error).message,'error'); return; }
    setReplyText('');
    await loadConversation(activeId);
    await loadList();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-black text-white flex items-center gap-2">
          <Mail className="w-5 h-5 text-[#c2f538]" /> Private Conversations
        </h1>
        <button
          onClick={() => setShowCompose((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2f538] px-4 py-2 text-xs font-black text-[#141518] cursor-pointer"
        >
          <Plus className="w-4 h-4" /> New Conversation
        </button>
      </div>

      {showCompose && (
        <form onSubmit={handleStart} className="hb-card p-4 space-y-3 border-[#c2f538]/40">
          <div className="text-xs font-black uppercase text-[#c2f538]">Start New Private Conversation</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <input
              required
              value={toUser}
              onChange={(e) => setToUser(e.target.value)}
              placeholder="Recipient username"
              className="rounded-lg border border-[#323646] bg-[#111218] px-3 py-2 text-xs text-white"
            />
            <input
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Subject..."
              className="rounded-lg border border-[#323646] bg-[#111218] px-3 py-2 text-xs text-white"
            />
          </div>
          <textarea
            required
            rows={3}
            value={firstMsg}
            onChange={(e) => setFirstMsg(e.target.value)}
            placeholder="Write your message..."
            className="w-full rounded-lg border border-[#323646] bg-[#111218] p-3 text-xs text-white"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setShowCompose(false)} className="rounded-lg border border-[#353a4c] px-3.5 py-1.5 text-xs text-slate-300 cursor-pointer">
              Cancel
            </button>
            <button type="submit" className="rounded-lg bg-[#c2f538] px-4 py-1.5 text-xs font-black text-[#141518] cursor-pointer">
              Send Message
            </button>
          </div>
        </form>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 min-h-[480px]">
        {/* Inbox List */}
        <div className="lg:col-span-4 hb-card overflow-hidden divide-y divide-[#252834]">
          {convs.length === 0 ? (
            <div className="p-8 text-center text-xs text-slate-400">No private conversations yet.</div>
          ) : (
            convs.map((c) => (
              <button
                key={c.id}
                onClick={() => setActiveId(c.id)}
                className={`w-full text-left p-3.5 hover:bg-[#1e202a] cursor-pointer ${
                  activeId === c.id ? 'bg-[#222531] border-l-2 border-[#c2f538]' : ''
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white truncate">{c.title}</span>
                  {c.is_unread && <span className="w-2 h-2 rounded-full bg-[#c2f538] shrink-0" />}
                </div>
                <div className="text-[11px] text-slate-400 truncate mt-1">{c.last_message}</div>
                <div className="text-[10px] text-slate-500 mt-1 flex justify-between">
                  <span>{c.participants.map((p: any) => p.username).join(', ')}</span>
                  <span>{timeAgo(c.last_message_at)}</span>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Active Thread */}
        <div className="lg:col-span-8 hb-card flex flex-col justify-between overflow-hidden">
          {activeDetail ? (
            <>
              <div className="px-4 py-3 border-b border-[#282c38] bg-[#1b1d26]">
                <h2 className="text-sm font-black text-white">{activeDetail.conversation.title}</h2>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  Participants: {activeDetail.participants.map((p: any) => p.username).join(', ')}
                </div>
              </div>
              <div className="flex-1 p-4 space-y-3 overflow-y-auto max-h-[420px]">
                {activeDetail.messages.map((m: any) => {
                  const mine = Number(m.user_id) === user.id;
                  return (
                    <div
                      key={m.id}
                      className={`rounded-xl border p-3 text-xs space-y-1 max-w-[85%] ${
                        mine
                          ? 'ml-auto border-[#c2f538]/35 bg-[#c2f538]/[0.08]'
                          : 'border-[#2d3140] bg-[#13151c]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-3">
                        <UsernameLink username={m.author_username} role={m.author_role} />
                        <span className="text-[10px] text-slate-500">{timeAgo(m.created_at)}</span>
                      </div>
                      <p className="text-slate-200 whitespace-pre-wrap leading-relaxed">{m.content}</p>
                    </div>
                  );
                })}
              </div>
              <form onSubmit={handleReply} className="p-3 border-t border-[#282c38] bg-[#14161c] flex gap-2">
                <input
                  value={replyText}
                  onChange={(e) => setReplyText(e.target.value)}
                  placeholder="Write a reply..."
                  className="flex-1 rounded-lg border border-[#323646] bg-[#101116] px-3 py-2 text-xs text-white focus:border-[#c2f538] focus:outline-none"
                />
                <button type="submit" className="inline-flex items-center gap-1.5 rounded-lg bg-[#c2f538] px-4 py-2 text-xs font-black text-[#141518] cursor-pointer">
                  <Send className="w-3.5 h-3.5" /> Send
                </button>
              </form>
            </>
          ) : (
            <div className="p-12 text-center text-xs text-slate-400">Select a conversation or start a new one.</div>
          )}
        </div>
      </div>
    </div>
  );
}
