import { useEffect, useState } from 'react';
import { ArrowLeft, Check, MessageCircle, Star } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ResilientImage } from '../../components/ui/ResilientImage';
import { CustomerAvailabilityCalendar } from '../../components/booking/CustomerAvailabilityCalendar';
import { apiFetch } from '../../utils/api';
import { DEFAULT_REVIEWS, DEFAULT_SERVICES } from '../../data/defaultCatalog';
import { buildWhatsAppUrl, formatBDT, formatBengaliDate, toBengaliDigits } from '../../utils/bengali';
import type { Review, Service } from '../../types';

export function ServiceDetailPage({ slug }: { slug: string }) {
  const { navigate, settings, services: contextServices } = useApp();
  const [service, setService] = useState<Service | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [related, setRelated] = useState<Service[]>([]);
  const [activeImg, setActiveImg] = useState<string>('');
  const [previewDate, setPreviewDate] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    setLoading(true);
    setError('');
    apiFetch<{ service: Service; reviews: Review[]; related: Service[] }>(`/api/services/${slug}`)
      .then((res) => {
        setService(res.service);
        setReviews(res.reviews);
        setRelated(res.related);
        setActiveImg(res.service.images[0]?.image_url || '');
      })
      .catch((err) => {
        const pool = contextServices.length > 0 ? contextServices : DEFAULT_SERVICES;
        const match = pool.find((s) => s.slug === slug);
        if (match) {
          setService(match);
          setReviews(DEFAULT_REVIEWS.filter((r) => r.service_id === match.id));
          setRelated(pool.filter((s) => s.id !== match.id).slice(0, 3));
          setActiveImg(match.images[0]?.image_url || '');
        } else {
          setError(err instanceof Error ? err.message : 'সার্ভিস লোড করতে সমস্যা হয়েছে');
        }
      })
      .finally(() => setLoading(false));
  }, [slug, contextServices]);

  if (loading) {
    return (
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="h-96 rounded-2xl bg-white border border-[#EDE6F5] animate-pulse" />
      </div>
    );
  }

  if (error || !service) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-20 text-center space-y-4">
        <h1 className="font-heading text-2xl font-bold text-[#1F1930]">{error || 'সার্ভিস পাওয়া যায়নি'}</h1>
        <button
          type="button"
          onClick={() => navigate('/services')}
          className="px-5 py-2.5 rounded-lg text-sm font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] transition-colors cursor-pointer"
        >
          সকল সার্ভিসে ফিরে যান
        </button>
      </div>
    );
  }

  const waUrl = buildWhatsAppUrl(
    settings?.whatsapp_number || '8801711000000',
    `আসসালামু আলাইকুম, আমি "${service.title_bn}" সার্ভিসটি বুকিং ও প্যাকেজ সম্পর্কে বিস্তারিত জানতে চাই।`
  );

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-14">
      <div>
        <button
          type="button"
          onClick={() => navigate('/services')}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#7C3AED] hover:text-[#1F1930] mb-6 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>সকল সার্ভিসে ফিরে যান</span>
        </button>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Images */}
          <div className="lg:col-span-7 space-y-3">
            <div className="aspect-[16/10] rounded-2xl overflow-hidden border border-[#EDE6F5] bg-white">
              <ResilientImage src={activeImg} alt={service.title_bn} className="w-full h-full object-cover" />
            </div>
            {service.images.length > 1 && (
              <div className="flex items-center gap-3 overflow-x-auto pb-1">
                {service.images.map((img) => (
                  <button
                    key={img.id}
                    type="button"
                    onClick={() => setActiveImg(img.image_url)}
                    className={`w-24 h-18 rounded-lg overflow-hidden border-2 shrink-0 cursor-pointer ${
                      activeImg === img.image_url ? 'border-[#7C3AED]' : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                  >
                    <ResilientImage src={img.image_url} alt={img.alt_bn || service.title_bn} className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Info & CTAs */}
          <div className="lg:col-span-5 bg-white rounded-2xl border border-[#EDE6F5] p-6 sm:p-7 space-y-5">
            <div>
              <p className="text-sm sm:text-base font-medium text-[#7C3AED]">
                {service.category_name_bn} <span aria-hidden="true">·</span> দৈনিক ধারণক্ষমতা: {toBengaliDigits(service.daily_capacity)}টি ইভেন্ট
              </p>
              <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#1F1930] mt-2">{service.title_bn}</h1>
            </div>
            <p className="text-base sm:text-lg lg:text-[19px] text-[#4B445C] leading-relaxed">{service.full_description_bn}</p>

            <div className="pt-2 border-t border-[#F3EDF8]">
              <span className="text-xs sm:text-sm text-[#6B5E80]">শুরুর প্যাকেজ মূল্য</span>
              <p className="text-2xl sm:text-3xl font-bold text-[#7C3AED] tabular-nums mt-0.5">
                {formatBDT(service.starting_price)}
              </p>
            </div>

            <div className="space-y-2">
              <h2 className="text-base sm:text-lg font-semibold text-[#1F1930]">সার্ভিসের মূল বৈশিষ্ট্যসমূহ</h2>
              <ul className="space-y-2">
                {service.features_bn.map((f, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-base sm:text-[17px] lg:text-lg text-[#362E46] leading-relaxed">
                    <Check className="w-4 h-4 text-[#7C3AED] shrink-0 mt-1" aria-hidden="true" />
                    <span>{f}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-3 flex flex-col sm:flex-row gap-3">
              <button
                type="button"
                onClick={() =>
                  navigate(`/booking?service=${service.id}${previewDate ? `&date=${previewDate}` : ''}`)
                }
                className="flex-1 py-3 px-5 rounded-lg text-sm font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] transition-colors cursor-pointer"
              >
                বুকিং করুন
              </button>
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-2 py-3 px-5 rounded-lg text-sm font-semibold border border-[#16A34A] text-[#15803D] hover:bg-emerald-50 transition-colors"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>WhatsApp</span>
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Packages */}
      {service.packages.length > 0 && (
        <section className="space-y-6">
          <h2 className="font-heading text-2xl font-bold text-[#1F1930]">উপলব্ধ প্যাকেজসমূহ</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {service.packages.map((pkg) => (
              <div
                key={pkg.id}
                className={`bg-white rounded-xl border p-6 flex flex-col justify-between space-y-5 ${
                  pkg.is_popular ? 'border-[#7C3AED] ring-1 ring-[#FF8FD0]/50' : 'border-[#EDE6F5]'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-heading text-xl font-black text-[#1F1930]">{pkg.name_bn}</h3>
                    {pkg.is_popular && (
                      <span className="text-xs font-semibold text-[#7C3AED]">জনপ্রিয়</span>
                    )}
                  </div>
                  <p className="text-base sm:text-[17px] lg:text-lg text-[#4B445C] leading-relaxed">{pkg.description_bn}</p>
                  <p className="text-2xl sm:text-3xl font-bold text-[#7C3AED] tabular-nums">{formatBDT(pkg.price)}</p>
                  <ul className="space-y-2 pt-2 border-t border-[#F3EDF8]">
                    {pkg.features_bn.map((feat, idx) => (
                      <li key={idx} className="flex items-start gap-2 text-base sm:text-[17px] lg:text-lg text-[#362E46] leading-relaxed">
                        <Check className="w-4 h-4 text-[#7C3AED] shrink-0 mt-1" aria-hidden="true" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <button
                  type="button"
                  onClick={() => navigate(`/booking?service=${service.id}&package=${pkg.id}`)}
                  className="w-full py-2.5 rounded-lg text-sm font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] transition-colors cursor-pointer"
                >
                  এই প্যাকেজটি বুকিং করুন
                </button>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Availability Preview + Reviews */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
        <div className="space-y-4">
          <h2 className="font-heading text-2xl font-bold text-[#1F1930]">সার্ভিসের তারিখ প্রাপ্যতা দেখুন</h2>
          <p className="text-base sm:text-[17px] lg:text-lg text-[#4B445C] leading-relaxed">
            পছন্দের সবুজ বা কমলা তারিখে ক্লিক করে সরাসরি সেই তারিখের জন্য বুকিং শুরু করতে পারেন।
          </p>
          <CustomerAvailabilityCalendar
            serviceId={service.id}
            selectedDate={previewDate}
            onSelectDate={(d) => setPreviewDate(d)}
          />
          {previewDate && (
            <div className="flex items-center justify-between bg-[#FFF1F8] border border-[#F7B6DC] rounded-lg px-4 py-3 text-sm sm:text-base">
              <span>নির্বাচিত তারিখ: <strong>{formatBengaliDate(previewDate)}</strong></span>
              <button
                type="button"
                onClick={() => navigate(`/booking?service=${service.id}&date=${previewDate}`)}
                className="font-semibold text-[#7C3AED] hover:underline cursor-pointer"
              >
                এগিয়ে যান →
              </button>
            </div>
          )}
        </div>

        <div className="space-y-4">
          <h2 className="font-heading text-2xl font-bold text-[#1F1930]">গ্রাহক রিভিউ</h2>
          {reviews.length === 0 ? (
            <div className="bg-white rounded-xl border border-[#EDE6F5] p-6 text-base text-[#4B445C]">
              এই সার্ভিসে এখনো কোনো রিভিউ যুক্ত হয়নি।
            </div>
          ) : (
            <div className="space-y-4">
              {reviews.map((r) => (
                <div key={r.id} className="bg-white rounded-xl border border-[#EDE6F5] p-5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-base text-[#1F1930]">{r.customer_name}</span>
                    <div className="flex items-center gap-0.5">
                      {Array.from({ length: r.rating }).map((_, i) => (
                        <Star key={i} className="w-3.5 h-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                      ))}
                    </div>
                  </div>
                  <p className="text-base sm:text-[17px] lg:text-lg text-[#4B445C] leading-relaxed">{r.comment_bn}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      {/* Related Services */}
      {related.length > 0 && (
        <section className="space-y-6 pt-4 border-t border-[#EDE6F5]">
          <h2 className="font-heading text-2xl font-bold text-[#1F1930]">অন্যান্য সম্পর্কিত সার্ভিস</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {related.map((rel) => (
              <div
                key={rel.id}
                onClick={() => navigate(`/services/${rel.slug}`)}
                className="bg-white rounded-xl border border-[#EDE6F5] overflow-hidden cursor-pointer hover:border-[#D8B4FE] transition-colors"
              >
                <div className="aspect-[4/3] bg-[#F8F7FA]">
                  <ResilientImage
                    src={rel.images[0]?.image_url || ''}
                    alt={rel.title_bn}
                    className="w-full h-full object-cover"
                  />
                </div>
                <div className="p-4">
                  <h3 className="font-heading text-lg sm:text-xl font-black text-[#1F1930]">{rel.title_bn}</h3>
                  <p className="text-base sm:text-lg font-semibold text-[#7C3AED] mt-1 tabular-nums">
                    {formatBDT(rel.starting_price)} থেকে
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
