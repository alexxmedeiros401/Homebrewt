import { Router } from 'express';
import { type AuthedRequest, requireStaff } from '../lib/auth.ts';
import {
  getTranslationStats,
  isTranslationConfigured,
  translateEntitiesBatch,
  translationModel,
  type TranslationRequestItem,
} from '../lib/translate.ts';
import { SUPPORTED_LANGUAGES } from '../../shared/languages.ts';

const router = Router();

router.use((_req, res, next) => {
  res.set('Cache-Control', 'private, no-store');
  next();
});

router.get('/status', (_req, res) => {
  res.json({
    enabled: isTranslationConfigured(),
    model: translationModel(),
    languages: SUPPORTED_LANGUAGES,
  });
});

router.get('/stats', requireStaff, (_req, res) => {
  res.json(getTranslationStats());
});

router.post('/batch', async (req: AuthedRequest, res, next) => {
  try {
    const targetLang = String(req.body?.target_lang || '').trim().toLowerCase();
    const items = Array.isArray(req.body?.items) ? (req.body.items as TranslationRequestItem[]) : [];
    const viewerRole = req.user?.role ?? 'guest';
    const clientIp = String(req.ip || req.socket?.remoteAddress || 'unknown');

    const result = await translateEntitiesBatch({
      targetLang,
      items,
      viewerRole,
      clientIp,
    });
    res.json(result);
  } catch (err: any) {
    if (err?.status && err.status >= 400 && err.status < 500) {
      res.status(err.status).json({ error: err.message });
      return;
    }
    next(err);
  }
});

export default router;
