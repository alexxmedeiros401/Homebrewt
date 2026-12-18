import { useEffect, useLayoutEffect, useState, type ReactNode } from 'react';
import { AnalyticsChoice } from './AnalyticsChoice';
import { Link, useLocation, useNavigate, useNavigationType } from 'react-router-dom';
import {
  ArrowRight,
  BarChart3,
  Bell,
  Bookmark,
  BookOpen,
  ChevronRight,
  Compass,
  Crown,
  Film,
  Globe,
  Info,
  LayoutGrid,
  LogOut,
  Mail,
  Menu,
  MessagesSquare,
  Plus,
  Quote,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Terminal,
  User,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useTranslation } from '../context/TranslationContext';
import { apiFetch, timeAgo } from '../lib/api';
import { guidePath, topics, byTopic, boardIcons, forumsPath, sections, platforms, supportsPlatform } from '../lib/directory';
import { AuthModal } from './AuthModal';
import { ForumDialog } from './ForumDialog';
import { LanguageDialogBody, LanguageSuggestionBar } from './LanguageSelector';
import { Portrait } from './PixelArt';
import type { NotificationItem } from '../../shared/types';

function SearchFields({ close }: { close: () => void }) {
  const [input, setInput] = useState('');
  const { t, tCategory } = useTranslation();
  const location = useLocation();
  const platform = platforms.find(p => new URLSearchParams(location.search).get('platform') === p) || '';
  const navigate = useNavigate();
  const q = input.toLowerCase().trim();
  const match = (s: string) => q.split(/\s+/).every((word) => s.toLowerCase().includes(word));
  return (
    <>
      <form
        className="quicksearch"
        onSubmit={(e) => {
          e.preventDefault();
          if (q) {
            navigate('/search?q=' + encodeURIComponent(input.trim()));
            close();
          }
        }}
      >
        <input
          data-focus
          aria-label={t('nav_search_placeholder')}
          type="search"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={t('nav_search_placeholder')}
        />
        <button aria-label="Search all threads" type="submit" className="primary">
          <Search size={19} />
        </button>
      </form>
      <div className="dialog-links">
        {q ? (
          <>
            {platforms.filter(match).map((x) => (
              <Link onClick={close} key={x} to={forumsPath(x)}>
                <LayoutGrid size={17} />
                {x} games
              </Link>
            ))}
            {topics
              .filter(t => supportsPlatform(t, platform))
              .map(t => ({ t, subject: t.topics.find(s => supportsPlatform(t, platform, s) && match(s)) }))
              .filter(({ t, subject }) =>
                subject ||
                match([t.name, t.fullName, t.aliases, sections[t.group].title, tCategory(sections[t.group].id, sections[t.group].title)].join(' '))
              )
              .map(({ t, subject }) => {
                const Icon = boardIcons[t.icon];
                const pick = !match(t.name) ? subject : undefined;
                return (
                  <Link onClick={close} key={t.id} to={byTopic(t.id, platform, pick)}>
                    <Icon size={17} color={t.tint} />
                    {t.name}{pick && ' › ' + pick}
                  </Link>
                );
              })}
            <Link onClick={close} to={'/search?q=' + encodeURIComponent(q)}>
              <Search size={17} />
              Search all posts for “{input}”
            </Link>
          </>
        ) : (
          <>
            <Link onClick={close} to={forumsPath(platform)}>
              <LayoutGrid size={17} />
              {t('nav_forums')}
            </Link>
            <Link onClick={close} to={guidePath}>
              <Compass size={17} />
              Beginner guide
            </Link>
            <Link onClick={close} to="/boards/hello">
              <Users size={17} />
              Introductions
            </Link>
            <Link onClick={close} to="/search">
              <Search size={17} />
              Advanced search
            </Link>
          </>
        )}
      </div>
    </>
  );
}

const navItems = [
  { to: '/', title: 'Latest', Icon: MessagesSquare },
  { to: '/#forums', title: 'Forums', Icon: LayoutGrid },
  { to: '/whats-new', title: "What's new", Icon: Sparkles },
  { to: '/media', title: 'Showcase', Icon: Film },
  { to: '/guides', title: 'Vibe coding & MCP guides', Icon: Compass },
  { to: '/rules', title: 'CLAUDE.md & .cursorrules', Icon: Terminal },
  { to: '/blueprints', title: 'Prompt blueprints', Icon: BookOpen },
  { to: '/tools', title: 'AI tools & comparisons', Icon: Wrench },
  { to: '/benchmarks', title: 'LLM & 3D benchmarks', Icon: BarChart3 },
  { to: '/members', title: 'Members', Icon: Users },
  { to: '/upgrades', title: 'Membership & ranks', Icon: Crown },
  { to: '/about', title: 'About Homebrewt', Icon: Info },
];

export function Layout({ children }: { children: ReactNode }) {
  const {
    user,
    site,
    unreadNotifications,
    unreadMessages,
    openAuthModal,
    logout,
    refreshMe,
    quotes,
    removeQuote,
    clearQuotes,
    toast,
    authModalOpen,
  } = useAuth();
  const { lang, langMeta, t } = useTranslation();
  const location = useLocation();
  const type = useNavigationType();
  const [panel, setPanel] = useState('');
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [dismissed, setDismissed] = useState(false);
  const close = () => setPanel('');
  const path = location.pathname;
  const [atForums, setAtForums] = useState(false);
  const directory = path.startsWith('/boards') || path.startsWith('/explore') || (path === '/' && atForums);
  const params = new URLSearchParams(location.search);
  const scope = platforms.find(p => params.get('platform') === p) || '';
  const combined = path === '/' && params.get('view') !== 'all' && !['newest', 'latest'].includes(params.get('order') || '');
  const latestPath = combined ? '/' + location.search : scope ? '/?platform=' + scope : '/';
  const directoryPath = latestPath + '#forums';
  useEffect(() => {
    const forums = document.getElementById('forums');
    if (!forums) { setAtForums(false); return; }
    const track = () => setAtForums(window.scrollY > 20 && forums.getBoundingClientRect().top <= (document.querySelector('.forum-head')?.getBoundingClientRect().bottom || 0) + 14);
    track();
    window.addEventListener('scroll', track, { passive: true });
    return () => window.removeEventListener('scroll', track);
  }, [location.key]);
  const logged = !!user;
  useLayoutEffect(() => {
    close();
    if (type !== 'POP' && !(path === '/' && location.hash)) window.scrollTo(0, 0);
  }, [path, location.key, location.hash, type]);
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (
        e.key === '/' &&
        !e.altKey &&
        !e.ctrlKey &&
        !e.metaKey &&
        !authModalOpen &&
        !document.querySelector('dialog[open]') &&
        !(e.target as HTMLElement).closest('input,textarea,select,[contenteditable]')
      ) {
        e.preventDefault();
        setPanel('Search Homebrewt');
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [authModalOpen]);
  async function alerts() {
    setPanel('Notifications');
    try {
      setNotifications((await apiFetch('/api/notifications')).notifications);
    } catch {
      toast('Could not load notifications', 'error');
    }
  }
  async function markAllRead() {
    try {
      await apiFetch('/api/notifications/read-all', { method: 'POST' });
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      await refreshMe();
    } catch {
      toast('Could not mark notifications read', 'error');
    }
  }
  function auth(tab: 'register' | 'login') {
    close();
    openAuthModal(tab);
  }
  const extraNotice =
    site.global_notice &&
    !site.global_notice.startsWith('Welcome to Homebrewt.com — The home of AI-first game development.');
  const resources = panel === 'Resources';
  return (
    <div className="min-h-screen flex flex-col">
      <header className="brew forum-head">
        <Link to={guidePath} className="btnlink startstripe">
          <Compass size="1.1em" aria-hidden="true" />
          <span>
            {t('start_banner_prefix')} <strong>{t('start_banner_cta')}</strong>
          </span>
          <ArrowRight size="1em" aria-hidden="true" />
        </Link>
        <div className="newhead">
          <div className="inset">
            <Link to="/" className="brand" aria-label="Homebrewt home">
              <img src="/brand/homebrewt-wordmark-cutout.png" className="wordmark" alt="Homebrewt.com" />
            </Link>
            <nav className="mainlinks" aria-label="Main navigation">
              <Link className={'btnlink ' + (path === '/' && !directory ? 'on' : '')} to={latestPath}>
                {t('nav_latest')}
              </Link>
              <Link className={'btnlink ' + (directory ? 'on' : '')} to={directoryPath}>
                {t('nav_forums')}
              </Link>
              <Link className={'btnlink ' + (path === '/media' ? 'on' : '')} to="/media">
                {t('nav_showcase')}
              </Link>
              <button className="largenav" onClick={() => setPanel('Resources')}>
                {t('nav_resources')}
              </button>
            </nav>
            <Link className="mobile-boards" to={directory ? latestPath : directoryPath}>
              {directory ? t('nav_latest') : t('nav_forums')}
            </Link>
            <div className="headtools">
              <button
                className={'langtrigger ' + (lang !== 'en' ? 'active' : '')}
                aria-label={`${t('lang_dialog_title')}: ${langMeta.nativeName}`}
                title={`${t('lang_dialog_title')} (${langMeta.nativeName})`}
                onClick={() => setPanel('Language')}
              >
                <Globe size={18} />
                <span className="langcode">{langMeta.shortCode}</span>
                {lang !== 'en' && <i className="langdot" aria-hidden="true" />}
              </button>
              <button
                className="chromeicon"
                aria-label="Search forums"
                onClick={() => setPanel('Search Homebrewt')}
              >
                <Search size={20} />
              </button>
              <Link to="/bookmarks" className="btnlink chromeicon saved-link" aria-label="Saved threads">
                <Bookmark size={19} />
              </Link>
              {user ? (
                <>
                  <Link className="btnlink chromeicon mail-link" to="/messages" aria-label="Messages">
                    <Mail size={19} />
                    {unreadMessages > 0 && <i />}
                  </Link>
                  <button className="chromeicon" aria-label="Notifications" onClick={alerts}>
                    <Bell size={19} />
                    {unreadNotifications > 0 && <i />}
                  </button>
                  <button className="show-profile" aria-label="Account" onClick={() => setPanel('Account')}>
                    <Portrait name={user.username} url={user.avatar_url} size={31} />
                  </button>
                </>
              ) : (
                <button
                  className="headerjoin"
                  onClick={() => auth(site.registration_open ? 'register' : 'login')}
                >
                  {site.registration_open ? t('nav_join_free') : t('nav_log_in')}
                </button>
              )}
              <button
                className="chromeicon moremenu"
                aria-label="Open navigation"
                onClick={() => setPanel('Explore Homebrewt')}
              >
                <Menu size={21} />
                {unreadMessages > 0 && <i />}
              </button>
            </div>
          </div>
        </div>
        {panel && (
          <ForumDialog title={panel === 'Language' ? t('lang_dialog_title') : panel} close={close}>
            {panel === 'Language' ? (
              <LanguageDialogBody close={close} />
            ) : panel === 'Search Homebrewt' ? (
              <SearchFields close={close} />
            ) : panel === 'Notifications' ? (
              <div className="dialog-links">
                <button onClick={markAllRead}>Mark all read</button>
                {!notifications.length && <p className="fine">No notifications yet.</p>}
                {notifications.map((n) => (
                  <Link key={n.id} to={n.link || '/'}>
                    <span>
                      {!n.is_read ? '● ' : ''}
                      {n.title}
                      <small className="fine block">
                        {n.message} · {timeAgo(n.created_at)}
                      </small>
                    </span>
                  </Link>
                ))}
              </div>
            ) : (
              <div className="dialog-links">
                {!resources &&
                  (user ? (
                    <Link to={'/u/' + encodeURIComponent(user.username)}>
                      <Portrait name={user.username} url={user.avatar_url} size={29} />
                      {user.username} · {user.rank.title}
                    </Link>
                  ) : (
                    <div className="row">
                      <button className="secondary" onClick={() => auth('login')}>
                        Log in
                      </button>
                      {site.registration_open && (
                        <button className="primary" onClick={() => auth('register')}>
                          Join free
                        </button>
                      )}
                    </div>
                  ))}
                {!resources && (
                  <button onClick={() => setPanel('Language')}>
                    <Globe size={17} />
                    {t('lang_dialog_title')} · {langMeta.nativeName}
                    <ChevronRight className="ml-auto" size={15} />
                  </button>
                )}
                {!resources && (
                  <Link to="/new-thread">
                    <Plus size={17} />
                    {t('nav_new_thread')}
                  </Link>
                )}
                {navItems
                  .filter((item, i) => panel !== 'Account' && (!resources || i >= 3))
                  .map(({ to, title, Icon }) => (
                    <Link key={to} to={to}>
                      <Icon size={17} />
                      {title}
                      <ChevronRight className="ml-auto" size={15} />
                    </Link>
                  ))}
                <Link to="/bookmarks">
                  <Bookmark size={17} />
                  Bookmarks & watching
                </Link>
                {logged && !resources && (
                  <>
                    <Link to="/messages">
                      <Mail size={17} />
                      Messages {unreadMessages || ''}
                    </Link>
                    <button onClick={alerts}>
                      <Bell size={17} />
                      Notifications {unreadNotifications || ''}
                    </button>
                    <Link to="/settings">
                      <Settings size={17} />
                      Settings
                    </Link>
                    {user?.role_meta.isStaff && (
                      <Link to="/admin">
                        <ShieldCheck size={17} />
                        Administration
                      </Link>
                    )}
                    <button
                      onClick={() => {
                        close();
                        void logout();
                      }}
                    >
                      <LogOut size={17} />
                      Log out
                    </button>
                  </>
                )}
              </div>
            )}
          </ForumDialog>
        )}
      </header>
      {extraNotice && !dismissed && (
        <aside className="flex gap-2 justify-center p-2 text-sm bg-[#212b19]">
          {site.global_notice}
          <button aria-label="Dismiss notice" onClick={() => setDismissed(true)}>
            <X size={18} />
          </button>
        </aside>
      )}
      <LanguageSuggestionBar />
      <main className={directory || path === '/' ? 'flex-1' : 'site-page flex-1'}>{children}</main>
      {/* Persistent Floating Multi-Quote Dock (Classic XenForo/BHW Power Feature) */}
      {quotes.length > 0 && (
        <div className="fixed bottom-4 left-4 z-40 rounded-xl border border-[#c2f538]/50 bg-[#17171a]/95 backdrop-blur-md shadow-2xl px-4 py-3 max-w-sm">
          <div className="flex items-center justify-between gap-3 mb-2">
            <span className="text-xs font-bold text-[#c2f538] flex items-center gap-1.5">
              <Quote className="w-3.5 h-3.5" /> Multi-Quote Tray ({quotes.length})
            </span>
            <button
              onClick={clearQuotes}
              className="text-[11px] text-slate-400 hover:text-rose-300 cursor-pointer"
            >
              Clear All
            </button>
          </div>
          <div className="space-y-1 max-h-28 overflow-y-auto">
            {quotes.map((q) => (
              <div
                key={q.postId}
                className="flex items-center justify-between gap-2 text-[11px] text-slate-300"
              >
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

      <footer className="site-footer">
        <Link to="/guides">Guides</Link>
        <Link to="/rules">Agent rules</Link>
        <Link to="/tools">AI tools</Link>
        <Link to="/blueprints">Blueprints</Link>
        <Link to="/benchmarks">Benchmarks</Link>
        <Link to="/members">Members</Link>
        <Link to="/about">About</Link>
        <a href="/llms.txt">llms.txt</a>
        <AnalyticsChoice />
      </footer>
      <AuthModal />
    </div>
  );
}
