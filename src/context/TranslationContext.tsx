import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { apiFetch } from '../lib/api';
import { useAuth } from './AuthContext';
import {
  detectBrowserLang,
  getLanguageMeta,
  isSupportedLang,
  type LangCode,
  type LanguageMeta,
} from '../../shared/languages';
import { categoryTitle, uiText, type UiKey } from '../../shared/ui-i18n';

export type ClientTranslationEntityType =
  | 'thread_title'
  | 'post'
  | 'thread_preview'
  | 'poll_question'
  | 'poll_option'
  | 'catalog';

export interface ClientTranslationItem {
  entity_type: ClientTranslationEntityType;
  entity_id: string;
}

export interface ClientTranslationEntry {
  text: string;
  source_lang: string;
  same_language: boolean;
  cached: boolean;
}

interface BatchResponse {
  target_lang: LangCode;
  configured: boolean;
  model: string;
  translations: Record<string, ClientTranslationEntry>;
  skipped: string[];
}

interface TranslationContextValue {
  lang: LangCode;
  langMeta: LanguageMeta;
  autoTranslate: boolean;
  translationEnabled: boolean;
  translationModel: string;
  suggestedLang: LangCode | null;
  dismissSuggestion: () => void;
  setLang: (next: LangCode) => void;
  setAutoTranslate: (enabled: boolean) => void;
  t: (key: UiKey) => string;
  tCategory: (categoryId: string, fallback: string) => string;
  getTranslation: (
    entityType: ClientTranslationEntityType,
    entityId: string | number,
    langOverride?: LangCode,
  ) => ClientTranslationEntry | undefined;
  isPending: (
    entityType: ClientTranslationEntityType,
    entityId: string | number,
    langOverride?: LangCode,
  ) => boolean;
  isShowingOriginal: (entityType: ClientTranslationEntityType, entityId: string | number) => boolean;
  toggleOriginal: (entityType: ClientTranslationEntityType, entityId: string | number) => void;
  requestTranslations: (items: ClientTranslationItem[], langOverride?: LangCode) => Promise<void>;
  translateSingle: (
    entityType: ClientTranslationEntityType,
    entityId: string | number,
    langOverride?: LangCode,
  ) => Promise<ClientTranslationEntry | null>;
}

const TranslationContext = createContext<TranslationContextValue | null>(null);

const LANG_KEY = 'hb_lang';
const AUTO_KEY = 'hb_auto_translate';
const DISMISS_KEY = 'hb_lang_suggest_dismissed';
const CATALOG_CACHE_PREFIX = 'hb_cat_i18n_v1:';

function cacheKey(targetLang: LangCode, entityType: ClientTranslationEntityType, entityId: string | number): string {
  return `${targetLang}:${entityType}:${entityId}`;
}

function loadSessionCatalog(targetLang: LangCode): Record<string, ClientTranslationEntry> {
  if (targetLang === 'en') return {};
  try {
    const raw = sessionStorage.getItem(CATALOG_CACHE_PREFIX + targetLang);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveSessionCatalog(targetLang: LangCode, entries: Record<string, ClientTranslationEntry>) {
  if (targetLang === 'en') return;
  try {
    const existing = loadSessionCatalog(targetLang);
    let changed = false;
    for (const [k, v] of Object.entries(entries)) {
      if (k.startsWith(`${targetLang}:catalog:`)) {
        existing[k] = v;
        changed = true;
      }
    }
    if (changed) {
      sessionStorage.setItem(CATALOG_CACHE_PREFIX + targetLang, JSON.stringify(existing));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function TranslationProvider({ children }: { children: React.ReactNode }) {
  const { site, toast } = useAuth();
  const [lang, setLangState] = useState<LangCode>(() => {
    try {
      const saved = localStorage.getItem(LANG_KEY);
      if (isSupportedLang(saved)) return saved;
    } catch {
      // ignore
    }
    return 'en';
  });

  const [autoTranslate, setAutoTranslateState] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(AUTO_KEY);
      if (saved === 'false') return false;
      if (saved === 'true') return true;
    } catch {
      // ignore
    }
    return true;
  });

  const [suggestedLang, setSuggestedLang] = useState<LangCode | null>(() => {
    try {
      if (localStorage.getItem(LANG_KEY) || localStorage.getItem(DISMISS_KEY)) return null;
      const detected = detectBrowserLang();
      return detected !== 'en' ? detected : null;
    } catch {
      return null;
    }
  });

  const [cache, setCache] = useState<Record<string, ClientTranslationEntry>>(() => loadSessionCatalog(lang));
  const [pendingKeys, setPendingKeys] = useState<Set<string>>(() => new Set());
  const [originalOverrides, setOriginalOverrides] = useState<Set<string>>(() => new Set());
  const [serverConfigured, setServerConfigured] = useState<boolean | null>(null);

  const cacheRef = useRef(cache);
  cacheRef.current = cache;
  const inflightRef = useRef<Set<string>>(new Set());
  const failedRef = useRef<Map<string, number>>(new Map());

  const translationEnabled = serverConfigured ?? Boolean(site.translation_enabled);
  const translationModel = site.translation_model || 'gemini-3.5-flash-lite';
  const langMeta = useMemo(() => getLanguageMeta(lang), [lang]);

  // Sync <html lang="..." dir="..."> for accessibility, fonts, and Arabic RTL
  useEffect(() => {
    document.documentElement.lang = langMeta.code;
    document.documentElement.dir = langMeta.dir;
  }, [langMeta]);

  // Hydrate catalog session cache whenever switching languages
  useEffect(() => {
    if (lang === 'en') return;
    const restored = loadSessionCatalog(lang);
    if (Object.keys(restored).length > 0) {
      setCache((prev) => ({ ...restored, ...prev }));
    }
  }, [lang]);

  useEffect(() => {
    if (typeof site.translation_enabled === 'boolean') {
      setServerConfigured(site.translation_enabled);
    }
  }, [site.translation_enabled]);

  const setLang = useCallback((next: LangCode) => {
    setLangState(next);
    setSuggestedLang(null);
    setOriginalOverrides(new Set());
    try {
      localStorage.setItem(LANG_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const setAutoTranslate = useCallback((enabled: boolean) => {
    setAutoTranslateState(enabled);
    setOriginalOverrides(new Set());
    try {
      localStorage.setItem(AUTO_KEY, String(enabled));
    } catch {
      // ignore
    }
  }, []);

  const dismissSuggestion = useCallback(() => {
    setSuggestedLang(null);
    try {
      localStorage.setItem(DISMISS_KEY, '1');
    } catch {
      // ignore
    }
  }, []);

  const t = useCallback((key: UiKey) => uiText(lang, key), [lang]);
  const tCategory = useCallback((categoryId: string, fallback: string) => categoryTitle(lang, categoryId, fallback), [lang]);

  const getTranslation = useCallback(
    (entityType: ClientTranslationEntityType, entityId: string | number, langOverride?: LangCode) => {
      const target = langOverride ?? lang;
      return cache[cacheKey(target, entityType, entityId)];
    },
    [cache, lang],
  );

  const isPending = useCallback(
    (entityType: ClientTranslationEntityType, entityId: string | number, langOverride?: LangCode) => {
      const target = langOverride ?? lang;
      return pendingKeys.has(cacheKey(target, entityType, entityId));
    },
    [pendingKeys, lang],
  );

  const isShowingOriginal = useCallback(
    (entityType: ClientTranslationEntityType, entityId: string | number) => {
      return originalOverrides.has(`${entityType}:${entityId}`);
    },
    [originalOverrides],
  );

  const toggleOriginal = useCallback((entityType: ClientTranslationEntityType, entityId: string | number) => {
    const k = `${entityType}:${entityId}`;
    setOriginalOverrides((prev) => {
      const next = new Set(prev);
      if (next.has(k)) next.delete(k);
      else next.add(k);
      return next;
    });
  }, []);

  const runBatch = useCallback(
    async (items: ClientTranslationItem[], target: LangCode, interactive: boolean) => {
      const now = Date.now();
      const needed: ClientTranslationItem[] = [];
      const seen = new Set<string>();

      for (const item of items) {
        const idStr = String(item.entity_id);
        const ck = cacheKey(target, item.entity_type, idStr);
        if (seen.has(ck) || cacheRef.current[ck] || inflightRef.current.has(ck)) continue;
        // Back off briefly after a failed background batch so auto-translate doesn't loop
        const lastFail = failedRef.current.get(ck);
        if (!interactive && lastFail && now - lastFail < 60_000) continue;
        seen.add(ck);
        needed.push({ entity_type: item.entity_type, entity_id: idStr });
      }

      if (!needed.length) return;

      const addedKeys = needed.map((n) => cacheKey(target, n.entity_type, n.entity_id));
      for (const k of addedKeys) inflightRef.current.add(k);
      setPendingKeys((prev) => {
        const next = new Set(prev);
        for (const k of addedKeys) next.add(k);
        return next;
      });

      try {
        // Chunk into batches of 30 (matches server MAX_BATCH_ITEMS)
        for (let i = 0; i < needed.length; i += 30) {
          const slice = needed.slice(i, i + 30);
          const res = await apiFetch<BatchResponse>('/api/translate/batch', {
            method: 'POST',
            body: JSON.stringify({ target_lang: target, items: slice }),
          });
          setServerConfigured(res.configured);

          if (!res.configured && interactive) {
            toast(uiText(target, 'lang_not_configured'), 'info');
          }

          const mapped: Record<string, ClientTranslationEntry> = {};
          for (const [rawKey, val] of Object.entries(res.translations || {})) {
            mapped[`${target}:${rawKey}`] = val;
          }
          if (Object.keys(mapped).length > 0) {
            saveSessionCatalog(target, mapped);
            setCache((prev) => ({ ...prev, ...mapped }));
          }
          if (!res.configured) {
            for (const s of slice) {
              failedRef.current.set(cacheKey(target, s.entity_type, s.entity_id), Date.now());
            }
          }
        }
      } catch (err: any) {
        const ts = Date.now();
        for (const k of addedKeys) failedRef.current.set(k, ts);
        if (interactive) {
          toast(err?.message || 'Translation failed. Please try again.', 'error');
        }
      } finally {
        for (const k of addedKeys) inflightRef.current.delete(k);
        setPendingKeys((prev) => {
          const next = new Set(prev);
          for (const k of addedKeys) next.delete(k);
          return next;
        });
      }
    },
    [toast],
  );

  const requestTranslations = useCallback(
    async (items: ClientTranslationItem[], langOverride?: LangCode) => {
      const target = langOverride ?? lang;
      if (!items.length) return;
      await runBatch(items, target, false);
    },
    [lang, runBatch],
  );

  const translateSingle = useCallback(
    async (
      entityType: ClientTranslationEntityType,
      entityId: string | number,
      langOverride?: LangCode,
    ): Promise<ClientTranslationEntry | null> => {
      const target = langOverride ?? lang;
      const idStr = String(entityId);
      const ck = cacheKey(target, entityType, idStr);
      // Clear any "show original" toggle so the user sees the translation right away
      setOriginalOverrides((prev) => {
        if (!prev.has(`${entityType}:${idStr}`)) return prev;
        const next = new Set(prev);
        next.delete(`${entityType}:${idStr}`);
        return next;
      });
      if (cacheRef.current[ck]) return cacheRef.current[ck];
      await runBatch([{ entity_type: entityType, entity_id: idStr }], target, true);
      return cacheRef.current[ck] ?? null;
    },
    [lang, runBatch],
  );

  const value = useMemo<TranslationContextValue>(
    () => ({
      lang,
      langMeta,
      autoTranslate,
      translationEnabled,
      translationModel,
      suggestedLang,
      dismissSuggestion,
      setLang,
      setAutoTranslate,
      t,
      tCategory,
      getTranslation,
      isPending,
      isShowingOriginal,
      toggleOriginal,
      requestTranslations,
      translateSingle,
    }),
    [
      lang,
      langMeta,
      autoTranslate,
      translationEnabled,
      translationModel,
      suggestedLang,
      dismissSuggestion,
      setLang,
      setAutoTranslate,
      t,
      tCategory,
      getTranslation,
      isPending,
      isShowingOriginal,
      toggleOriginal,
      requestTranslations,
      translateSingle,
    ],
  );

  return <TranslationContext.Provider value={value}>{children}</TranslationContext.Provider>;
}

export function useTranslation(): TranslationContextValue {
  const ctx = useContext(TranslationContext);
  if (!ctx) throw new Error('useTranslation must be used inside TranslationProvider');
  return ctx;
}
