import { useState } from 'react';
import { motion } from 'motion/react';
import { Check } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ResilientImage } from '../../components/ui/ResilientImage';
import { formatBDT, toBengaliDigits } from '../../utils/bengali';

export function ServicesPage() {
  const { services, categories, loadingPublic, navigate } = useApp();
  const [selectedCategory, setSelectedCategory] = useState<string>('all');

  const filtered =
    selectedCategory === 'all' ? services : services.filter((s) => s.category_id === selectedCategory);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <div className="max-w-3xl space-y-3 mb-10">
        <p className="text-base sm:text-lg font-medium text-[#7C3AED]">সার্ভিস ক্যাটালগ</p>
        <h1 className="font-heading text-3xl sm:text-4xl font-bold text-[#1F1930]">
          মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিসের সেবাসমূহ
        </h1>
        <p className="text-[17px] sm:text-lg lg:text-xl text-[#4B445C] leading-relaxed">
          বিয়ে, কর্পোরেট ইভেন্ট, ক্যাটারিং, ফ্লোরাল ডেকোরেশন ও প্রফেশনাল সাউন্ড সিস্টেমের সকল প্যাকেজ ও মূল্য তালিকা।
        </p>
      </div>

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2 mb-10 pb-4 border-b border-[#EDE6F5]" role="tablist" aria-label="সার্ভিস ক্যাটাগরি ফিল্টার">
        <button
          type="button"
          onClick={() => setSelectedCategory('all')}
          className={`px-4 py-2 rounded-lg text-sm transition-colors whitespace-nowrap cursor-pointer ${
            selectedCategory === 'all'
              ? 'bg-[#FF3558] text-white font-bold'
              : 'bg-white border border-[#EDE6F5] font-medium text-[#4B445C] hover:bg-[#FFF1F8]'
          }`}
        >
          সবগুলো ({toBengaliDigits(services.length)})
        </button>
        {categories.map((cat) => (
          <button
            key={cat.id}
            type="button"
            onClick={() => setSelectedCategory(cat.id)}
            className={`px-4 py-2 rounded-lg text-sm transition-colors whitespace-nowrap cursor-pointer ${
              selectedCategory === cat.id
                ? 'bg-[#FF3558] text-white font-bold'
                : 'bg-white border border-[#EDE6F5] font-medium text-[#4B445C] hover:bg-[#FFF1F8]'
            }`}
          >
            {cat.name_bn}
          </button>
        ))}
      </div>

      {loadingPublic ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, idx) => (
            <div key={idx} className="h-96 rounded-xl bg-white border border-[#EDE6F5] animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-xl border border-[#EDE6F5] p-12 text-center space-y-3">
          <p className="text-lg font-semibold text-[#1F1930]">এই ক্যাটাগরিতে কোনো সার্ভিস পাওয়া যায়নি</p>
          <button
            type="button"
            onClick={() => setSelectedCategory('all')}
            className="px-5 py-2.5 rounded-lg text-sm font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] transition-colors cursor-pointer"
          >
            সকল সার্ভিস দেখুন
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {filtered.map((srv, idx) => {
            const img = srv.images.find((i) => i.is_primary)?.image_url || srv.images[0]?.image_url || '';
            return (
              <motion.article
                key={srv.id}
                data-testid="service-card"
                initial={{ opacity: 0, scale: 0.88 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true, amount: 0.12 }}
                transition={{ duration: 0.42, delay: (idx % 6) * 0.07, ease: [0.22, 1, 0.36, 1] }}
                whileHover={{ scale: 1.03 }}
                className="group bg-white rounded-xl border border-[#EDE6F5] overflow-hidden flex flex-col hover:border-[#D8B4FE] hover:shadow-lg transition-[border-color,box-shadow] will-change-transform"
              >
                <div className="aspect-[4/3] bg-[#F8F7FA] overflow-hidden">
                  <ResilientImage
                    src={img}
                    alt={srv.title_bn}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="p-6 flex-1 flex flex-col justify-between space-y-5">
                  <div className="space-y-3">
                    <p className="text-sm sm:text-[15px] lg:text-base text-[#6B5E80]">
                      {srv.category_name_bn} <span aria-hidden="true">·</span> {toBengaliDigits(srv.packages.length)}টি প্যাকেজ
                    </p>
                    <h2 className="font-heading text-xl sm:text-[22px] font-bold text-[#1F1930]">{srv.title_bn}</h2>
                    <p className="text-base sm:text-[17px] lg:text-lg text-[#4B445C] leading-relaxed">{srv.short_description_bn}</p>
                    <ul className="space-y-2 pt-1">
                      {srv.features_bn.slice(0, 3).map((f, i) => (
                        <li key={i} className="flex items-start gap-2 text-base sm:text-[17px] lg:text-lg text-[#362E46] leading-relaxed">
                          <Check className="w-4 h-4 text-[#7C3AED] shrink-0 mt-1" aria-hidden="true" />
                          <span>{f}</span>
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="pt-4 border-t border-[#F3EDF8] flex items-center justify-between gap-3">
                    <div>
                      <span className="text-xs text-[#6B5E80] block">শুরুর মূল্য</span>
                      <span className="text-base font-bold text-[#7C3AED] tabular-nums">
                        {formatBDT(srv.starting_price)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/services/${srv.slug}`)}
                        className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-[#E2D6F3] text-[#1F1930] hover:bg-[#FFF1F8] cursor-pointer"
                      >
                        বিস্তারিত দেখুন
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/booking?service=${srv.id}`)}
                        className="px-3.5 py-2 rounded-lg text-xs font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] transition-colors cursor-pointer"
                      >
                        বুকিং করুন
                      </button>
                    </div>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}
    </div>
  );
}
