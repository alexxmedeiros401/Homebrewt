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
import mediaRoutes, { mediaOrigin, publicLegacy } from './lib/media.ts';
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
    app.post('/api/analytics/collect', express.text({ type: 'application/json', limit: '8kb' }), async (req, res) => {
      const headers = new Headers();
      for (const name of ['origin','content-type','user-agent','sec-gpc','dnt','cookie']) headers.set(name, req.get(name) || '');
      res.status(await collect(req.body || '', headers, { ip: req.socket.remoteAddress }, true)).end();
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

  // Public upload requests do not need a forum session or a database snapshot.
  if (IS_NETLIFY) {
    app.get('/uploads/:filename', async (req, res) => {
      try {
        const key = path.basename(String(req.params.filename));
        if (publicLegacy(key)) return res.redirect(307,mediaOrigin()+'/legacy/'+key);
        const store = getStore({ name: 'homebrewt-uploads', consistency: 'strong' });
        const entry = await store.getWithMetadata(key, { type: 'arrayBuffer' });
        if (!entry || !entry.data) {
          res.status(404).json({ error: 'Upload not found.' });
          return;
        }
        const ct = String((entry.metadata as any)?.contentType || 'application/octet-stream');
        res.setHeader('Content-Type', ct);
        res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        const bytes = Buffer.from(entry.data as ArrayBuffer);
        if (ct.startsWith('video/') || ct === 'application/octet-stream') {
          res.set('Accept-Ranges', 'bytes');
          const range = req.method === 'GET' && !req.headers['if-range'] && req.range(bytes.length);
          if (range === -1) {
            res.status(416).set('Content-Range', 'bytes */' + bytes.length).end();
            return;
          }
          if (Array.isArray(range) && range.type === 'bytes' && range.length === 1) {
            const { start, end } = range[0];
            res.status(206).set('Content-Range', `bytes ${start}-${end}/${bytes.length}`)
              .send(bytes.subarray(start, end + 1));
            return;
          }
        }
        res.send(bytes);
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

  app.use(attachAuth);
  app.get('/api/health', (_req, res) =>
    res.json({ ok: true, name: 'Homebrewt.com API', runtime: IS_NETLIFY ? 'netlify' : 'local' }),
  );
  app.use('/api/auth', authRoutes);
  app.use('/api', mediaRoutes);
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
