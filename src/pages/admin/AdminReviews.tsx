import { useEffect, useState } from 'react';
import { Check, EyeOff, Star, Trash2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../utils/api';
import { formatBengaliDate, toBengaliDigits } from '../../utils/bengali';
import type { Review } from '../../types';

export function AdminReviews() {
  const { adminToken } = useApp();
  const [reviews, setReviews] = useState<Review[]>([]);
  const [ratingFilter, setRatingFilter] = useState<string>('all');

  const load = () => {
    if (!adminToken) return;
    apiFetch<Review[]>('/api/admin/reviews', {}, adminToken).then(setReviews).catch(() => {});
  };

  useEffect(() => {
    load();
  }, [adminToken]);

  const toggleApprove = async (r: Review) => {
    if (!adminToken) return;
    await apiFetch(`/api/admin/reviews/${r.id}`, { method: 'PATCH', body: JSON.stringify({ is_approved: !r.is_approved }) }, adminToken);
    load();
  };

  const deleteReview = async (id: string) => {
    if (!adminToken) return;
    await apiFetch(`/api/admin/reviews/${id}`, { method: 'DELETE' }, adminToken);
    load();
  };

  const filtered = ratingFilter === 'all' ? reviews : reviews.filter((r) => String(r.rating) === ratingFilter);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#1F1930]">রিভিউ ও রেটিং ব্যবস্থাপনা</h1>
          <p className="text-sm sm:text-base text-[#6B5E80]">শুধুমাত্র অনুমোদিত রিভিউসমূহ গ্রাহকদের ওয়েবসাইটে প্রদর্শিত হয়।</p>
        </div>
        <select
          aria-label="রেটিং ফিল্টার"
          value={ratingFilter}
          onChange={(e) => setRatingFilter(e.target.value)}
          className="px-3.5 py-2 rounded-lg border border-[#DDD3EC] text-sm bg-white"
        >
          <option value="all">সকল রেটিং</option>
          <option value="5">৫ স্টার</option>
          <option value="4">৪ স্টার</option>
          <option value="3">৩ স্টার</option>
          <option value="2">২ স্টার</option>
          <option value="1">১ স্টার</option>
        </select>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {filtered.map((r) => (
          <div key={r.id} className="bg-white rounded-xl border border-[#EDE6F5] p-5 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-bold text-[#1F1930]">{r.customer_name}</h2>
                <p className="text-sm text-[#6B5E80]">
                  {r.event_category_bn} · {formatBengaliDate(r.review_date)}
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded text-xs font-semibold border ${
                  r.is_approved
                    ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                    : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {r.is_approved ? 'অনুমোদিত' : 'অপেক্ষমাণ'}
              </span>
            </div>

            <div className="flex items-center gap-0.5" aria-label={`${toBengaliDigits(r.rating)} স্টার`}>
              {Array.from({ length: 5 }).map((_, i) => (
                <Star key={i} className={`w-4 h-4 ${i < r.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-200'}`} />
              ))}
            </div>

            <p className="text-base sm:text-[17px] text-[#362E46] leading-relaxed">{r.comment_bn}</p>

            <div className="pt-3 border-t border-[#F3EDF8] flex items-center justify-between">
              <button
                type="button"
                onClick={() => toggleApprove(r)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer ${
                  r.is_approved
                    ? 'border border-[#DDD3EC] text-[#1F1930] hover:bg-[#F8F7FA]'
                    : 'bg-emerald-600 text-white hover:bg-emerald-700'
                }`}
              >
                {r.is_approved ? <EyeOff className="w-3.5 h-3.5" /> : <Check className="w-3.5 h-3.5" />}
                <span>{r.is_approved ? 'গোপন করুন' : 'অনুমোদন করুন'}</span>
              </button>
              <button
                type="button"
                aria-label="রিভিউ মুছুন"
                onClick={() => deleteReview(r.id)}
                className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
