import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { X } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { DEFAULT_GALLERY } from '../../data/defaultCatalog';
import { ResilientImage } from '../../components/ui/ResilientImage';
import type { GalleryItem } from '../../types';

const GALLERY_CATEGORIES = [
  { key: 'all', label: 'সবগুলো' },
  { key: 'wedding', label: 'বিয়ে' },
  { key: 'reception', label: 'বৌভাত' },
  { key: 'birthday', label: 'জন্মদিন' },
  { key: 'corporate', label: 'কর্পোরেট ইভেন্ট' },
  { key: 'stage', label: 'স্টেজ ডেকোরেশন' },
  { key: 'floral', label: 'ফ্লোরাল ডেকোরেশন' },
  { key: 'lighting', label: 'লাইটিং' },
  { key: 'sound', label: 'সাউন্ড সিস্টেম' },
  { key: 'catering', label: 'ক্যাটারিং' },
];

export function GalleryPage() {
  const [items, setItems] = useState<GalleryItem[]>([]);
  const [activeCat, setActiveCat] = useState('all');
  const [loading, setLoading] = useState(true);
  const [previewItem, setPreviewItem] = useState<GalleryItem | null>(null);

  useEffect(() => {
    setLoading(true);
    apiFetch<GalleryItem[]>(`/api/gallery?category=${activeCat}`)
      .then(setItems)
      .catch(() =>
        setItems(activeCat === 'all' ? DEFAULT_GALLERY : DEFAULT_GALLERY.filter((g) => g.category_key === activeCat))
      )
      .finally(() => setLoading(false));
  }, [activeCat]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPreviewItem(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <div className="max-w-3xl space-y-3 mb-8">
        <p className="text-base sm:text-lg font-medium text-[#7C3AED]">ফটো গ্যালারি</p>
        <h1 className="font-heading text-3xl sm:text-4xl font-bold text-[#1F1930]">
          মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিসের ইভেন্ট গ্যালারি
        </h1>
        <p className="text-[17px] sm:text-lg lg:text-xl text-[#4B445C] leading-relaxed">
          বিয়ে, বৌভাত, কর্পোরেট সেমিনার, ফ্লোরাল গেট, ক্যাটারিং ও প্রফেশনাল সাউন্ড সিস্টেমের বাস্তব প্রজেক্টসমূহ।
        </p>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2 mb-10 pb-4 border-b border-[#EDE6F5]">
        {GALLERY_CATEGORIES.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => setActiveCat(c.key)}
            className={`px-3.5 py-2 rounded-lg text-xs sm:text-sm transition-colors whitespace-nowrap cursor-pointer ${
              activeCat === c.key
                ? 'bg-[#FF3558] text-white font-bold'
                : 'bg-white border border-[#EDE6F5] font-medium text-[#4B445C] hover:bg-[#FFF1F8]'
            }`}
          >
            {c.label}
          </button>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="aspect-[4/3] rounded-xl bg-white border border-[#EDE6F5] animate-pulse" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="bg-white rounded-xl border border-[#EDE6F5] p-12 text-center text-[#4B445C]">
          এই ক্যাটাগরিতে এখনো কোনো ছবি যুক্ত হয়নি।
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 auto-rows-fr gap-6 overflow-x-clip py-2" data-testid="gallery-grid">
          {items.map((item, idx) => (
            <motion.button
              key={`${activeCat}-${item.id}`}
              type="button"
              onClick={() => setPreviewItem(item)}
              data-testid="gallery-card"
              initial={{
                opacity: 0,
                x: idx % 2 === 0 ? -36 : 36,
                y: 24,
                rotate: idx % 2 === 0 ? -1.5 : 1.5,
              }}
              whileInView={{ opacity: 1, x: 0, y: 0, rotate: 0 }}
              viewport={{ once: true, amount: 0.12 }}
              transition={{ duration: 0.5, delay: (idx % 6) * 0.08, ease: [0.16, 1, 0.3, 1] }}
              whileHover={{ y: -6 }}
              className="w-full h-full text-left group rounded-xl overflow-hidden border border-[#EDE6F5] bg-white flex flex-col hover:border-[#D8B4FE] hover:shadow-xl transition-[border-color,box-shadow] cursor-pointer will-change-transform"
            >
              <div className="aspect-[4/3] w-full overflow-hidden bg-[#F8F7FA] shrink-0">
                <ResilientImage
                  src={item.image_url}
                  alt={item.title_bn}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
              </div>
              <div className="p-4 flex-1 flex flex-col justify-between w-full">
                <p className="text-sm sm:text-[15px] lg:text-base text-[#7C3AED] truncate">
                  {item.category_bn} <span aria-hidden="true">·</span> {item.event_location_bn}
                </p>
                <h2 className="font-heading text-lg font-bold text-[#1F1930] mt-1.5 line-clamp-2 min-h-[3.25rem]">
                  {item.title_bn}
                </h2>
              </div>
            </motion.button>
          ))}
        </div>
      )}

      {/* Preview Lightbox Modal */}
      {previewItem && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={previewItem.title_bn}
          onClick={() => setPreviewItem(null)}
          className="fixed inset-0 z-50 bg-[#1F1930]/85 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl"
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#EDE6F5]">
              <div>
                <h3 className="font-heading text-lg font-black text-[#1F1930]">{previewItem.title_bn}</h3>
                <p className="text-sm sm:text-base text-[#6B5E80]">
                  {previewItem.category_bn} · {previewItem.event_location_bn}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPreviewItem(null)}
                aria-label="প্রিভিউ বন্ধ করুন"
                className="w-9 h-9 rounded-lg border border-[#EDE6F5] flex items-center justify-center text-[#1F1930] hover:bg-[#FFF1F8] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-[75vh] overflow-hidden bg-[#1F1930]">
              <ResilientImage src={previewItem.image_url} alt={previewItem.title_bn} className="w-full max-h-[75vh] object-contain" />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
