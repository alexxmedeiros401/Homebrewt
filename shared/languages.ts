export type LangCode =
  | 'en'
  | 'es'
  | 'pt'
  | 'zh'
  | 'ja'
  | 'ko'
  | 'fr'
  | 'de'
  | 'ru'
  | 'ar'
  | 'hi'
  | 'id'
  | 'tr'
  | 'vi'
  | 'pl';

export interface LanguageMeta {
  code: LangCode;
  name: string;
  nativeName: string;
  shortCode: string;
  dir: 'ltr' | 'rtl';
}

export const SUPPORTED_LANGUAGES: readonly LanguageMeta[] = [
  { code: 'en', name: 'English', nativeName: 'English', shortCode: 'EN', dir: 'ltr' },
  { code: 'es', name: 'Spanish', nativeName: 'Español', shortCode: 'ES', dir: 'ltr' },
  { code: 'pt', name: 'Portuguese', nativeName: 'Português', shortCode: 'PT', dir: 'ltr' },
  { code: 'zh', name: 'Chinese (Simplified)', nativeName: '中文 (简体)', shortCode: '中文', dir: 'ltr' },
  { code: 'ja', name: 'Japanese', nativeName: '日本語', shortCode: '日本語', dir: 'ltr' },
  { code: 'ko', name: 'Korean', nativeName: '한국어', shortCode: '한국어', dir: 'ltr' },
  { code: 'fr', name: 'French', nativeName: 'Français', shortCode: 'FR', dir: 'ltr' },
  { code: 'de', name: 'German', nativeName: 'Deutsch', shortCode: 'DE', dir: 'ltr' },
  { code: 'ru', name: 'Russian', nativeName: 'Русский', shortCode: 'RU', dir: 'ltr' },
  { code: 'ar', name: 'Arabic', nativeName: 'العربية', shortCode: 'AR', dir: 'rtl' },
  { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी', shortCode: 'HI', dir: 'ltr' },
  { code: 'id', name: 'Indonesian', nativeName: 'Bahasa Indonesia', shortCode: 'ID', dir: 'ltr' },
  { code: 'tr', name: 'Turkish', nativeName: 'Türkçe', shortCode: 'TR', dir: 'ltr' },
  { code: 'vi', name: 'Vietnamese', nativeName: 'Tiếng Việt', shortCode: 'VI', dir: 'ltr' },
  { code: 'pl', name: 'Polish', nativeName: 'Polski', shortCode: 'PL', dir: 'ltr' },
] as const;

const LANG_MAP = new Map<LangCode, LanguageMeta>(SUPPORTED_LANGUAGES.map((l) => [l.code, l]));

export function isSupportedLang(code: string | null | undefined): code is LangCode {
  return !!code && LANG_MAP.has(code as LangCode);
}

export function normalizeLang(raw: string | null | undefined): LangCode {
  if (!raw) return 'en';
  const base = raw.trim().toLowerCase().split(/[-_]/)[0];
  if (base === 'in') return 'id';
  return isSupportedLang(base) ? base : 'en';
}

export function getLanguageMeta(code: LangCode): LanguageMeta {
  return LANG_MAP.get(code) ?? SUPPORTED_LANGUAGES[0];
}

export function detectBrowserLang(): LangCode {
  if (typeof navigator === 'undefined') return 'en';
  const candidates = [...(navigator.languages || []), navigator.language].filter(Boolean);
  for (const cand of candidates) {
    const base = cand.trim().toLowerCase().split(/[-_]/)[0];
    if (base === 'in') return 'id';
    if (isSupportedLang(base)) return base;
  }
  return 'en';
}

/**
 * Lightweight script-based heuristic to detect clearly non-Latin posts
 * so English readers get an instant "Translate post" button on foreign posts,
 * and non-English readers don't waste calls translating text already in their script.
 */
export function guessScriptLang(text: string): LangCode | 'latin' | 'unknown' {
  const cleaned = text
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/`[^`]+`/g, ' ')
    .replace(/https?:\/\/\S+/g, ' ')
    .trim();
  if (!cleaned) return 'unknown';

  const counts = {
    ja: 0, // Hiragana / Katakana
    ko: 0, // Hangul
    zh: 0, // CJK ideographs
    ru: 0, // Cyrillic
    ar: 0, // Arabic
    hi: 0, // Devanagari
    latin: 0,
  };

  for (const ch of cleaned) {
    const code = ch.codePointAt(0) || 0;
    if ((code >= 0x3040 && code <= 0x30ff) || (code >= 0x31f0 && code <= 0x31ff)) counts.ja++;
    else if ((code >= 0xac00 && code <= 0xd7af) || (code >= 0x1100 && code <= 0x11ff)) counts.ko++;
    else if (code >= 0x4e00 && code <= 0x9fff) counts.zh++;
    else if (code >= 0x0400 && code <= 0x04ff) counts.ru++;
    else if (code >= 0x0600 && code <= 0x06ff) counts.ar++;
    else if (code >= 0x0900 && code <= 0x097f) counts.hi++;
    else if ((code >= 0x0041 && code <= 0x005a) || (code >= 0x0061 && code <= 0x007a) || (code >= 0x00c0 && code <= 0x024f)) {
      counts.latin++;
    }
  }

  const total = counts.ja + counts.ko + counts.zh + counts.ru + counts.ar + counts.hi + counts.latin;
  if (total < 4) return 'unknown';

  if (counts.ja >= 2 && (counts.ja + counts.zh) / total > 0.2) return 'ja';
  if (counts.ko / total > 0.25) return 'ko';
  if (counts.zh / total > 0.25) return 'zh';
  if (counts.ru / total > 0.25) return 'ru';
  if (counts.ar / total > 0.25) return 'ar';
  if (counts.hi / total > 0.25) return 'hi';
  if (counts.latin / total > 0.4) return 'latin';
  return 'unknown';
}

export function isLikelyDifferentLanguage(text: string, viewerLang: LangCode): boolean {
  const script = guessScriptLang(text);
  if (script === 'unknown') return false;
  if (script !== 'latin') return script !== viewerLang;
  // Text is Latin-script
  if (['ja', 'ko', 'zh', 'ru', 'ar', 'hi'].includes(viewerLang)) return true;
  // For Latin-script viewers, check Vietnamese/Turkish/Polish/Spanish/French/German/Portuguese diacritics or hints
  if (viewerLang === 'en') {
    // Non-ASCII accented Latin characters suggest non-English Latin text (es/pt/fr/de/tr/vi/pl)
    const stripped = text.replace(/```[\s\S]*?```/g, ' ').replace(/https?:\/\/\S+/g, ' ');
    const accented = (stripped.match(/[áéíóúñüçãõâêîôûäößğışçöüąęćłńóśźżàèìòùăđơư]/gi) || []).length;
    return accented >= 2;
  }
  // Viewer is non-English Latin (es/pt/fr/de/id/tr/vi/pl) and forum content is predominantly English
  return true;
}
