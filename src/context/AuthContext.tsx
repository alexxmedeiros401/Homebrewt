import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiFetch } from '../lib/api';
import type { UserSummary } from '../../shared/types';

export interface SiteInfo {
  name: string;
  tagline: string;
  global_notice: string;
  marketplace_live: boolean;
  registration_open: boolean;
  direct_media?: boolean;
  turnstile_key?: string | null;
  email_signup?: boolean;
  analytics_enabled?: boolean;
  social_providers: ('google' | 'apple')[];
  translation_enabled?: boolean;
  translation_model?: string;
}

export interface AuthedUser extends UserSummary {
  email: string;
  show_signatures: boolean;
  density_mode: string;
}

export interface QuotedSnippet {
  postId: number;
  postNumber: number;
  authorUsername: string;
  threadTitle: string;
  content: string;
}

export interface ToastMsg {
  id: string;
  text: string;
  tone: 'success' | 'error' | 'info';
}

interface AuthContextValue {
  user: AuthedUser | null;
  site: SiteInfo;
  loading: boolean;
  unreadNotifications: number;
  unreadMessages: number;
  refreshMe: () => Promise<void>;
  demoLogin: (username: string) => Promise<void>;
  logout: () => Promise<void>;
  authModalOpen: boolean;
  authModalTab: 'login' | 'register';
  openAuthModal: (tab?: 'login' | 'register') => void;
  closeAuthModal: () => void;
  quotes: QuotedSnippet[];
  toggleQuote: (q: QuotedSnippet) => void;
  clearQuotes: () => void;
  removeQuote: (postId: number) => void;
  toast: (text: string, tone?: 'success' | 'error' | 'info') => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const DEFAULT_SITE: SiteInfo = {
  name: 'Homebrewt.com',
  tagline: 'AI Game Dev & Vibe Coding Games Community',
  global_notice: '',
  marketplace_live: false,
  registration_open: true,
  social_providers: [],
  translation_enabled: false,
  translation_model: 'gemini-3.1-flash-lite',
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<AuthedUser | null>(null);
  const [site, setSite] = useState<SiteInfo>(DEFAULT_SITE);
  const [loading, setLoading] = useState(true);
  const [unreadNotifications, setUnreadNotifications] = useState(0);
  const [unreadMessages, setUnreadMessages] = useState(0);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<'login' | 'register'>('login');
  const [toasts, setToasts] = useState<ToastMsg[]>([]);
  const [quotes, setQuotes] = useState<QuotedSnippet[]>(() => {
    try {
      const saved = localStorage.getItem('hb_multiquote');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('hb_multiquote', JSON.stringify(quotes));
    } catch {
      // ignore storage quota errors
    }
  }, [quotes]);

  const toast = useCallback((text: string, tone: 'success' | 'error' | 'info' = 'info') => {
    const id = `${Date.now()}-${Math.random()}`;
    setToasts((prev) => [...prev.slice(-3), { id, text, tone }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      const data = await apiFetch('/api/auth/me');
      setUser(data.user ?? null);
      if (data.site) setSite(data.site);
      setUnreadNotifications(Number(data.unread_notifications || 0));
      setUnreadMessages(Number(data.unread_messages || 0));
    } catch {
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshMe();
    const timer = setInterval(() => {
      refreshMe();
    }, 30000);
    return () => clearInterval(timer);
  }, [refreshMe]);

  const demoLogin = useCallback(
    async (username: string) => {
      const data = await apiFetch('/api/auth/demo-login', {
        method: 'POST',
        body: JSON.stringify({ username }),
      });
      setUser(data.user);
      setAuthModalOpen(false);
      toast(`Switched session to ${data.user.username} (${data.user.role_meta.label})`, 'success');
      await refreshMe();
    },
    [refreshMe, toast],
  );

  const logout = useCallback(async () => {
    await apiFetch('/api/auth/logout', { method: 'POST' });
    setUser(null);
    setUnreadNotifications(0);
    setUnreadMessages(0);
    toast('Logged out of Homebrewt.com', 'info');
  }, [toast]);

  const openAuthModal = useCallback((tab: 'login' | 'register' = 'login') => {
    setAuthModalTab(tab);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => setAuthModalOpen(false), []);

  const toggleQuote = useCallback(
    (q: QuotedSnippet) => {
      setQuotes((prev) => {
        const exists = prev.some((x) => x.postId === q.postId);
        if (exists) {
          toast(`Removed post #${q.postNumber} from Multi-Quote`, 'info');
          return prev.filter((x) => x.postId !== q.postId);
        }
        toast(`Added post #${q.postNumber} by ${q.authorUsername} to Multi-Quote`, 'success');
        return [...prev, q];
      });
    },
    [toast],
  );

  const removeQuote = useCallback((postId: number) => {
    setQuotes((prev) => prev.filter((x) => x.postId !== postId));
  }, []);

  const clearQuotes = useCallback(() => setQuotes([]), []);

  return (
    <AuthContext.Provider
      value={{
        user,
        site,
        loading,
        unreadNotifications,
        unreadMessages,
        refreshMe,
        demoLogin,
        logout,
        authModalOpen,
        authModalTab,
        openAuthModal,
        closeAuthModal,
        quotes,
        toggleQuote,
        clearQuotes,
        removeQuote,
        toast,
      }}
    >
      {children}
      {/* Toast Notifications Container */}
      <div className="fixed bottom-4 right-4 z-[90] flex flex-col gap-2 max-w-sm pointer-events-none">
        {toasts.map((t) => (
          <div
            key={t.id}
            className={`pointer-events-auto rounded-lg border px-4 py-2.5 text-sm font-medium shadow-2xl backdrop-blur-md transition-all ${
              t.tone === 'success'
                ? 'border-[#c2f538]/50 bg-[#171a14]/95 text-[#dcff7a]'
                : t.tone === 'error'
                  ? 'border-rose-500/50 bg-[#231216]/95 text-rose-200'
                  : 'border-[#3a3e4f] bg-[#1b1d24]/95 text-slate-100'
            }`}
          >
            {t.text}
          </div>
        ))}
      </div>
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
