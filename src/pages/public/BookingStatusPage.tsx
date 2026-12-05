import React, { useState } from 'react';
import { Search, MessageCircle } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { useApp } from '../../context/AppContext';
import {
  BOOKING_STATUS_META,
  buildWhatsAppUrl,
  formatBDT,
  formatBengaliDateRange,
  formatBengaliTime12h,
  toBengaliDigits,
} from '../../utils/bengali';
import type { BookingCustomItem, BookingStatus } from '../../types';

interface LookupResult {
  booking_code: string;
  event_date: string;
  end_date?: string;
  start_time: string;
  end_time: string;
  event_type: string;
  venue: string;
  guest_count: number;
  estimated_total: number;
  status: BookingStatus;
  customer_name: string;
  customer_phone: string;
  service_title_bn: string;
  package_name_bn: string;
  custom_items?: BookingCustomItem[];
}

export function BookingStatusPage() {
  const { settings } = useApp();
  const [bookingCode, setBookingCode] = useState('');
  const [phone, setPhone] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState<LookupResult | null>(null);

  const handleLookup = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    setResult(null);
    try {
      const qs = new URLSearchParams({ bookingCode: bookingCode.trim(), phone: phone.trim() });
      const data = await apiFetch<LookupResult>(`/api/bookings/lookup?${qs.toString()}`);
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'বুকিং খুঁজে পাওয়া যায়নি');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-8">
      <div className="space-y-2 text-center">
        <p className="text-base sm:text-lg font-medium text-[#7C3AED]">বুকিং ট্র্যাকিং</p>
        <h1 className="font-heading text-3xl sm:text-4xl font-bold text-[#1F1930]">
          আপনার বুকিং স্ট্যাটাস যাচাই করুন
        </h1>
        <p className="text-base sm:text-lg text-[#4B445C] leading-relaxed">
          বুকিংয়ের সময় প্রাপ্ত বুকিং আইডি এবং আপনার মোবাইল নম্বর দিয়ে বর্তমান অবস্থা জানুন।
        </p>
      </div>

      <form
        onSubmit={handleLookup}
        className="bg-white rounded-2xl border border-[#EDE6F5] p-6 sm:p-8 space-y-4"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="lookup-code" className="block text-sm font-medium text-[#1F1930] mb-1">
              বুকিং আইডি *
            </label>
            <input
              id="lookup-code"
              type="text"
              required
              value={bookingCode}
              onChange={(e) => setBookingCode(e.target.value)}
              placeholder="যেমন: MDS-2026-1001"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD3EC] text-sm focus:outline-none focus:border-[#7C3AED]"
            />
          </div>
          <div>
            <label htmlFor="lookup-phone" className="block text-sm font-medium text-[#1F1930] mb-1">
              মোবাইল নম্বর *
            </label>
            <input
              id="lookup-phone"
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="017XXXXXXXX"
              className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD3EC] text-sm focus:outline-none focus:border-[#7C3AED]"
            />
          </div>
        </div>

        {error && <p className="text-base text-rose-700 bg-rose-50 border border-rose-200 rounded-lg px-4 py-2.5">{error}</p>}

        <button
          type="submit"
          disabled={loading}
          className="w-full inline-flex items-center justify-center gap-2 py-3 rounded-lg text-sm font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] disabled:opacity-60 transition-colors cursor-pointer"
        >
          <Search className="w-4 h-4" aria-hidden="true" />
          <span>{loading ? 'খোঁজা হচ্ছে...' : 'স্ট্যাটাস যাচাই করুন'}</span>
        </button>
      </form>

      {result && (
        <div className="bg-white rounded-2xl border border-[#EDE6F5] p-6 sm:p-8 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#F3EDF8]">
            <div>
              <p className="text-sm text-[#6B5E80]">বুকিং আইডি</p>
              <h2 className="font-heading text-2xl font-bold text-[#1F1930]">{result.booking_code}</h2>
            </div>
            <span
              className={`px-3.5 py-1.5 rounded-lg border text-sm font-semibold ${
                BOOKING_STATUS_META[result.status].bg
              } ${BOOKING_STATUS_META[result.status].text} ${BOOKING_STATUS_META[result.status].border}`}
            >
              অবস্থা: {BOOKING_STATUS_META[result.status].label}
            </span>
          </div>

          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div>
              <dt className="text-[#6B5E80]">গ্রাহকের নাম</dt>
              <dd className="font-semibold text-[#1F1930] mt-0.5">{result.customer_name}</dd>
            </div>
            <div>
              <dt className="text-[#6B5E80]">সার্ভিস ও প্যাকেজ</dt>
              <dd className="font-semibold text-[#1F1930] mt-0.5">
                {result.service_title_bn} ({result.package_name_bn})
              </dd>
            </div>
            <div>
              <dt className="text-[#6B5E80]">ইভেন্টের তারিখ ও সময়</dt>
              <dd className="font-semibold text-[#1F1930] mt-0.5">
                {formatBengaliDateRange(result.event_date, result.end_date)} · {formatBengaliTime12h(result.start_time)} – {formatBengaliTime12h(result.end_time)}
              </dd>
            </div>
            <div>
              <dt className="text-[#6B5E80]">ভেন্যু ও অতিথি</dt>
              <dd className="font-semibold text-[#1F1930] mt-0.5">
                {result.venue} ({toBengaliDigits(result.guest_count)} জন)
              </dd>
            </div>
            <div>
              <dt className="text-[#6B5E80]">আনুমানিক মোট বিল</dt>
              <dd className="font-bold text-[#7C3AED] tabular-nums mt-0.5">{formatBDT(result.estimated_total)}</dd>
            </div>
          </dl>

          {result.custom_items && result.custom_items.length > 0 && (
            <div className="rounded-xl border border-[#EDE6F5] overflow-hidden">
              <div className="bg-[#F8F7FA] px-4 py-2 text-xs font-bold text-[#1F1930] border-b border-[#EDE6F5]">
                নির্বাচিত কাস্টম প্রোডাক্টসমূহ
              </div>
              <div className="divide-y divide-[#F3EDF8] text-sm">
                {result.custom_items.map((item) => (
                  <div key={item.id} className="px-4 py-2 flex items-center justify-between gap-2">
                    <span>
                      {item.product_name_bn} × {toBengaliDigits(item.quantity)} {item.unit_bn}
                    </span>
                    <strong className="text-[#7C3AED] tabular-nums">{formatBDT(item.line_total)}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="pt-4 border-t border-[#F3EDF8]">
            <a
              href={buildWhatsAppUrl(
                settings?.whatsapp_number || '8801711000000',
                `আসসালামু আলাইকুম, আমার বুকিং আইডি ${result.booking_code} (${formatBengaliDateRange(result.event_date, result.end_date)}) সম্পর্কে কথা বলতে চাই।`
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg text-sm font-semibold text-white bg-[#16A34A] hover:bg-[#15803D]"
            >
              <MessageCircle className="w-4 h-4" aria-hidden="true" />
              <span>WhatsApp-এ সহায়তা নিন</span>
            </a>
          </div>
        </div>
      )}
    </div>
  );
}
