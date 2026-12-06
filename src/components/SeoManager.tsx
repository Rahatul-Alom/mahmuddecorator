import { useEffect } from 'react';
import { useApp } from '../context/AppContext';
import { getPageMeta, normalizePath } from '../utils/seoMeta';

function setMeta(selector: string, attr: 'name' | 'property', key: string, content: string) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

/** ক্লায়েন্ট-সাইড নেভিগেশনে প্রতিটি পেজের শিরোনাম, বিবরণ, canonical ও robots হালনাগাদ রাখে */
export function SeoManager() {
  const { currentPath, settings, services } = useApp();

  useEffect(() => {
    if (!settings) return;
    const seoServices = services.map((s) => ({
      slug: s.slug,
      title_bn: s.title_bn,
      short_description_bn: s.short_description_bn,
      image_url: s.images?.find((i) => i.is_primary)?.image_url ?? s.images?.[0]?.image_url ?? null,
    }));
    const meta = getPageMeta(currentPath, settings, seoServices);
    // সার্ভিস তালিকা লোড হওয়ার আগে /services/xxx কে "অজানা পেজ" শিরোনাম দেওয়া এড়ানো
    const pathOnly = normalizePath(currentPath);
    if (pathOnly.startsWith('/services/') && meta.status === 404 && services.length === 0) return;

    document.title = meta.title;
    setMeta('meta[name="description"]', 'name', 'description', meta.description);
    setMeta('meta[name="robots"]', 'name', 'robots', meta.robots);
    setMeta('meta[property="og:title"]', 'property', 'og:title', meta.title);
    setMeta('meta[property="og:description"]', 'property', 'og:description', meta.description);
    setMeta('meta[property="og:url"]', 'property', 'og:url', `${window.location.origin}${pathOnly}`);
    if (meta.ogImage) {
      const abs = meta.ogImage.startsWith('http') ? meta.ogImage : `${window.location.origin}${meta.ogImage}`;
      setMeta('meta[property="og:image"]', 'property', 'og:image', abs);
    }

    let canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (meta.robots.startsWith('index')) {
      if (!canonical) {
        canonical = document.createElement('link');
        canonical.rel = 'canonical';
        document.head.appendChild(canonical);
      }
      canonical.href = `${window.location.origin}${pathOnly === '/' ? '/' : pathOnly}`;
    } else if (canonical) {
      canonical.remove();
    }
  }, [currentPath, settings, services]);

  return null;
}
