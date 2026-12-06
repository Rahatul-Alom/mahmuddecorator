import fs from 'node:fs';
import path from 'node:path';
import { db } from './db';
import { getPageMeta, normalizePath, type SeoService, type SeoSettings } from '../src/utils/seoMeta';

interface SettingsRow extends SeoSettings {
  business_name_en: string;
  logo_url: string;
  primary_phone: string;
  email: string;
  address_bn: string;
  facebook_url: string;
  instagram_url: string;
  google_maps_url: string;
}

const STATIC_PATHS: Array<{ loc: string; priority: string; changefreq: string }> = [
  { loc: '/', priority: '1.0', changefreq: 'weekly' },
  { loc: '/services', priority: '0.9', changefreq: 'weekly' },
  { loc: '/booking', priority: '0.8', changefreq: 'monthly' },
  { loc: '/gallery', priority: '0.7', changefreq: 'weekly' },
  { loc: '/reviews', priority: '0.6', changefreq: 'weekly' },
  { loc: '/about', priority: '0.5', changefreq: 'monthly' },
  { loc: '/contact', priority: '0.6', changefreq: 'monthly' },
];

export function escapeHtml(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

export function escapeXml(value: string): string {
  return escapeHtml(value);
}

/** Host header injection এড়াতে: APP_URL অগ্রাধিকার পায়, নইলে শুধু বৈধ হোস্ট-নাম গ্রহণ করা হয় */
export function resolveBaseUrl(host: string | undefined, protocol: string): string {
  const fromEnv = (process.env.APP_URL ?? '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(fromEnv) && !fromEnv.includes('localhost')) return fromEnv;
  const safeHost = host && /^[a-z0-9.-]+(:\d{1,5})?$/i.test(host) ? host : 'localhost:3000';
  return `${protocol === 'https' ? 'https' : 'http'}://${safeHost}`;
}

function getSettings(): SettingsRow {
  return db.prepare('SELECT * FROM website_settings LIMIT 1').get() as unknown as SettingsRow;
}

function getSeoServices(): Array<SeoService & { starting_price: number; category_name_bn: string }> {
  return db
    .prepare(
      `SELECT s.slug, s.title_bn, s.short_description_bn, s.starting_price, c.name_bn as category_name_bn,
              (SELECT image_url FROM service_images i WHERE i.service_id = s.id ORDER BY i.is_primary DESC, i.sort_order ASC LIMIT 1) as image_url
       FROM services s JOIN service_categories c ON c.id = s.category_id
       WHERE s.is_active = 1
       ORDER BY s.is_featured DESC, s.created_at ASC`
    )
    .all() as unknown as Array<SeoService & { starting_price: number; category_name_bn: string }>;
}

function absoluteUrl(baseUrl: string, maybeRelative: string | null | undefined): string {
  if (!maybeRelative) return `${baseUrl}/og-image.jpg`;
  if (/^https?:\/\//i.test(maybeRelative)) return maybeRelative;
  return `${baseUrl}${maybeRelative.startsWith('/') ? '' : '/'}${maybeRelative}`;
}

function buildJsonLd(pathname: string, baseUrl: string, settings: SettingsRow, services: ReturnType<typeof getSeoServices>) {
  const orgId = `${baseUrl}/#business`;
  const rating = db
    .prepare('SELECT COUNT(*) as c, AVG(rating) as a FROM reviews WHERE is_approved = 1')
    .get() as { c: number; a: number | null };

  const business: Record<string, unknown> = {
    '@type': 'LocalBusiness',
    '@id': orgId,
    name: settings.business_name_bn,
    alternateName: settings.business_name_en,
    url: baseUrl,
    image: `${baseUrl}/og-image.jpg`,
    logo: absoluteUrl(baseUrl, settings.logo_url || '/logo.svg'),
    description: settings.seo_description_bn,
    telephone: settings.primary_phone,
    email: settings.email,
    priceRange: '৳৳৳',
    address: { '@type': 'PostalAddress', streetAddress: settings.address_bn, addressCountry: 'BD' },
    areaServed: { '@type': 'Country', name: 'Bangladesh' },
    sameAs: [settings.facebook_url, settings.instagram_url].filter(Boolean),
    hasMap: settings.google_maps_url || undefined,
  };
  if (rating.c > 0 && rating.a) {
    business.aggregateRating = {
      '@type': 'AggregateRating',
      ratingValue: Number(rating.a.toFixed(1)),
      reviewCount: rating.c,
      bestRating: 5,
      worstRating: 1,
    };
  }

  const path = normalizePath(pathname);
  const graph: Array<Record<string, unknown>> = [];

  if (path === '/') {
    graph.push(business, {
      '@type': 'WebSite',
      '@id': `${baseUrl}/#website`,
      url: baseUrl,
      name: settings.business_name_bn,
      inLanguage: 'bn-BD',
      publisher: { '@id': orgId },
    });
  } else if (path === '/services') {
    graph.push({
      '@type': 'ItemList',
      name: 'সার্ভিস ও প্যাকেজ',
      itemListElement: services.map((s, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        url: `${baseUrl}/services/${s.slug}`,
        name: s.title_bn,
      })),
    });
  } else if (path.startsWith('/services/')) {
    const slug = decodeURIComponent(path.slice('/services/'.length));
    const service = services.find((s) => s.slug === slug);
    if (service) {
      graph.push(
        {
          '@type': 'Service',
          name: service.title_bn,
          description: service.short_description_bn,
          serviceType: service.category_name_bn,
          image: absoluteUrl(baseUrl, service.image_url),
          url: `${baseUrl}/services/${service.slug}`,
          provider: { '@id': orgId, '@type': 'LocalBusiness', name: settings.business_name_bn },
          areaServed: { '@type': 'Country', name: 'Bangladesh' },
          offers: {
            '@type': 'Offer',
            priceCurrency: 'BDT',
            price: service.starting_price,
            availability: 'https://schema.org/InStock',
            url: `${baseUrl}/booking`,
          },
        },
        {
          '@type': 'BreadcrumbList',
          itemListElement: [
            { '@type': 'ListItem', position: 1, name: 'হোম', item: baseUrl },
            { '@type': 'ListItem', position: 2, name: 'সার্ভিস', item: `${baseUrl}/services` },
            { '@type': 'ListItem', position: 3, name: service.title_bn, item: `${baseUrl}/services/${service.slug}` },
          ],
        }
      );
    }
  } else if (path === '/contact') {
    graph.push(business);
  }

  if (graph.length === 0) return '';
  // "<" escape: JSON-LD ব্লকের ভেতর </script> ইনজেকশন প্রতিরোধ
  return JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c');
}

export interface RenderedPage {
  html: string;
  status: number;
}

/** index.html এর <!--seo:start--> … <!--seo:end--> অংশ পেজ-নির্দিষ্ট ট্যাগ দিয়ে প্রতিস্থাপন করে */
export function injectSeo(template: string, pathname: string, baseUrl: string): RenderedPage {
  const settings = getSettings();
  const services = getSeoServices();
  const meta = getPageMeta(pathname, settings, services);
  const canonical = `${baseUrl}${normalizePath(pathname) === '/' ? '/' : normalizePath(pathname)}`;
  const ogImage = absoluteUrl(baseUrl, meta.ogImage);
  const jsonLd = meta.status === 200 && meta.robots.startsWith('index') ? buildJsonLd(pathname, baseUrl, settings, services) : '';

  const tags = [
    `<title>${escapeHtml(meta.title)}</title>`,
    meta.description ? `<meta name="description" content="${escapeHtml(meta.description)}" />` : '',
    `<meta name="robots" content="${meta.robots}" />`,
    meta.robots.startsWith('index') ? `<link rel="canonical" href="${escapeHtml(canonical)}" />` : '',
    `<meta property="og:type" content="${meta.ogType}" />`,
    `<meta property="og:site_name" content="${escapeHtml(settings.business_name_bn)}" />`,
    `<meta property="og:locale" content="bn_BD" />`,
    `<meta property="og:title" content="${escapeHtml(meta.title)}" />`,
    meta.description ? `<meta property="og:description" content="${escapeHtml(meta.description)}" />` : '',
    `<meta property="og:url" content="${escapeHtml(canonical)}" />`,
    `<meta property="og:image" content="${escapeHtml(ogImage)}" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${escapeHtml(meta.title)}" />`,
    meta.description ? `<meta name="twitter:description" content="${escapeHtml(meta.description)}" />` : '',
    `<meta name="twitter:image" content="${escapeHtml(ogImage)}" />`,
    jsonLd ? `<script type="application/ld+json">${jsonLd}</script>` : '',
  ]
    .filter(Boolean)
    .join('\n    ');

  const html = template.replace(/<!--seo:start-->[\s\S]*?<!--seo:end-->/, `<!--seo:start-->\n    ${tags}\n    <!--seo:end-->`);
  return { html, status: meta.status };
}

export function buildSitemap(baseUrl: string): string {
  const services = db
    .prepare('SELECT slug, updated_at FROM services WHERE is_active = 1 ORDER BY created_at ASC')
    .all() as Array<{ slug: string; updated_at: string }>;
  const settingsUpdated = (db.prepare('SELECT updated_at FROM website_settings LIMIT 1').get() as { updated_at: string } | undefined)?.updated_at;
  const lastmodHome = settingsUpdated ? settingsUpdated.slice(0, 10) : undefined;

  const urls = [
    ...STATIC_PATHS.map(
      (p) =>
        `<url><loc>${escapeXml(baseUrl + p.loc)}</loc>${p.loc === '/' && lastmodHome ? `<lastmod>${lastmodHome}</lastmod>` : ''}<changefreq>${p.changefreq}</changefreq><priority>${p.priority}</priority></url>`
    ),
    ...services.map(
      (s) =>
        `<url><loc>${escapeXml(`${baseUrl}/services/${s.slug}`)}</loc><lastmod>${s.updated_at.slice(0, 10)}</lastmod><changefreq>weekly</changefreq><priority>0.8</priority></url>`
    ),
  ];
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${urls.join('')}</urlset>`;
}

export function readTemplate(filePath: string): string {
  return fs.readFileSync(path.resolve(filePath), 'utf8');
}
