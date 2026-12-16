import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import cookieParser from 'cookie-parser';
import { collect } from './lib/analytics-collect.ts';
import cors from 'cors';
import { getStore } from '@netlify/blobs';
import { IS_NETLIFY, UPLOADS_DIR } from './lib/db.ts';
import { attachAuth } from './lib/auth.ts';
import authRoutes from './routes/auth.ts';
import forumRoutes from './routes/forums.ts';
import discussionRoutes from './routes/discussions.ts';
import threadRoutes from './routes/threads.ts';
import communityRoutes from './routes/community.ts';
import marketplaceRoutes from './routes/marketplace.ts';
import adminRoutes from './routes/admin.ts';
import translateRoutes from './routes/translate.ts';
import seoRoutes from './routes/seo.ts';
import { renderSsrPage } from './lib/ssr.ts';
import { MARKETPLACE_RELEASED } from '../shared/marketplace.ts';

export function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  // The forum and its API share an origin, including through Vite's development proxy.
  app.use(cors({ origin: process.env.HOMEBREWT_ORIGIN?.trim().replace(/\/$/, '') || false, credentials: true }));
  app.use(cookieParser());
  if (!IS_NETLIFY) {
    app.post('/api/analytics/collect', express.text({ type: 'application/json', limit: '4kb' }), async (req, res) => {
      const headers = new Headers();
      for (const name of ['origin','content-type','user-agent','sec-gpc','dnt']) headers.set(name, req.get(name) || '');
      res.status(await collect(req.body || '', headers, '', true)).end();
    });
  }
  app.use(express.json({ limit: '10mb' }));

  // Normalize Netlify Function invocation path prefixes cleanly
  app.use((req, _res, next) => {
    if (req.url.startsWith('/.netlify/functions/api')) {
      req.url = req.url.replace(/^\/\.netlify\/functions\/api/, '') || '/';
    }
    next();
  });

  app.use(attachAuth);

  // Serve dynamic user uploads from Netlify Blobs when running on Netlify
  if (IS_NETLIFY) {
    app.get('/uploads/:filename', async (req, res) => {
      try {
        const key = path.basename(String(req.params.filename));
        const store = getStore({ name: 'homebrewt-uploads', consistency: 'strong' });
        const entry = await store.getWithMetadata(key, { type: 'arrayBuffer' });
        if (!entry || !entry.data) {
          res.status(404).json({ error: 'Upload not found.' });
          return;
        }
        const ct = String((entry.metadata as any)?.contentType || 'application/octet-stream');
        res.setHeader('Content-Type', ct);
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.send(Buffer.from(entry.data as ArrayBuffer));
      } catch (err) {
        console.error('[Uploads Blob Error]', err);
        res.status(500).json({ error: 'Failed to serve upload' });
      }
    });
  } else {
    // Local static uploads with HTTP Range streaming (user uploads + seeded showcase assets)
    app.use(
      '/uploads',
      express.static(UPLOADS_DIR, {
        acceptRanges: true,
        maxAge: '7d',
      }),
    );
    app.use(
      '/uploads',
      express.static(path.resolve(process.cwd(), 'public', 'uploads'), {
        acceptRanges: true,
        maxAge: '7d',
      }),
    );
  }

  app.get('/api/health', (_req, res) =>
    res.json({ ok: true, name: 'Homebrewt.com API', runtime: IS_NETLIFY ? 'netlify' : 'local' }),
  );
  app.use('/api/auth', authRoutes);
  app.use('/api', forumRoutes);
  app.use('/api', discussionRoutes);
  app.use('/api', threadRoutes);
  app.use('/api', communityRoutes);
  if (MARKETPLACE_RELEASED) app.use('/api/marketplace', marketplaceRoutes);
  else {
    app.use(['/api/marketplace', '/api/admin/marketplace'], (_req, res) => {
      res.status(404).json({ error: 'Not found.' });
    });
  }
  app.use('/api/admin', adminRoutes);
  app.use('/api/translate', translateRoutes);
  app.use('/', seoRoutes);

  // Serve static files locally (Netlify CDN serves dist/* directly before fallback)
  if (!IS_NETLIFY) {
    const DIST_DIR = path.resolve(process.cwd(), 'dist');
    const PUBLIC_DIR = path.resolve(process.cwd(), 'public');
    if (fs.existsSync(DIST_DIR)) {
      app.use(express.static(DIST_DIR, { index: false }));
    }
    if (fs.existsSync(PUBLIC_DIR)) {
      app.use(express.static(PUBLIC_DIR, { index: false }));
    }
  }

  // Universal SSR HTML + JSON-LD + true 404/403 status handler for both local & Netlify
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/uploads/')) {
      next();
      return;
    }
    renderSsrPage(req, res);
  });

  app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('[API Error]', err);
    res.status(err?.status || 500).json({ error: err?.message || 'Internal server error' });
  });

  return app;
}
