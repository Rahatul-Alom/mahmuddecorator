/**
 * পেজ-ভিত্তিক SEO মেটা (শিরোনাম, বিবরণ, robots) — সার্ভার (HTML ইনজেকশন) ও ব্রাউজার (ক্লায়েন্ট নেভিগেশন)
 * উভয়ই এই একই ফাংশন ব্যবহার করে, তাই দুই জায়গায় কখনো আলাদা হয় না।
 */
export interface SeoSettings {
  business_name_bn: string;
  seo_title_bn: string;
  seo_description_bn: string;
}

export interface SeoService {
  slug: string;
  title_bn: string;
  short_description_bn: string;
  image_url?: string | null;
}

export interface PageMeta {
  title: string;
  description: string;
  robots: 'index,follow' | 'noindex,nofollow';
  ogImage: string | null;
  ogType: 'website' | 'article';
  /** সার্ভার এই স্ট্যাটাস কোড পাঠায়; অজানা URL এর জন্য 404 (soft-404 এড়াতে) */
  status: 200 | 404;
}

const STATIC_PAGES: Record<string, { title: string; description: string; index: boolean }> = {
  '/services': {
    title: 'সার্ভিস ও প্যাকেজ — ওয়েডিং ডেকোরেশন, সাউন্ড সিস্টেম, ক্যাটারিং',
    description:
      'বিয়ে, গায়ে হলুদ, কর্পোরেট ইভেন্ট ও জন্মদিনের জন্য ডেকোরেশন, ফ্লোরাল লাইটিং, সাউন্ড সিস্টেম ও ক্যাটারিং প্যাকেজ। দাম ও বিস্তারিত দেখে অনলাইনে বুকিং করুন।',
    index: true,
  },
  '/gallery': {
    title: 'ইভেন্ট গ্যালারি — আমাদের করা ডেকোরেশনের ছবি',
    description:
      'ওয়েডিং স্টেজ, গায়ে হলুদ, কর্পোরেট ইভেন্ট, লাইটিং ও ক্যাটারিং — আমাদের সম্পন্ন করা বাস্তব ইভেন্টের ছবি দেখুন এবং নিজের অনুষ্ঠানের আইডিয়া নিন।',
    index: true,
  },
  '/about': {
    title: 'আমাদের সম্পর্কে — অভিজ্ঞ ডেকোরেটর ও সাউন্ড টিম',
    description:
      'আমরা কারা, কীভাবে কাজ করি এবং কেন বাংলাদেশের শত শত পরিবার ও প্রতিষ্ঠান তাদের ইভেন্টে আমাদের ওপর ভরসা করে — জানুন আমাদের গল্প ও কাজের মান সম্পর্কে।',
    index: true,
  },
  '/reviews': {
    title: 'কাস্টমার রিভিউ ও রেটিং',
    description: 'আমাদের সার্ভিস নিয়ে যাঁরা ইভেন্ট করেছেন সেই কাস্টমারদের সত্যিকারের মতামত ও রেটিং পড়ুন, এবং নিজের অভিজ্ঞতাও জানান।',
    index: true,
  },
  '/contact': {
    title: 'যোগাযোগ — ঠিকানা, ফোন ও হোয়াটসঅ্যাপ',
    description: 'ইভেন্টের পরিকল্পনা নিয়ে কথা বলতে ফোন, হোয়াটসঅ্যাপ বা যোগাযোগ ফর্মের মাধ্যমে আমাদের সাথে যোগাযোগ করুন। অফিসের ঠিকানা ও খোলার সময় দেখুন।',
    index: true,
  },
  '/booking': {
    title: 'অনলাইন বুকিং — তারিখ ও সার্ভিস নির্বাচন করুন',
    description: 'খালি তারিখ দেখে, সার্ভিস ও প্যাকেজ বেছে মাত্র কয়েক ধাপে আপনার ইভেন্টের বুকিং আবেদন জমা দিন। আমাদের টিম দ্রুত কনফার্ম করবে।',
    index: true,
  },
  '/booking-status': {
    title: 'বুকিং স্ট্যাটাস যাচাই',
    description: 'বুকিং আইডি ও মোবাইল নম্বর দিয়ে আপনার বুকিংয়ের বর্তমান অবস্থা দেখুন।',
    index: false,
  },
};

function clip(text: string, max = 158): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length <= max ? clean : clean.slice(0, max - 1).replace(/\s+\S*$/, '') + '…';
}

export function normalizePath(pathname: string): string {
  const only = pathname.split('?')[0].split('#')[0];
  return only.replace(/\/+$/, '') || '/';
}

export function getPageMeta(pathname: string, settings: SeoSettings, services: SeoService[]): PageMeta {
  const path = normalizePath(pathname);
  const brand = settings.business_name_bn;
  const withBrand = (t: string) => (t.includes(brand) ? t : `${t} | ${brand}`);

  if (path === '/') {
    return {
      title: settings.seo_title_bn || brand,
      description: clip(settings.seo_description_bn),
      robots: 'index,follow',
      ogImage: null,
      ogType: 'website',
      status: 200,
    };
  }

  if (path === '/admin' || path.startsWith('/admin/')) {
    return { title: `অ্যাডমিন প্যানেল | ${brand}`, description: '', robots: 'noindex,nofollow', ogImage: null, ogType: 'website', status: 200 };
  }

  const page = STATIC_PAGES[path];
  if (page) {
    return {
      title: withBrand(page.title),
      description: clip(page.description),
      robots: page.index ? 'index,follow' : 'noindex,nofollow',
      ogImage: null,
      ogType: 'website',
      status: 200,
    };
  }

  if (path.startsWith('/services/')) {
    const slug = decodeURIComponent(path.slice('/services/'.length));
    const service = services.find((s) => s.slug === slug);
    if (service) {
      return {
        title: withBrand(service.title_bn),
        description: clip(service.short_description_bn),
        robots: 'index,follow',
        ogImage: service.image_url ?? null,
        ogType: 'article',
        status: 200,
      };
    }
  }

  return {
    title: withBrand('পাতাটি খুঁজে পাওয়া যায়নি'),
    description: 'আপনি যে লিংকে প্রবেশ করেছেন তা সঠিক নয়।',
    robots: 'noindex,nofollow',
    ogImage: null,
    ogType: 'website',
    status: 404,
  };
}
