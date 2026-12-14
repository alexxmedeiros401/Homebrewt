import React, { useEffect, useRef, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Bell,
  Bookmark,
  ChevronDown,
  Cpu,
  Crown,
  Film,
  Flame,
  Lock,
  LogOut,
  Mail,
  Megaphone,
  Menu,
  Quote,
  Search,
  Settings,
  ShieldCheck,
  ShoppingBag,
  Sparkles,
  User,
  Users,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiFetch, timeAgo } from '../lib/api';
import { RolePill, UserAvatar } from './UserBadge';
import { AuthModal } from './AuthModal';
import type { NotificationItem } from '../../shared/types';

export function Layout({ children }: { children: React.ReactNode }) {
  const {
    user,
    site,
    unreadNotifications,
    unreadMessages,
    openAuthModal,
    logout,
    demoLogin,
    refreshMe,
    quotes,
    removeQuote,
    clearQuotes,
  } = useAuth();
  const navigate = useNavigate();

  const [searchQuery, setSearchQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [noticeDismissed, setNoticeDismissed] = useState(false);
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Global "/" shortcut to focus search
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (
        e.key === '/' &&
        document.activeElement?.tagName !== 'INPUT' &&
        document.activeElement?.tagName !== 'TEXTAREA'
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const openNotifications = async () => {
    const next = !notifOpen;
    setNotifOpen(next);
    setUserMenuOpen(false);
    if (next && user) {
      try {
        const res = await apiFetch('/api/notifications');
        setNotifications(res.notifications || []);
      } catch {
        // ignore
      }
    }
  };

  const markAllRead = async () => {
    await apiFetch('/api/notifications/read-all', { method: 'POST' });
    setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
    await refreshMe();
  };

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault();
    if (!searchQuery.trim()) return;
    navigate(`/search?q=${encodeURIComponent(searchQuery.trim())}`);
  };

  const navLinks = [
    { to: '/', label: 'Forums', icon: Flame, exact: true },
    { to: '/whats-new', label: "What's New", icon: Sparkles },
    { to: '/media', label: 'Media Hub', icon: Film },
    { to: '/blueprints', label: 'Blueprints', icon: Cpu },
    { to: '/tools', label: 'AI Radar', icon: Megaphone },
    { to: '/members', label: 'Members', icon: Users },
    { to: '/upgrades', label: 'Jr. VIP', icon: Crown },
  ];

  return (
    <div className="min-h-screen flex flex-col bg-[#0f1014] text-[#eef0f6]">
      {/* Primary Top Bar (exact matte #17171a matching the user's logos!) */}
      <header className="sticky top-0 z-50 bg-[#17171a]/95 backdrop-blur-md border-b border-[#2a2d38] shadow-lg">
        <div className="max-w-[1440px] mx-auto px-3 sm:px-5">
          {/* Top Brand + Search + Account Row */}
          <div className="h-15 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMobileMenuOpen((v) => !v)}
                className="lg:hidden p-1.5 rounded-md text-slate-300 hover:bg-white/5 cursor-pointer"
                aria-label="Toggle Menu"
              >
                {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
              </button>
              <Link to="/" className="flex items-center gap-2.5 group shrink-0">
                <img
                  src="/brand/hb-icon-cutout.png"
                  alt="Hb."
                  className="h-7 w-auto sm:hidden transition-transform group-hover:scale-105"
                />
                <img
                  src="/brand/homebrewt-wordmark-cutout.png"
                  alt="Homebrewt.com"
                  className="hidden sm:block h-6 md:h-7 w-auto transition-transform group-hover:brightness-110"
                />
                <span className="hidden xl:inline-flex items-center rounded border border-[#c2f538]/30 bg-[#c2f538]/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#c2f538]">
                  AI Game Dev Forum
                </span>
              </Link>
            </div>

            {/* Global Search */}
            <form onSubmit={handleSearch} className="hidden md:flex flex-1 max-w-md mx-2 relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={searchInputRef}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search threads, prompts, UE5, Godot, members... (Press /)"
                className="w-full rounded-lg border border-[#2f3342] bg-[#101116] pl-9 pr-3 py-1.5 text-xs sm:text-sm text-white placeholder:text-slate-500 focus:border-[#c2f538] focus:outline-none"
              />
            </form>

            {/* Right Actions */}
            <div className="flex items-center gap-2">
              {user ? (
                <>
                  {/* Messages */}
                  <Link
                    to="/messages"
                    className="relative p-2 rounded-lg border border-transparent hover:border-[#323646] hover:bg-[#1f212a] text-slate-300 hover:text-white"
                    title="Private Conversations"
                  >
                    <Mail className="w-4 h-4" />
                    {unreadMessages > 0 && (
                      <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[#c2f538] text-[#141518] text-[10px] font-black flex items-center justify-center">
                        {unreadMessages}
                      </span>
                    )}
                  </Link>

                  {/* Notifications */}
                  <div className="relative">
                    <button
                      onClick={openNotifications}
                      className="relative p-2 rounded-lg border border-transparent hover:border-[#323646] hover:bg-[#1f212a] text-slate-300 hover:text-white cursor-pointer"
                      title="Alerts & Notifications"
                    >
                      <Bell className="w-4 h-4" />
                      {unreadNotifications > 0 && (
                        <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-rose-500 text-white text-[10px] font-black flex items-center justify-center">
                          {unreadNotifications}
                        </span>
                      )}
                    </button>

                    {notifOpen && (
                      <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-[#343848] bg-[#17171a] shadow-2xl overflow-hidden z-50">
                        <div className="flex items-center justify-between px-3.5 py-2.5 border-b border-[#292d3a] bg-[#121318]">
                          <span className="text-xs font-bold uppercase tracking-wider text-white">Alerts</span>
                          <button
                            onClick={markAllRead}
                            className="text-[11px] font-semibold text-[#c2f538] hover:underline cursor-pointer"
                          >
                            Mark all read
                          </button>
                        </div>
                        <div className="max-h-80 overflow-y-auto divide-y divide-[#252834]">
                          {notifications.length === 0 ? (
                            <div className="p-6 text-center text-xs text-slate-400">No alerts yet.</div>
                          ) : (
                            notifications.map((n) => (
                              <Link
                                key={n.id}
                                to={n.link}
                                onClick={async () => {
                                  setNotifOpen(false);
                                  if (!n.is_read) {
                                    await apiFetch(`/api/notifications/${n.id}/read`, { method: 'POST' });
                                    refreshMe();
                                  }
                                }}
                                className={`block px-3.5 py-2.5 hover:bg-[#1f222d] ${!n.is_read ? 'bg-[#c2f538]/[0.05]' : ''}`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div className="text-xs font-semibold text-white">{n.title}</div>
                                  {!n.is_read && <span className="w-2 h-2 rounded-full bg-[#c2f538] shrink-0 mt-1" />}
                                </div>
                                <div className="text-[11px] text-slate-400 line-clamp-2 mt-0.5">{n.message}</div>
                                <div className="text-[10px] text-slate-500 mt-1">{timeAgo(n.created_at)}</div>
                              </Link>
                            ))
                          )}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Account Dropdown */}
                  <div className="relative">
                    <button
                      onClick={() => {
                        setUserMenuOpen((v) => !v);
                        setNotifOpen(false);
                      }}
                      className="flex items-center gap-2 rounded-lg border border-[#2f3342] bg-[#1d1f27] pl-1.5 pr-2.5 py-1 hover:border-[#c2f538]/50 cursor-pointer"
                    >
                      <UserAvatar username={user.username} role={user.role} size="xs" isOnline />
                      <div className="hidden sm:block text-left leading-tight">
                        <div className="text-xs font-bold text-white">{user.username}</div>
                        <div className="text-[10px] text-slate-400">{user.post_count} posts • {user.rank.title}</div>
                      </div>
                      <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
                    </button>

                    {userMenuOpen && (
                      <div className="absolute right-0 mt-2 w-64 rounded-xl border border-[#343848] bg-[#17171a] shadow-2xl overflow-hidden z-50">
                        <div className="p-3.5 border-b border-[#292d3a] bg-[#121318]">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-bold text-white">{user.username}</span>
                            <RolePill role={user.role} />
                          </div>
                          <div className="grid grid-cols-3 gap-1 mt-2.5 text-center">
                            <div className="rounded bg-[#1a1d26] py-1">
                              <div className="text-xs font-bold text-white">{user.post_count}</div>
                              <div className="text-[9px] text-slate-400 uppercase">Posts</div>
                            </div>
                            <div className="rounded bg-[#1a1d26] py-1">
                              <div className="text-xs font-bold text-[#c2f538]">{user.reaction_score}</div>
                              <div className="text-[9px] text-slate-400 uppercase">Reactions</div>
                            </div>
                            <div className="rounded bg-[#1a1d26] py-1">
                              <div className="text-xs font-bold text-sky-300">+{user.reputation_score}</div>
                              <div className="text-[9px] text-slate-400 uppercase">Rep</div>
                            </div>
                          </div>
                        </div>
                        <div className="py-1.5 text-xs">
                          <Link
                            to={`/u/${user.username}`}
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-2.5 px-3.5 py-2 text-slate-200 hover:bg-[#222531]"
                          >
                            <User className="w-4 h-4 text-slate-400" /> My Profile & Stats
                          </Link>
                          <Link
                            to="/bookmarks"
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-2.5 px-3.5 py-2 text-slate-200 hover:bg-[#222531]"
                          >
                            <Bookmark className="w-4 h-4 text-slate-400" /> Bookmarks & Watched
                          </Link>
                          <Link
                            to="/settings"
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-2.5 px-3.5 py-2 text-slate-200 hover:bg-[#222531]"
                          >
                            <Settings className="w-4 h-4 text-slate-400" /> Account, Signature & AI Stack
                          </Link>
                          <Link
                            to="/upgrades"
                            onClick={() => setUserMenuOpen(false)}
                            className="flex items-center gap-2.5 px-3.5 py-2 text-sky-300 hover:bg-[#222531]"
                          >
                            <Crown className="w-4 h-4" /> Membership & Jr. VIP Track
                          </Link>
                          {user.role_meta.isStaff && (
                            <Link
                              to="/admin"
                              onClick={() => setUserMenuOpen(false)}
                              className="flex items-center gap-2.5 px-3.5 py-2 text-rose-300 font-semibold hover:bg-[#222531]"
                            >
                              <ShieldCheck className="w-4 h-4" /> Admin Control Panel (ACP)
                            </Link>
                          )}
                        </div>
                        {/* Quick role switcher for testing */}
                        <div className="border-t border-[#292d3a] px-3 py-2 bg-[#13151b]">
                          <div className="text-[10px] font-bold uppercase tracking-wider text-slate-500 mb-1.5">
                            Quick Test Switch
                          </div>
                          <div className="flex gap-1">
                            {(['FounderAlex', 'VoxelAlchemist', 'FreshBrewer'] as const).map((u) => (
                              <button
                                key={u}
                                onClick={() => {
                                  setUserMenuOpen(false);
                                  demoLogin(u);
                                }}
                                className="flex-1 rounded border border-[#2f3342] bg-[#1a1d26] py-1 text-[10px] font-semibold text-slate-300 hover:border-[#c2f538] hover:text-[#c2f538] cursor-pointer"
                              >
                                {u === 'FounderAlex' ? 'Admin' : u === 'VoxelAlchemist' ? 'Jr.VIP' : 'Newbie'}
                              </button>
                            ))}
                          </div>
                        </div>
                        <button
                          onClick={() => {
                            setUserMenuOpen(false);
                            logout();
                          }}
                          className="w-full flex items-center gap-2.5 px-3.5 py-2.5 text-xs font-semibold text-rose-300 hover:bg-rose-950/30 border-t border-[#292d3a] cursor-pointer"
                        >
                          <LogOut className="w-4 h-4" /> Log Out
                        </button>
                      </div>
                    )}
                  </div>
                </>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => demoLogin('FounderAlex')}
                    className="hidden sm:inline-flex items-center gap-1 rounded-lg border border-[#343848] bg-[#1d1f27] px-2.5 py-1.5 text-xs font-semibold text-slate-300 hover:border-[#c2f538] hover:text-[#c2f538] cursor-pointer"
                    title="Instant 1-click Admin demo session"
                  >
                    <ShieldCheck className="w-3.5 h-3.5" /> Demo Admin
                  </button>
                  <button
                    onClick={() => openAuthModal('login')}
                    className="rounded-lg border border-[#343848] bg-[#1e2028] px-3 py-1.5 text-xs font-bold text-white hover:bg-[#272a36] cursor-pointer"
                  >
                    Log In
                  </button>
                  <button
                    onClick={() => openAuthModal('register')}
                    className="rounded-lg bg-[#c2f538] px-3.5 py-1.5 text-xs font-black text-[#141518] hover:bg-[#d2ff57] cursor-pointer"
                  >
                    Register
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Secondary Forum Navigation Strip (Classic XenForo / BHW Tab Bar) */}
          <nav className="hidden lg:flex items-center justify-between border-t border-[#252834] py-1.5 gap-2">
            <div className="flex items-center gap-1">
              {navLinks.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.exact}
                    className={({ isActive }) =>
                      `inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                        isActive
                          ? 'bg-[#c2f538] text-[#141518]'
                          : 'text-slate-300 hover:bg-[#222530] hover:text-white'
                      }`
                    }
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {item.label}
                  </NavLink>
                );
              })}

              {/* Marketplace Tab — Clearly badged PRE-LAUNCH when not live! */}
              <NavLink
                to="/marketplace"
                className={({ isActive }) =>
                  `inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                    isActive
                      ? 'bg-[#c2f538] text-[#141518]'
                      : 'text-amber-300 hover:bg-amber-400/10'
                  }`
                }
              >
                {site.marketplace_live ? <ShoppingBag className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                Marketplace
                {!site.marketplace_live && (
                  <span className="rounded bg-amber-500/20 border border-amber-400/40 px-1.5 py-0.2 text-[9px] font-black uppercase tracking-wider text-amber-300">
                    Soon
                  </span>
                )}
              </NavLink>

              {user?.role_meta.isStaff && (
                <NavLink
                  to="/admin"
                  className={({ isActive }) =>
                    `inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-bold transition-colors ${
                      isActive
                        ? 'bg-rose-500 text-white'
                        : 'text-rose-300 hover:bg-rose-500/10'
                    }`
                  }
                >
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Admin ACP
                </NavLink>
              )}
            </div>

            <div className="flex items-center gap-2">
              <Link
                to="/new-thread"
                className="inline-flex items-center gap-1.5 rounded-md border border-[#c2f538]/50 bg-[#c2f538]/12 px-3 py-1 text-xs font-bold text-[#c2f538] hover:bg-[#c2f538] hover:text-[#141518] transition-colors"
              >
                + Post New Thread
              </Link>
            </div>
          </nav>
        </div>

        {/* Mobile Nav Drawer */}
        {mobileMenuOpen && (
          <div className="lg:hidden border-t border-[#292c38] bg-[#14151a] px-4 py-3 space-y-2">
            <form onSubmit={handleSearch} className="relative">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search Homebrewt.com..."
                className="w-full rounded-lg border border-[#303444] bg-[#0f1014] pl-9 pr-3 py-2 text-xs text-white"
              />
            </form>
            <div className="grid grid-cols-2 gap-1.5">
              {navLinks.map((item) => (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className="rounded-lg border border-[#292d3a] bg-[#1b1d25] px-3 py-2 text-xs font-bold text-slate-200"
                >
                  {item.label}
                </Link>
              ))}
              <Link
                to="/marketplace"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-xs font-bold text-amber-300"
              >
                Marketplace {!site.marketplace_live ? '(Pre-Launch)' : ''}
              </Link>
              <Link
                to="/new-thread"
                onClick={() => setMobileMenuOpen(false)}
                className="rounded-lg bg-[#c2f538] px-3 py-2 text-xs font-black text-[#141518] text-center"
              >
                + New Thread
              </Link>
            </div>
          </div>
        )}
      </header>

      {/* Global Site Notice Banner */}
      {site.global_notice && !noticeDismissed && (
        <div className="bg-[#1b1f17] border-b border-[#c2f538]/25">
          <div className="max-w-[1440px] mx-auto px-4 py-2 flex items-center justify-between gap-3 text-xs text-[#e3ff94]">
            <div className="flex items-center gap-2 min-w-0">
              <Megaphone className="w-4 h-4 text-[#c2f538] shrink-0" />
              <span className="truncate sm:whitespace-normal">{site.global_notice}</span>
            </div>
            <button
              onClick={() => setNoticeDismissed(true)}
              className="text-slate-400 hover:text-white shrink-0 cursor-pointer"
              title="Dismiss notice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-3 sm:px-5 py-5">{children}</main>

      {/* Persistent Floating Multi-Quote Dock (Classic XenForo/BHW Power Feature) */}
      {quotes.length > 0 && (
        <div className="fixed bottom-4 left-4 z-40 rounded-xl border border-[#c2f538]/50 bg-[#17171a]/95 backdrop-blur-md shadow-2xl px-4 py-3 max-w-sm">
          <div className="flex items-center justify-between gap-3 mb-2">
            <span className="text-xs font-bold text-[#c2f538] flex items-center gap-1.5">
              <Quote className="w-3.5 h-3.5" /> Multi-Quote Tray ({quotes.length})
            </span>
            <button onClick={clearQuotes} className="text-[11px] text-slate-400 hover:text-rose-300 cursor-pointer">
              Clear All
            </button>
          </div>
          <div className="space-y-1 max-h-28 overflow-y-auto">
            {quotes.map((q) => (
              <div key={q.postId} className="flex items-center justify-between gap-2 text-[11px] text-slate-300">
                <span className="truncate">
                  #{q.postNumber} by <strong>{q.authorUsername}</strong>
                </span>
                <button
                  onClick={() => removeQuote(q.postId)}
                  className="text-slate-500 hover:text-rose-300 cursor-pointer"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
          <div className="text-[10px] text-slate-400 mt-1.5">
            Click <strong>"Insert {quotes.length} Quotes"</strong> inside any thread reply composer.
          </div>
        </div>
      )}

      {/* Footer */}
      <footer className="border-t border-[#252834] bg-[#141519] mt-10">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 py-7 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <img src="/brand/hb-icon-cutout.png" alt="Hb." className="h-6 w-auto" />
            <div>
              <div className="text-xs font-bold text-white">Homebrewt.com — The #1 AI-First Video Game Development Forum</div>
              <div className="text-[11px] text-slate-500">
                Built for serious builders shipping AI-powered games • True forum architecture • Not Reddit.
              </div>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-4 text-xs text-slate-400">
            <Link to="/upgrades" className="hover:text-[#c2f538]">Jr. VIP & Ranks</Link>
            <Link to="/blueprints" className="hover:text-[#c2f538]">Prompt Blueprints</Link>
            <Link to="/media" className="hover:text-[#c2f538]">Media Showcase</Link>
            <Link to="/tools" className="hover:text-[#c2f538]">AI Stack Radar</Link>
            <Link to="/marketplace" className="hover:text-amber-300">
              Marketplace {!site.marketplace_live ? '(Pre-Launch)' : ''}
            </Link>
          </div>
        </div>
      </footer>

      <AuthModal />
    </div>
  );
}
