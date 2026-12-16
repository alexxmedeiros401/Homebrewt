import { Check, Globe, Languages, Loader2, RotateCcw, Sparkles } from 'lucide-react';
import { SUPPORTED_LANGUAGES, getLanguageMeta, type LangCode } from '../../shared/languages';
import { useTranslation } from '../context/TranslationContext';

export function LanguageDialogBody({ close }: { close: () => void }) {
  const {
    lang,
    autoTranslate,
    translationEnabled,
    translationModel,
    setLang,
    setAutoTranslate,
    t,
  } = useTranslation();

  return (
    <div className="lang-dialog">
      <div className="lang-auto-card">
        <div className="lang-auto-copy">
          <div className="lang-auto-title">
            <Languages size={16} className="lime" />
            <span>{t('lang_auto_title')}</span>
          </div>
          <p className="fine">
            {autoTranslate ? t('lang_auto_desc') : t('lang_click_desc')}
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={autoTranslate}
          aria-label={t('lang_auto_title')}
          className={'lang-switch ' + (autoTranslate ? 'on' : '')}
          onClick={() => setAutoTranslate(!autoTranslate)}
        >
          <span />
        </button>
      </div>

      <div className="lang-grid" role="listbox" aria-label={t('lang_dialog_title')}>
        {SUPPORTED_LANGUAGES.map((item) => {
          const active = item.code === lang;
          return (
            <button
              key={item.code}
              type="button"
              role="option"
              aria-selected={active}
              className={'lang-option ' + (active ? 'on' : '')}
              onClick={() => {
                setLang(item.code as LangCode);
                close();
              }}
            >
              <span className="lang-option-names">
                <strong>{item.nativeName}</strong>
                <small>{item.name}</small>
              </span>
              {active && <Check size={16} className="lime" />}
            </button>
          );
        })}
      </div>

      <div className={'lang-status ' + (translationEnabled ? 'ready' : 'pending')}>
        <Sparkles size={14} />
        <span>
          {translationEnabled
            ? `${t('lang_powered_by')} (${translationModel})`
            : t('lang_not_configured')}
        </span>
      </div>
    </div>
  );
}

export function LanguageSuggestionBar() {
  const { suggestedLang, setLang, dismissSuggestion, t } = useTranslation();
  if (!suggestedLang) return null;
  const meta = getLanguageMeta(suggestedLang);
  return (
    <aside className="brew lang-suggest" aria-label="Language suggestion">
      <div className="inset lang-suggest-inner">
        <span className="lang-suggest-text">
          <Globe size={16} className="lime" />
          <span>
            {t('switch_prompt')} <strong>{meta.nativeName}</strong> ({meta.name})?
          </span>
        </span>
        <div className="lang-suggest-actions">
          <button type="button" className="primary lang-suggest-go" onClick={() => setLang(suggestedLang)}>
            {t('switch_yes')}
          </button>
          <button type="button" className="secondary lang-suggest-no" onClick={dismissSuggestion}>
            {t('dismiss')}
          </button>
        </div>
      </div>
    </aside>
  );
}

/**
 * Compact Twitter/X-style inline translation bar for posts & thread previews.
 */
export function PostTranslationStrip({
  translated,
  pending,
  showingOriginal,
  sourceLang,
  targetLang,
  onTranslate,
  onToggleOriginal,
}: {
  translated: boolean;
  pending: boolean;
  showingOriginal: boolean;
  sourceLang?: string;
  targetLang: LangCode;
  onTranslate: () => void;
  onToggleOriginal: () => void;
}) {
  const { t } = useTranslation();
  const targetMeta = getLanguageMeta(targetLang);
  const srcMeta =
    sourceLang && sourceLang !== 'auto'
      ? SUPPORTED_LANGUAGES.find((l) => l.code === sourceLang)
      : undefined;

  if (pending) {
    return (
      <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#c2f538]/90">
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        <span>{t('translating')}</span>
      </div>
    );
  }

  if (translated) {
    return (
      <div className="inline-flex flex-wrap items-center gap-2 text-[11px] text-slate-400">
        <span className="inline-flex items-center gap-1 rounded-md border border-[#c2f538]/30 bg-[#c2f538]/10 px-2 py-0.5 font-semibold text-[#d6ff66]">
          <Languages className="w-3 h-3" />
          {showingOriginal
            ? t('show_original')
            : srcMeta
              ? `${t('translated_from')} ${targetMeta.nativeName} (${srcMeta.shortCode} → ${targetMeta.shortCode})`
              : `${t('translated_from')} ${targetMeta.nativeName}`}
        </span>
        <button
          type="button"
          onClick={onToggleOriginal}
          className="inline-flex items-center gap-1 font-semibold text-slate-300 hover:text-[#c2f538] underline underline-offset-2 cursor-pointer"
        >
          <RotateCcw className="w-3 h-3" />
          {showingOriginal ? t('show_translation') : t('show_original')}
        </button>
      </div>
    );
  }

  return (
    <button
      type="button"
      onClick={onTranslate}
      className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-400 hover:text-[#c2f538] transition-colors cursor-pointer"
    >
      <Languages className="w-3.5 h-3.5" />
      <span>{t('translate_post')}</span>
    </button>
  );
}
