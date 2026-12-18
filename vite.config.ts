import { MARKETPLACE_RELEASED } from './shared/marketplace';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'hidden-marketplace-links',
      apply: 'build',
      generateBundle() {
        if (MARKETPLACE_RELEASED) return;
        const slugs = ['asset-packs', 'loras-workflows', 'plugins-npcs', 'services-qa', 'disputes'];
        const paths = ['/marketplace', '/marketplace/*', ...slugs.map(slug => '/f/mkt-' + slug)];
        this.emitFile({ type: 'asset', fileName: '_redirects', source: paths.map(p => p + ' / 302!').join('\n') + '\n' });
      },
    },
  ],
  server: {
    port: 5173,
    // Local visit shards and SQLite files must never be served by the development file server.
    fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**', '**/data/**', '**/.netlify/**'] },
    proxy: {
      '/api': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      '/uploads': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      '/sitemap.xml': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      '/sitemap-index.xml': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      '/sitemaps': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      '/llms.txt': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      '/llms-full.txt': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});
