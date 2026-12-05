import React, { useEffect, useState } from 'react';
import { CheckCircle2, Star } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { DEFAULT_REVIEWS } from '../../data/defaultCatalog';
import { useApp } from '../../context/AppContext';
import { formatBengaliDate, toBengaliDigits } from '../../utils/bengali';
import type { Review } from '../../types';

export function ReviewsPage() {
  const { categories, services } = useApp();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [loading, setLoading] = useState(true);

  const [customerName, setCustomerName] = useState('');
  const [eventCat, setEventCat] = useState('ওয়েডিং ডেকোরেশন');
  const [serviceId, setServiceId] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    setLoading(true);
    apiFetch<Review[]>('/api/reviews')
      .then(setReviews)
      .catch(() => setReviews(DEFAULT_REVIEWS))
      .finally(() => setLoading(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSuccessMsg('');
    setErrorMsg('');
    try {
      const res = await apiFetch<{ message_bn: string }>('/api/reviews', {
        method: 'POST',
        body: JSON.stringify({
          customer_name: customerName,
          event_category_bn: eventCat,
          service_id: serviceId || null,
          rating,
          comment_bn: comment,
        }),
      });
      setSuccessMsg(res.message_bn);
      setCustomerName('');
      setComment('');
      setRating(5);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'রিভিউ জমা দিতে সমস্যা হয়েছে');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <div className="max-w-3xl space-y-3 mb-10">
        <p className="text-base sm:text-lg font-medium text-[#7C3AED]">গ্রাহক সন্তুষ্টি</p>
        <h1 className="font-heading text-3xl sm:text-4xl font-bold text-[#1F1930]">
          গ্রাহকদের রিভিউ ও অভিজ্ঞতা
        </h1>
        <p className="text-[17px] sm:text-lg lg:text-xl text-[#4B445C] leading-relaxed">
          মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিসের সেবা গ্রহণকারী সম্মানিত গ্রাহকদের অনুমোদিত মতামত।
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Reviews List */}
        <div className="lg:col-span-7 space-y-4">
          {loading ? (
            Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-36 rounded-xl bg-white border border-[#EDE6F5] animate-pulse" />
            ))
          ) : reviews.length === 0 ? (
            <div className="bg-white rounded-xl border border-[#EDE6F5] p-8 text-center text-[#4B445C]">
              এখনো কোনো অনুমোদিত রিভিউ নেই।
            </div>
          ) : (
            reviews.map((r) => (
              <article key={r.id} className="bg-white rounded-xl border border-[#EDE6F5] p-6 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h2 className="text-lg font-bold text-[#1F1930]">{r.customer_name}</h2>
                    <p className="text-sm sm:text-[15px] text-[#6B5E80]">
                      {r.event_category_bn} <span aria-hidden="true">·</span> {formatBengaliDate(r.review_date)}
                    </p>
                  </div>
                  <div className="flex items-center gap-0.5" aria-label={`${toBengaliDigits(r.rating)} স্টার`}>
                    {Array.from({ length: 5 }).map((_, idx) => (
                      <Star
                        key={idx}
                        className={`w-4 h-4 ${idx < r.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-200'}`}
                        aria-hidden="true"
                      />
                    ))}
                  </div>
                </div>
                <p className="text-base sm:text-[17px] lg:text-lg text-[#362E46] leading-relaxed">{r.comment_bn}</p>
              </article>
            ))
          )}
        </div>

        {/* Submit Review Form */}
        <div className="lg:col-span-5 bg-white rounded-2xl border border-[#EDE6F5] p-6 sm:p-7 space-y-5">
          <div className="space-y-1">
            <h2 className="font-heading text-2xl font-bold text-[#1F1930]">আপনার মতামত দিন</h2>
            <p className="text-sm sm:text-[15px] text-[#6B5E80]">
              আমাদের সেবা সম্পর্কে আপনার অভিজ্ঞতা শেয়ার করুন (অ্যাডমিন অনুমোদনের পর প্রকাশিত হবে)।
            </p>
          </div>

          {successMsg && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3.5 text-sm text-emerald-800 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{successMsg}</span>
            </div>
          )}
          {errorMsg && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 p-3.5 text-sm text-rose-800">{errorMsg}</div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label htmlFor="rev-name" className="block text-sm font-medium text-[#1F1930] mb-1">
                আপনার নাম *
              </label>
              <input
                id="rev-name"
                type="text"
                required
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                placeholder="যেমন: মো. আরিফুল ইসলাম"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD3EC] text-sm focus:outline-none focus:border-[#7C3AED]"
              />
            </div>

            <div>
              <label htmlFor="rev-cat" className="block text-sm font-medium text-[#1F1930] mb-1">
                ইভেন্টের ধরন *
              </label>
              <select
                id="rev-cat"
                value={eventCat}
                onChange={(e) => setEventCat(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD3EC] text-sm bg-white focus:outline-none focus:border-[#7C3AED]"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.name_bn}>
                    {c.name_bn}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="rev-srv" className="block text-sm font-medium text-[#1F1930] mb-1">
                সার্ভিস (ঐচ্ছিক)
              </label>
              <select
                id="rev-srv"
                value={serviceId}
                onChange={(e) => setServiceId(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD3EC] text-sm bg-white focus:outline-none focus:border-[#7C3AED]"
              >
                <option value="">নির্বাচন করুন (ঐচ্ছিক)</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title_bn}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <span className="block text-sm font-medium text-[#1F1930] mb-1.5">রেটিং দিন *</span>
              <div className="flex items-center gap-2">
                {[1, 2, 3, 4, 5].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setRating(num)}
                    aria-label={`${toBengaliDigits(num)} স্টার`}
                    className={`p-2 rounded-lg border transition-colors cursor-pointer ${
                      rating >= num ? 'border-amber-300 bg-amber-50' : 'border-[#EDE6F5] bg-white'
                    }`}
                  >
                    <Star
                      className={`w-5 h-5 ${rating >= num ? 'fill-amber-400 text-amber-400' : 'text-slate-300'}`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div>
              <label htmlFor="rev-comment" className="block text-sm font-medium text-[#1F1930] mb-1">
                আপনার মতামত *
              </label>
              <textarea
                id="rev-comment"
                required
                rows={4}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="আমাদের ডেকোরেশন, সাউন্ড বা সার্ভিস কেমন লেগেছে তা লিখুন..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD3EC] text-sm focus:outline-none focus:border-[#7C3AED]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-lg text-sm font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? 'জমা হচ্ছে...' : 'রিভিউ জমা দিন'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
