import { useEffect } from 'react';
import { BRAND_DESCRIPTION, BRAND_TITLE, SITE_URL } from '../../shared/seo-content';

interface PageMetaOptions {
  title?: string;
  description?: string;
  canonicalPath?: string;
  robots?: string;
}

function upsertMeta(selector: string, attrs: Record<string, string>) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    document.head.appendChild(el);
  }
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, v);
  }
}

export function usePageMeta({ title, description, canonicalPath, robots }: PageMetaOptions) {
  useEffect(() => {
    const nextTitle = title || BRAND_TITLE;
    const nextDesc = description || BRAND_DESCRIPTION;
    document.title = nextTitle;

    upsertMeta('meta[name="description"]', { name: 'description', content: nextDesc });
    upsertMeta('meta[property="og:title"]', { property: 'og:title', content: nextTitle });
    upsertMeta('meta[property="og:description"]', { property: 'og:description', content: nextDesc });
    if (robots) {
      upsertMeta('meta[name="robots"]', { name: 'robots', content: robots });
    }
    if (canonicalPath) {
      const href = canonicalPath.startsWith('http')
        ? canonicalPath
        : `${SITE_URL}${canonicalPath.startsWith('/') ? '' : '/'}${canonicalPath}`;
      let link = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
      if (!link) {
        link = document.createElement('link');
        link.setAttribute('rel', 'canonical');
        document.head.appendChild(link);
      }
      link.setAttribute('href', href);
    }
  }, [title, description, canonicalPath, robots]);
}
