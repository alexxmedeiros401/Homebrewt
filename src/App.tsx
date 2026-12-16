import { MARKETPLACE_RELEASED } from '../shared/marketplace';
import { BrowserRouter, Link, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { TranslationProvider } from './context/TranslationContext';
import { Layout } from './components/Layout';
import { ForumHomePage } from './pages/ForumHomePage';
import { HomePage } from './pages/CombinedHomePage';
import { BoardsPage } from './pages/BoardsPage';
import { guidePath } from './lib/directory';
import { ForumBoardPage } from './pages/ForumBoardPage';
import { ThreadDetailPage } from './pages/ThreadDetailPage';
import { NewThreadPage } from './pages/NewThreadPage';
import { MarketplacePage } from './pages/MarketplacePage';
import { UpgradesPage } from './pages/UpgradesPage';
import { MediaShowcasePage } from './pages/MediaShowcasePage';
import { BlueprintsPage } from './pages/BlueprintsPage';
import { BlueprintDetailPage } from './pages/BlueprintDetailPage';
import { ToolRadarPage } from './pages/ToolRadarPage';
import { ToolComparisonPage, ToolDetailPage } from './pages/ToolDetailPage';
import { RuleDetailPage, RulesIndexPage } from './pages/RulesPage';
import {
  AboutPage,
  BenchmarkDetailPage,
  BenchmarksIndexPage,
  GuideDetailPage,
  GuidesIndexPage,
} from './pages/GuidesAndBenchmarksPages';
import { SearchPage, WhatsNewPage } from './pages/WhatsNewAndSearchPages';
import { MembersPage } from './pages/MembersPage';
import { ProfilePage } from './pages/ProfilePage';
import { MessagesPage } from './pages/MessagesPage';
import { BookmarksPage, SettingsPage } from './pages/BookmarksAndSettingsPages';
import { AdminPage } from './pages/AdminPage';

function NotFoundPage() {
  return (
    <div className="hb-card p-8 text-center space-y-3">
      <h1 className="text-2xl font-black text-white">404 — Page Not Found</h1>
      <p className="text-sm text-slate-400">
        That page does not exist on Homebrewt.com. Jump back into active AI game dev discussions or browse our
        playbooks.
      </p>
      <div className="flex items-center justify-center gap-3 pt-1">
        <Link to="/" className="rounded-lg bg-[#c2f538] px-4 py-2 text-xs font-black text-[#121316]">
          Latest Posts
        </Link>
        <Link to="/guides" className="rounded-lg border border-[#32374a] px-4 py-2 text-xs font-bold text-slate-200">
          Guides &amp; Rules
        </Link>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <TranslationProvider>
          <Layout>
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/boards" element={<BoardsPage />} />
            <Route path="/boards/category/:category" element={<BoardsPage />} />
            <Route path="/boards/:topic" element={<ForumHomePage />} />
            <Route path="/explore/:channel" element={<ForumHomePage />} />
            <Route path="/start" element={<Navigate to={guidePath} replace />} />
            <Route path="/f/:slug" element={<ForumBoardPage />} />
            <Route path="/t/:slug" element={<ThreadDetailPage />} />
            <Route path="/new-thread" element={<NewThreadPage />} />
            <Route path="/whats-new" element={<WhatsNewPage />} />
            <Route path="/search" element={<SearchPage />} />
            <Route path="/media" element={<MediaShowcasePage />} />
            <Route path="/blueprints" element={<BlueprintsPage />} />
            <Route path="/blueprints/:slug" element={<BlueprintDetailPage />} />
            <Route path="/tools" element={<ToolRadarPage />} />
            <Route path="/tools/compare/:slug" element={<ToolComparisonPage />} />
            <Route path="/tools/:slug" element={<ToolDetailPage />} />
            <Route path="/rules" element={<RulesIndexPage />} />
            <Route path="/rules/:slug" element={<RuleDetailPage />} />
            <Route path="/guides" element={<GuidesIndexPage />} />
            <Route path="/guides/:slug" element={<GuideDetailPage />} />
            <Route path="/benchmarks" element={<BenchmarksIndexPage />} />
            <Route path="/benchmarks/:slug" element={<BenchmarkDetailPage />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/members" element={<MembersPage />} />
            <Route path="/u/:username" element={<ProfilePage />} />
            <Route path="/upgrades" element={<UpgradesPage />} />
            <Route path="/marketplace/*" element={MARKETPLACE_RELEASED ? <MarketplacePage /> : <Navigate to="/" replace />} />
            <Route path="/messages" element={<MessagesPage />} />
            <Route path="/bookmarks" element={<BookmarksPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
          </Layout>
        </TranslationProvider>
      </AuthProvider>
    </BrowserRouter>
  );
}
