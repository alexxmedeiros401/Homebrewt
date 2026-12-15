import { MARKETPLACE_RELEASED } from '../shared/marketplace';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { Layout } from './components/Layout';
import { ForumHomePage } from './pages/ForumHomePage';
import { BoardsPage } from './pages/BoardsPage';
import { guidePath } from './lib/directory';
import { ForumBoardPage } from './pages/ForumBoardPage';
import { ThreadDetailPage } from './pages/ThreadDetailPage';
import { NewThreadPage } from './pages/NewThreadPage';
import { MarketplacePage } from './pages/MarketplacePage';
import { UpgradesPage } from './pages/UpgradesPage';
import { MediaShowcasePage } from './pages/MediaShowcasePage';
import { BlueprintsPage } from './pages/BlueprintsPage';
import { ToolRadarPage } from './pages/ToolRadarPage';
import { SearchPage, WhatsNewPage } from './pages/WhatsNewAndSearchPages';
import { MembersPage } from './pages/MembersPage';
import { ProfilePage } from './pages/ProfilePage';
import { MessagesPage } from './pages/MessagesPage';
import { BookmarksPage, SettingsPage } from './pages/BookmarksAndSettingsPages';
import { AdminPage } from './pages/AdminPage';

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Layout>
          <Routes>
            <Route path="/" element={<ForumHomePage />} />
            <Route path="/boards" element={<BoardsPage />} />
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
            <Route path="/tools" element={<ToolRadarPage />} />
            <Route path="/members" element={<MembersPage />} />
            <Route path="/u/:username" element={<ProfilePage />} />
            <Route path="/upgrades" element={<UpgradesPage />} />
            <Route path="/marketplace/*" element={MARKETPLACE_RELEASED ? <MarketplacePage /> : <Navigate to="/" replace />} />
            <Route path="/messages" element={<MessagesPage />} />
            <Route path="/bookmarks" element={<BookmarksPage />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="/admin" element={<AdminPage />} />
          </Routes>
        </Layout>
      </AuthProvider>
    </BrowserRouter>
  );
}
