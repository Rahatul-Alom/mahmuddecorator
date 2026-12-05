import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  MessageCircle,
  Phone,
  ShieldCheck,
  Star,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ResilientImage } from '../../components/ui/ResilientImage';
import { AnimatedBengaliCounter } from '../../components/ui/AnimatedBengaliCounter';
import { buildWhatsAppUrl, formatBDT, formatBengaliDate, toBengaliDigits } from '../../utils/bengali';
import { apiFetch } from '../../utils/api';
import { DEFAULT_GALLERY, DEFAULT_REVIEWS } from '../../data/defaultCatalog';
import type { GalleryItem, Review } from '../../types';

const FAQ_ITEMS = [
  {
    q: 'ইভেন্টের কত দিন আগে বুকিং দেওয়া উচিত?',
    a: 'বিয়ে, বৌভাত বা বড় কর্পোরেট ইভেন্টের ক্ষেত্রে কমপক্ষে ১৫ থেকে ৩০ দিন আগে বুকিং নিশ্চিত করা উত্তম। তবে খালি স্লট থাকলে জরুরি বুকিংও নেওয়া হয়।',
  },
  {
    q: 'বুকিং কনফার্ম করতে কত টাকা অগ্রিম দিতে হয়?',
    a: 'বুকিং আবেদন যাচাই করার পর তারিখ নিশ্চিত করতে মোট প্যাকেজ মূল্যের ৩০% থেকে ৪০% অগ্রিম পেমেন্ট (নগদ, বিকাশ, নগদ বা ব্যাংক ট্রান্সফার) করতে হয়।',
  },
  {
    q: 'আমরা কি প্যাকেজের বাইরে কাস্টম ডিজাইন বা সাউন্ড সিস্টেম নিতে পারব?',
    a: 'অবশ্যই। আপনার ভেন্যু, অতিথির সংখ্যা ও বাজেট অনুযায়ী আমরা কাস্টম স্টেজ, ফ্লোরাল ডেকোরেশন, ক্যাটারিং ও লাইন অ্যারে সাউন্ড সিস্টেম কম্বো করে দিই।',
  },
  {
    q: 'অনুষ্ঠানের দিন সাউন্ড বা লাইটিংয়ের জন্য কোনো টেকনিশিয়ান থাকবেন কি?',
    a: 'হ্যাঁ, প্রতিটি সাউন্ড, লাইটিং ও স্টেজ প্যাকেজের সাথে আমাদের অভিজ্ঞ সাউন্ড ইঞ্জিনিয়ার ও টেকনিক্যাল টিম অনুষ্ঠান শেষ হওয়া পর্যন্ত উপস্থিত থাকেন।',
  },
];

export function HomePage() {
  const { navigate, settings, services, categories } = useApp();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [gallery, setGallery] = useState<GalleryItem[]>([]);
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  useEffect(() => {
    apiFetch<Review[]>('/api/reviews')
      .then((r) => setReviews(r.length > 0 ? r : DEFAULT_REVIEWS))
      .catch(() => setReviews(DEFAULT_REVIEWS));
    apiFetch<GalleryItem[]>('/api/gallery')
      .then((g) => setGallery((g.length > 0 ? g : DEFAULT_GALLERY).slice(0, 6)))
      .catch(() => setGallery(DEFAULT_GALLERY.slice(0, 6)));
  }, []);

  const waUrl = buildWhatsAppUrl(
    settings?.whatsapp_number || '8801711000000',
    'আসসালামু আলাইকুম, আমি মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস থেকে একটি ইভেন্ট বুকিং করতে চাই।'
  );

  const featuredServices = services.slice(0, 6);

  return (
    <div>
      {/* 1. Hero Section */}
      <section className="relative bg-[#1F1930] text-white overflow-hidden">
        <div className="absolute inset-0">
          <ResilientImage
            src="/src/assets/images/hero_wedding_stage_1796368423940.jpg"
            alt="মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিসের বিলাসবহুল ওয়েডিং স্টেজ ডেকোরেশন"
            loading="eager"
            className="w-full h-full object-cover opacity-55"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#1F1930]/95 via-[#1F1930]/80 to-[#1F1930]/40" />
        </div>

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-20 sm:py-28 lg:py-32">
          <motion.div
            initial={{ opacity: 0, y: 16 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45 }}
            className="max-w-2xl space-y-6"
          >
            <p className="text-lg sm:text-xl lg:text-2xl font-bold text-[#F7B6DC] tracking-wide">
              মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস · ঢাকা ও সারাদেশে
            </p>
            <h1 className="font-heading text-3xl sm:text-5xl lg:text-6xl font-bold leading-tight text-white">
              আপনার স্বপ্নের আয়োজন, আমাদের অভিজাত সাজ ও নির্ভুল সাউন্ড
            </h1>
            <p className="text-[17px] sm:text-lg lg:text-xl text-[#E6DCF2] leading-relaxed">
              বিয়ে, গায়ে হলুদ, কর্পোরেট ইভেন্ট, রয়্যাল ক্যাটারিং ও প্রফেশনাল লাইন অ্যারে সাউন্ড সিস্টেম—সঠিক তারিখের প্রাপ্যতা দেখে এখনই অনলাইনে বুকিং করুন।
            </p>
            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => navigate('/booking')}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg text-sm sm:text-base font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] shadow-lg transition-colors cursor-pointer"
              >
                <span>বুকিং করুন</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </button>
              <a
                href={waUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-lg text-sm sm:text-base font-semibold text-white border border-white/30 bg-white/10 hover:bg-white/20 backdrop-blur-sm transition-colors"
              >
                <MessageCircle className="w-4 h-4 text-[#FF8FD0]" aria-hidden="true" />
                <span>WhatsApp-এ যোগাযোগ করুন</span>
              </a>
            </div>
          </motion.div>

          {/* Clean single-level proof strip below hero */}
          <div className="mt-14 pt-8 border-t border-white/15 grid grid-cols-2 lg:grid-cols-4 gap-6">
            {[
              {
                target: 40,
                suffix: 'বছর+',
                useGrouping: false,
                label: 'বছরের ইভেন্ট ম্যানেজমেন্ট ও সাউন্ড সিস্টেম অভিজ্ঞতা',
              },
              {
                target: 1500,
                suffix: '+',
                useGrouping: true,
                label: 'সফল বিয়ে ও কর্পোরেট আয়োজন',
              },
              {
                target: 6,
                suffix: 'টি',
                useGrouping: false,
                label: 'পূর্ণাঙ্গ ডেকোরেশন ও সাউন্ড বিভাগ',
              },
              {
                target: 100,
                suffix: '%',
                useGrouping: false,
                label: 'সময়নিষ্ঠ সেটআপ ও টেকনিক্যাল সাপোর্ট',
              },
            ].map((stat, idx) => (
              <motion.div
                key={stat.label}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.45, delay: 0.1 + idx * 0.08, ease: [0.22, 1, 0.36, 1] }}
              >
                <p
                  className="font-heading text-3xl sm:text-4xl font-bold text-[#FF8FD0] tabular-nums"
                  data-testid={`hero-stat-${idx}`}
                >
                  <AnimatedBengaliCounter
                    target={stat.target}
                    suffix={stat.suffix}
                    useGrouping={stat.useGrouping}
                    durationMs={1350}
                  />
                </p>
                <p className="text-base sm:text-lg text-[#D8CFE8] mt-1.5 leading-snug">{stat.label}</p>
              </motion.div>
            ))}
          </div>
        </div>
      </section>

      {/* 2. Featured Services */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div className="space-y-2 max-w-2xl">
            <p className="text-base sm:text-lg font-medium text-[#7C3AED]">আমাদের বিশেষায়িত সেবাসমূহ</p>
            <h2 className="font-heading text-2xl sm:text-4xl font-bold text-[#1F1930]">
              প্রতিটি উৎসবের জন্য পরিপূর্ণ ডেকোরেশন ও সাউন্ড সমাধান
            </h2>
          </div>
          <button
            type="button"
            onClick={() => navigate('/services')}
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#7C3AED] hover:text-[#1F1930] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>সকল সার্ভিস দেখুন</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {featuredServices.length === 0
            ? Array.from({ length: 6 }).map((_, idx) => (
                <div key={idx} className="bg-white rounded-xl border border-[#EDE6F5] overflow-hidden animate-pulse">
                  <div className="aspect-[4/3] bg-[#F3EDF8]" />
                  <div className="p-5 space-y-3">
                    <div className="h-3 w-24 bg-[#F3EDF8] rounded" />
                    <div className="h-5 w-3/4 bg-[#F3EDF8] rounded" />
                    <div className="h-4 w-full bg-[#F3EDF8] rounded" />
                  </div>
                </div>
              ))
            : featuredServices.map((srv, idx) => {
            const primaryImg = srv.images.find((i) => i.is_primary)?.image_url || srv.images[0]?.image_url || '';
            return (
              <motion.article
                key={srv.id}
                data-testid="home-service-card"
                initial={{ opacity: 0, scale: 0.88 }}
                whileInView={{ opacity: 1, scale: 1 }}
                viewport={{ once: true, amount: 0.12 }}
                transition={{ duration: 0.42, delay: idx * 0.07, ease: [0.22, 1, 0.36, 1] }}
                whileHover={{ scale: 1.03 }}
                className="group bg-white rounded-xl border border-[#EDE6F5] overflow-hidden flex flex-col hover:border-[#D8B4FE] hover:shadow-lg transition-[border-color,box-shadow] will-change-transform"
              >
                <div className="aspect-[4/3] overflow-hidden bg-[#F8F7FA]">
                  <ResilientImage
                    src={primaryImg}
                    alt={srv.title_bn}
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                </div>
                <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                  <div className="space-y-2">
                    <p className="text-sm sm:text-[15px] lg:text-base text-[#6B5E80]">
                      {srv.category_name_bn} <span aria-hidden="true">·</span> {toBengaliDigits(srv.packages.length)}টি প্যাকেজ
                    </p>
                    <h3 className="font-heading text-xl sm:text-[22px] font-black text-[#1F1930] leading-snug">{srv.title_bn}</h3>
                    <p className="text-base sm:text-[17px] lg:text-lg text-[#4B445C] leading-relaxed line-clamp-3">{srv.short_description_bn}</p>
                  </div>

                  <div className="pt-4 border-t border-[#F3EDF8] flex items-center justify-between gap-3">
                    <div>
                      <span className="text-xs text-[#6B5E80] block">শুরু হচ্ছে</span>
                      <span className="text-base font-bold text-[#7C3AED] tabular-nums">
                        {formatBDT(srv.starting_price)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => navigate(`/services/${srv.slug}`)}
                        className="px-3.5 py-2 rounded-lg text-xs font-semibold border border-[#E2D6F3] text-[#1F1930] hover:bg-[#FFF1F8] transition-colors whitespace-nowrap cursor-pointer"
                      >
                        বিস্তারিত দেখুন
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate(`/booking?service=${srv.id}`)}
                        className="px-3.5 py-2 rounded-lg text-xs font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] transition-colors whitespace-nowrap cursor-pointer"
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
      </section>

      {/* 3. Why Choose Us & How Booking Works */}
      <section className="bg-white border-y border-[#EDE6F5]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20 grid grid-cols-1 lg:grid-cols-2 gap-12 items-start">
          {/* Why Choose Us */}
          <div className="space-y-6">
            <div className="space-y-2">
              <p className="text-base sm:text-lg font-medium text-[#7C3AED]">কেন আমাদের বেছে নেবেন</p>
              <h2 className="font-heading text-2xl sm:text-3xl font-bold text-[#1F1930]">
                অভিজাত মান, স্বচ্ছ মূল্য এবং শতভাগ নির্ভরযোগ্যতা
              </h2>
            </div>
            <div className="space-y-4">
              {[
                {
                  title: 'নিজস্ব ও আধুনিক ডেকোরেশন এবং সাউন্ড ইনভেন্টরি',
                  desc: 'লাইন অ্যারে স্পিকার থেকে শুরু করে তাজা ফুলের স্টেজ—সবকিছু আমাদের নিজস্ব স্টক থেকে পরিচালিত হয়।',
                },
                {
                  title: 'রিয়েল-টাইম তারিখ ও ইকুইপমেন্ট প্রাপ্যতা যাচাই',
                  desc: 'একই দিনে ওভারবুকিংয়ের ঝুঁকি নেই। বুকিংয়ের আগেই সিস্টেমে খালি স্লট যাচাই করা হয়।',
                },
                {
                  title: 'দক্ষ সাউন্ড ইঞ্জিনিয়ার ও ক্রিয়েটিভ ডিজাইনার টিম',
                  desc: 'ইভেন্টের শুরু থেকে শেষ পর্যন্ত আমাদের প্রশিক্ষিত টেকনিক্যাল ও হসপিটালিটি টিম পাশে থাকে।',
                },
              ].map((item, idx) => (
                <div key={idx} className="flex items-start gap-3.5 pb-4 border-b border-[#F3EDF8] last:border-b-0">
                  <ShieldCheck className="w-5 h-5 text-[#7C3AED] shrink-0 mt-0.5" aria-hidden="true" />
                  <div>
                    <h3 className="text-lg font-black text-[#1F1930]">{item.title}</h3>
                    <p className="text-base sm:text-[17px] lg:text-lg text-[#4B445C] mt-1 leading-relaxed">{item.desc}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* How Booking Works */}
          <div className="bg-[#FFF1F8]/60 rounded-2xl border border-[#F7B6DC]/60 p-6 sm:p-8 space-y-6">
            <div className="space-y-1">
              <p className="text-base sm:text-lg font-medium text-[#7C3AED]">সহজ বুকিং প্রক্রিয়া</p>
              <h2 className="font-heading text-2xl font-bold text-[#1F1930]">কীভাবে বুকিং সম্পন্ন করবেন</h2>
            </div>
            <ol className="space-y-4">
              {[
                'আপনার কাঙ্ক্ষিত সার্ভিস ক্যাটাগরি ও পছন্দের প্যাকেজ নির্বাচন করুন।',
                'ক্যালেন্ডার থেকে ইভেন্টের তারিখ ও সময়সূচি যাচাই করে স্লট বাছাই করুন।',
                'ভেন্যু, অতিথির সংখ্যা ও আপনার যোগাযোগের তথ্য দিয়ে আবেদন জমা দিন।',
                'বুকিং আইডি সংগ্রহ করুন; আমাদের টিম যাচাই করে দ্রুত কনফার্মেশন জানাবে।',
              ].map((stepText, idx) => (
                <li key={idx} className="flex items-start gap-3.5 text-base sm:text-lg lg:text-[19px]">
                  <span className="font-heading text-lg font-bold text-[#7C3AED] tabular-nums shrink-0 mt-0.5">
                    {toBengaliDigits(`০${idx + 1}.`)}
                  </span>
                  <span className="text-[#1F1930] leading-relaxed">{stepText}</span>
                </li>
              ))}
            </ol>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => navigate('/booking')}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg text-sm font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] transition-colors cursor-pointer"
              >
                <CalendarCheck className="w-4 h-4" aria-hidden="true" />
                <span>এখনই তারিখ যাচাই ও বুকিং করুন</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 4. Featured Gallery */}
      {gallery.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-base sm:text-lg font-medium text-[#7C3AED]">আমাদের কাজের ঝলক</p>
              <h2 className="font-heading text-2xl sm:text-3xl font-bold text-[#1F1930] mt-1">
                সম্প্রতি আয়োজিত ইভেন্ট গ্যালারি
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/gallery')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#7C3AED] hover:text-[#1F1930] cursor-pointer"
            >
              <span>সম্পূর্ণ গ্যালারি দেখুন</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 overflow-x-clip py-2">
            {gallery.map((g, idx) => (
              <motion.button
                key={g.id}
                type="button"
                data-testid="home-gallery-card"
                onClick={() => navigate('/gallery')}
                initial={{
                  opacity: 0,
                  x: idx % 2 === 0 ? -36 : 36,
                  y: 24,
                  rotate: idx % 2 === 0 ? -1.5 : 1.5,
                }}
                whileInView={{ opacity: 1, x: 0, y: 0, rotate: 0 }}
                viewport={{ once: true, amount: 0.12 }}
                transition={{ duration: 0.5, delay: idx * 0.08, ease: [0.16, 1, 0.3, 1] }}
                whileHover={{ y: -6 }}
                className="group relative rounded-xl overflow-hidden border border-[#EDE6F5] aspect-[4/3] w-full text-left bg-[#1F1930] hover:shadow-xl transition-shadow cursor-pointer block will-change-transform"
              >
                <ResilientImage
                  src={g.image_url}
                  alt={g.title_bn}
                  className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#1F1930]/85 via-[#1F1930]/20 to-transparent flex flex-col justify-end p-4 text-white">
                  <div className="transform group-hover:-translate-y-1 transition-transform duration-300">
                    <span className="text-xs text-[#F7B6DC]">
                      {g.category_bn} <span aria-hidden="true">·</span> {g.event_location_bn}
                    </span>
                    <h3 className="font-heading text-base font-black mt-0.5">{g.title_bn}</h3>
                  </div>
                </div>
              </motion.button>
            ))}
          </div>
        </section>
      )}

      {/* 5. Promotional Categories & Packages Strip */}
      <section className="bg-gradient-to-r from-[#1F1930] via-[#2C1E4A] to-[#1F1930] text-white py-14">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col lg:flex-row items-start lg:items-center justify-between gap-8">
          <div className="space-y-2 max-w-2xl">
            <p className="text-base sm:text-lg font-medium text-[#FF8FD0]">বিশেষ কম্বো প্যাকেজ</p>
            <h2 className="font-heading text-2xl sm:text-3xl font-bold">
              ওয়েডিং স্টেজ, লাইটিং ও সাউন্ড সিস্টেম একসাথে বুকিংয়ে বিশেষ সুবিধা
            </h2>
            <p className="text-base sm:text-lg lg:text-xl text-[#D8CFE8]">
              আমাদের {toBengaliDigits(categories.length || 6)}টি বিশেষায়িত সার্ভিস থেকে আপনার পছন্দমতো প্যাকেজ বেছে নিন।
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              onClick={() => navigate('/booking')}
              className="px-6 py-3 rounded-lg text-sm font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] transition-colors cursor-pointer"
            >
              অনলাইন বুকিং শুরু করুন
            </button>
            <button
              type="button"
              onClick={() => navigate('/booking-status')}
              className="px-5 py-3 rounded-lg text-sm font-semibold text-white border border-white/25 hover:bg-white/10 transition-colors cursor-pointer"
            >
              বুকিং স্ট্যাটাস দেখুন
            </button>
          </div>
        </div>
      </section>

      {/* 6. Customer Reviews (Continuous Marquee) */}
      {reviews.length > 0 && (
        <section className="py-16 sm:py-20 overflow-hidden">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-base sm:text-lg font-medium text-[#7C3AED]">গ্রাহকদের অভিজ্ঞতা</p>
              <h2 className="font-heading text-2xl sm:text-3xl font-bold text-[#1F1930] mt-1">
                আমাদের সম্মানিত কাস্টমারদের মতামত
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/reviews')}
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#7C3AED] hover:text-[#1F1930] cursor-pointer"
            >
              <span>সব রিভিউ ও মতামত দিন</span>
              <ArrowRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>

          <div
            className="marquee-group relative overflow-hidden py-2"
            style={{
              maskImage: 'linear-gradient(to right, transparent, black 4%, black 96%, transparent)',
              WebkitMaskImage: 'linear-gradient(to right, transparent, black 4%, black 96%, transparent)',
            }}
          >
            <div className="flex w-max animate-marquee" data-testid="reviews-marquee">
              {[0, 1].map((dupIdx) => (
                <div
                  key={dupIdx}
                  aria-hidden={dupIdx === 1}
                  className="flex items-stretch gap-6 pr-6 shrink-0"
                >
                  {reviews.map((r) => (
                    <article
                      key={`${dupIdx}-${r.id}`}
                      className="w-[300px] sm:w-[370px] shrink-0 bg-white rounded-xl border border-[#EDE6F5] p-6 flex flex-col justify-between gap-4 hover:border-[#D8B4FE] transition-colors"
                    >
                      <div className="space-y-3">
                        <div className="flex items-center gap-1 text-amber-500" aria-label={`রেটিং ${toBengaliDigits(r.rating)} স্টার`}>
                          {Array.from({ length: 5 }).map((_, i) => (
                            <Star
                              key={i}
                              className={`w-4 h-4 ${i < r.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-200'}`}
                              aria-hidden="true"
                            />
                          ))}
                        </div>
                        <p className="text-base sm:text-[17px] lg:text-lg text-[#362E46] leading-relaxed">“{r.comment_bn}”</p>
                      </div>
                      <div className="pt-3 border-t border-[#F3EDF8]">
                        <p className="text-base sm:text-lg font-bold text-[#1F1930]">{r.customer_name}</p>
                        <p className="text-sm sm:text-[15px] text-[#6B5E80] mt-0.5">
                          {r.event_category_bn} <span aria-hidden="true">·</span> {formatBengaliDate(r.review_date)}
                        </p>
                      </div>
                    </article>
                  ))}
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* 7. FAQ Section & Direct Contact CTA */}
      <section className="bg-white border-t border-[#EDE6F5]">
        <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="text-center mb-10 space-y-2">
            <p className="text-base sm:text-lg font-medium text-[#7C3AED]">সাধারণ জিজ্ঞাসা</p>
            <h2 className="font-heading text-2xl sm:text-3xl font-bold text-[#1F1930]">সচরাচর জিজ্ঞাসিত প্রশ্নোত্তর</h2>
          </div>

          <div className="space-y-3">
            {FAQ_ITEMS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={idx} className="border border-[#EDE6F5] rounded-xl overflow-hidden">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaq(isOpen ? null : idx)}
                    className="w-full px-5 py-4 text-left flex items-center justify-between gap-4 bg-white hover:bg-[#FFF1F8]/40 transition-colors cursor-pointer"
                  >
                    <span className="font-semibold text-base sm:text-lg text-[#1F1930]">{item.q}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-[#7C3AED] shrink-0 transition-transform ${isOpen ? 'rotate-180' : ''}`}
                      aria-hidden="true"
                    />
                  </button>
                  {isOpen && <div className="px-5 pb-4 text-base sm:text-[17px] lg:text-lg text-[#4B445C] leading-relaxed">{item.a}</div>}
                </div>
              );
            })}
          </div>

          <div className="mt-12 rounded-2xl bg-[#FFF1F8] border border-[#F7B6DC] p-6 sm:p-8 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-6">
            <div className="space-y-1">
              <h3 className="font-heading text-xl sm:text-2xl font-black text-[#1F1930]">সরাসরি পরামর্শ প্রয়োজন?</h3>
              <p className="text-base sm:text-lg text-[#4B445C]">
                আমাদের সাথে ফোনে কথা বলুন: <span className="font-semibold tabular-nums">{toBengaliDigits(settings?.primary_phone || '+8801711000000')}</span>
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/contact')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold bg-white border border-[#E2D6F3] text-[#1F1930] hover:bg-[#F8F7FA] cursor-pointer"
              >
                <Phone className="w-4 h-4 text-[#7C3AED]" aria-hidden="true" />
                <span>যোগাযোগ পাতা</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/booking')}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>বুকিং করুন</span>
              </button>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
