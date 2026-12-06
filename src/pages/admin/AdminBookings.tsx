import { useEffect, useState } from 'react';
import { FileText, Search, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../utils/api';
import {
  BOOKING_STATUS_META,
  formatBDT,
  formatBengaliDateRange,
  formatBengaliDateTime,
  formatBengaliTime12h,
  toBengaliDigits,
} from '../../utils/bengali';
import type { Booking, BookingCustomItem, BookingStatus } from '../../types';

interface BookingDetailPayload {
  booking: Booking & { customer_address?: string };
  history: Array<{ id: string; old_status: string | null; new_status: string; changed_by: string; note_bn: string; created_at: string }>;
  invoice: { id: string; invoice_number: string; total_amount: number; paid_amount: number; due_amount: number } | null;
  equipment: Array<{ equipment_id: string; name_bn: string; quantity_required: number; total_quantity: number }>;
  custom_items?: BookingCustomItem[];
}

export function AdminBookings() {
  const { adminToken, services, navigate } = useApp();
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [serviceFilter, setServiceFilter] = useState('all');
  const [search, setSearch] = useState('');

  const [selectedDetail, setSelectedDetail] = useState<BookingDetailPayload | null>(null);
  const [editDate, setEditDate] = useState('');
  const [editEndDate, setEditEndDate] = useState('');
  const [editStart, setEditStart] = useState('');
  const [editEnd, setEditEnd] = useState('');
  const [editVenue, setEditVenue] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [actionError, setActionError] = useState('');
  const [actionMsg, setActionMsg] = useState('');
  const [busy, setBusy] = useState(false);

  const loadBookings = () => {
    if (!adminToken) return;
    setLoading(true);
    const qs = new URLSearchParams();
    if (statusFilter !== 'all') qs.set('status', statusFilter);
    if (serviceFilter !== 'all') qs.set('serviceId', serviceFilter);
    if (search.trim()) qs.set('q', search.trim());

    apiFetch<Booking[]>(`/api/admin/bookings?${qs.toString()}`, {}, adminToken)
      .then(setBookings)
      .catch(() => setBookings([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadBookings();
  }, [adminToken, statusFilter, serviceFilter]);

  const openDetail = async (id: string) => {
    if (!adminToken) return;
    setActionError('');
    setActionMsg('');
    try {
      const detail = await apiFetch<BookingDetailPayload>(`/api/admin/bookings/${id}`, {}, adminToken);
      setSelectedDetail(detail);
      setEditDate(detail.booking.event_date);
      setEditEndDate(detail.booking.end_date || detail.booking.event_date);
      setEditStart(detail.booking.start_time);
      setEditEnd(detail.booking.end_time);
      setEditVenue(detail.booking.venue);
      setEditNotes(detail.booking.internal_notes || '');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'বিস্তারিত লোড করা যায়নি');
    }
  };

  const updateBooking = async (newStatus?: BookingStatus) => {
    if (!adminToken || !selectedDetail) return;
    if (editEndDate && editEndDate < editDate) {
      setActionError('শেষ তারিখ অবশ্যই শুরুর তারিখের সমান বা তার পরে হতে হবে');
      return;
    }
    setBusy(true);
    setActionError('');
    setActionMsg('');
    try {
      await apiFetch(
        `/api/admin/bookings/${selectedDetail.booking.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            status: newStatus ?? selectedDetail.booking.status,
            event_date: editDate,
            end_date: editEndDate >= editDate ? editEndDate : editDate,
            start_time: editStart,
            end_time: editEnd,
            venue: editVenue,
            internal_notes: editNotes,
          }),
        },
        adminToken
      );
      setActionMsg('বুকিং তথ্য সফলভাবে আপডেট করা হয়েছে।');
      await openDetail(selectedDetail.booking.id);
      loadBookings();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'আপডেট ব্যর্থ হয়েছে');
    } finally {
      setBusy(false);
    }
  };

  const generateInvoice = async () => {
    if (!adminToken || !selectedDetail) return;
    setBusy(true);
    setActionError('');
    try {
      const res = await apiFetch<{ id: string; invoice_number: string }>(
        '/api/admin/invoices',
        {
          method: 'POST',
          body: JSON.stringify({ booking_id: selectedDetail.booking.id }),
        },
        adminToken
      );
      setActionMsg(`ইনভয়েস (${res.invoice_number}) সফলভাবে তৈরি হয়েছে।`);
      await openDetail(selectedDetail.booking.id);
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'ইনভয়েস তৈরি করা যায়নি');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#1F1930]">বুকিং ব্যবস্থাপনা</h1>
          <p className="text-sm text-[#6B5E80]">সকল বুকিং আবেদন যাচাই, কনফার্ম, রিশিডিউল এবং ইনভয়েস পরিচালনা করুন।</p>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-xl border border-[#EDE6F5] p-4 flex flex-wrap items-stretch gap-3">
        <div className="relative flex-1 basis-full xl:basis-72 min-w-[16rem]">
          <Search className="w-4 h-4 text-[#6B5E80] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadBookings()}
            placeholder="বুকিং আইডি, গ্রাহকের নাম, মোবাইল বা ভেন্যু দিয়ে খুঁজুন..."
            className="w-full pl-9 pr-3.5 min-h-11 py-2 rounded-lg border border-[#DDD3EC] text-sm"
          />
        </div>
        <select
          aria-label="স্ট্যাটাস ফিল্টার"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="flex-1 sm:flex-none min-w-0 px-3.5 min-h-11 py-2 rounded-lg border border-[#DDD3EC] text-sm bg-white"
        >
          <option value="all">সকল স্ট্যাটাস</option>
          <option value="pending">পেন্ডিং</option>
          <option value="confirmed">কনফার্ম</option>
          <option value="completed">সম্পন্ন</option>
          <option value="cancelled">ক্যানসেল</option>
          <option value="rejected">বাতিলকৃত</option>
        </select>
        <select
          aria-label="সার্ভিস ফিল্টার"
          value={serviceFilter}
          onChange={(e) => setServiceFilter(e.target.value)}
          className="flex-1 sm:flex-none min-w-0 px-3.5 min-h-11 py-2 rounded-lg border border-[#DDD3EC] text-sm bg-white"
        >
          <option value="all">সকল সার্ভিস</option>
          {services.map((s) => (
            <option key={s.id} value={s.id}>
              {s.title_bn}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={loadBookings}
          className="px-5 min-h-11 py-2 rounded-lg text-sm font-bold bg-[#FF3558] hover:bg-[#E11D48] text-white transition-colors cursor-pointer w-full sm:w-auto"
        >
          খুঁজুন
        </button>
      </div>

      {/* Table */}
      <div className="bg-white rounded-xl border border-[#EDE6F5] overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#6B5E80]">বুকিং তালিকা লোড হচ্ছে...</div>
        ) : bookings.length === 0 ? (
          <div className="p-10 text-center text-sm text-[#6B5E80]">কোনো বুকিং পাওয়া যায়নি।</div>
        ) : (
          <div className="overflow-x-auto">
            <table data-stack className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F8F7FA] border-b border-[#EDE6F5] text-xs font-semibold text-[#5E5470]">
                  <th className="py-3 px-4">বুকিং আইডি</th>
                  <th className="py-3 px-4">গ্রাহক</th>
                  <th className="py-3 px-4">সার্ভিস</th>
                  <th className="py-3 px-4">ইভেন্টের তারিখ</th>
                  <th className="py-3 px-4 text-right">আনুমানিক বিল</th>
                  <th className="py-3 px-4">অবস্থা</th>
                  <th className="py-3 px-4 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3EDF8]">
                {bookings.map((b) => {
                  const meta = BOOKING_STATUS_META[b.status];
                  return (
                    <tr key={b.id} className="hover:bg-[#FFF1F8]/30 transition-colors">
                      <td className="py-3 px-4 font-semibold text-[#7C3AED] tabular-nums">{b.booking_code}</td>
                      <td className="py-3 px-4">
                        <div className="font-medium text-[#1F1930]">{b.customer_name}</div>
                        <div className="text-xs text-[#6B5E80] tabular-nums">{toBengaliDigits(b.customer_phone)}</div>
                      </td>
                      <td className="py-3 px-4">
                        <div className="text-[#1F1930]">{b.service_title_bn}</div>
                        <div className="text-xs text-[#6B5E80]">{b.venue}</div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="text-[#1F1930]">{formatBengaliDateRange(b.event_date, b.end_date)}</div>
                        <div className="text-xs text-[#6B5E80]">
                          {formatBengaliTime12h(b.start_time)} – {formatBengaliTime12h(b.end_time)}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right font-semibold tabular-nums text-[#1F1930]">
                        {formatBDT(b.estimated_total)}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2.5 py-1 rounded border text-xs font-semibold ${meta.bg} ${meta.text} ${meta.border}`}>
                          {meta.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => openDetail(b.id)}
                          className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#E2D6F3] text-[#1F1930] hover:bg-[#FFF1F8] cursor-pointer"
                        >
                          বিস্তারিত ও পরিচালনা
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Booking Detail Modal */}
      {selectedDetail && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`বুকিং ${selectedDetail.booking.booking_code}`}
          className="fixed inset-0 z-50 bg-[#1F1930]/70 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-6">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#EDE6F5]">
              <div>
                <p className="text-xs text-[#7C3AED] font-semibold">বুকিং বিস্তারিত</p>
                <h2 className="font-heading text-2xl font-bold text-[#1F1930]">
                  {selectedDetail.booking.booking_code} — {selectedDetail.booking.customer_name}
                </h2>
              </div>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setSelectedDetail(null)}
                className="w-9 h-9 rounded-lg border border-[#EDE6F5] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {actionError && <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800">{actionError}</div>}
            {actionMsg && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">{actionMsg}</div>}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm bg-[#F8F7FA] p-4 rounded-xl border border-[#EDE6F5]">
              <div>
                <span className="text-[#6B5E80] block">সার্ভিস ও প্যাকেজ</span>
                <strong>{selectedDetail.booking.service_title_bn} ({selectedDetail.booking.package_name_bn})</strong>
              </div>
              <div>
                <span className="text-[#6B5E80] block">গ্রাহকের মোবাইল / WhatsApp</span>
                <strong className="tabular-nums">
                  {toBengaliDigits(selectedDetail.booking.customer_phone)} / {toBengaliDigits(selectedDetail.booking.customer_whatsapp)}
                </strong>
              </div>
              <div>
                <span className="text-[#6B5E80] block">অতিথির সংখ্যা ও বিল</span>
                <strong className="tabular-nums">
                  {toBengaliDigits(selectedDetail.booking.guest_count)} জন · {formatBDT(selectedDetail.booking.estimated_total)}
                </strong>
              </div>
              <div>
                <span className="text-[#6B5E80] block">বর্তমান অবস্থা</span>
                <strong>{BOOKING_STATUS_META[selectedDetail.booking.status].label}</strong>
              </div>
            </div>

            {selectedDetail.custom_items && selectedDetail.custom_items.length > 0 && (
              <div className="space-y-1.5">
                <h3 className="text-xs font-bold text-[#5E5470]">গ্রাহকের নির্বাচিত কাস্টম প্রোডাক্ট তালিকা</h3>
                <div className="rounded-xl border border-[#EDE6F5] overflow-hidden divide-y divide-[#F3EDF8] text-xs">
                  {selectedDetail.custom_items.map((ci) => (
                    <div key={ci.id} className="px-3.5 py-2 flex items-center justify-between gap-2 bg-white">
                      <span className="font-medium text-[#1F1930]">
                        {ci.product_name_bn} × {toBengaliDigits(ci.quantity)} {ci.unit_bn} ({formatBDT(ci.unit_price)})
                      </span>
                      <strong className="text-[#7C3AED] tabular-nums">{formatBDT(ci.line_total)}</strong>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {selectedDetail.equipment.length > 0 && (
              <div className="space-y-1.5">
                <h3 className="text-xs font-bold text-[#5E5470]">প্রয়োজনীয় ইকুইপমেন্ট তালিকা</h3>
                <div className="flex flex-wrap gap-2">
                  {selectedDetail.equipment.map((eq) => (
                    <span key={eq.equipment_id} className="text-xs bg-[#F8F7FA] border border-[#EDE6F5] px-2.5 py-1 rounded">
                      {eq.name_bn}: {toBengaliDigits(eq.quantity_required)}টি (মোট স্টক {toBengaliDigits(eq.total_quantity)})
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Reschedule & Notes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              <div>
                <label className="block text-xs font-bold text-[#1F1930] mb-1">শুরুর তারিখ</label>
                <input
                  type="date"
                  value={editDate}
                  onChange={(e) => {
                    const val = e.target.value;
                    setEditDate(val);
                    if (!editEndDate || editEndDate < val) setEditEndDate(val);
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#1F1930] mb-1">শেষ তারিখ</label>
                <input
                  type="date"
                  min={editDate}
                  value={editEndDate}
                  onChange={(e) => setEditEndDate(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#1F1930] mb-1">শুরুর সময়</label>
                <input
                  type="time"
                  value={editStart}
                  onChange={(e) => setEditStart(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-[#1F1930] mb-1">শেষ সময়</label>
                <input
                  type="time"
                  value={editEnd}
                  onChange={(e) => setEditEnd(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-[#1F1930] mb-1">ভেন্যু</label>
              <input
                type="text"
                value={editVenue}
                onChange={(e) => setEditVenue(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-[#1F1930] mb-1">অভ্যন্তরীণ নোট (শুধু অ্যাডমিনের জন্য)</label>
              <textarea
                rows={2}
                value={editNotes}
                onChange={(e) => setEditNotes(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm"
              />
            </div>

            {/* Action Buttons */}
            <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-[#EDE6F5]">
              <button
                type="button"
                disabled={busy}
                onClick={() => updateBooking('confirmed')}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
              >
                কনফার্ম করুন
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => updateBooking('completed')}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-[#FF3558] text-white hover:bg-[#E11D48] transition-colors cursor-pointer"
              >
                সম্পন্ন চিহ্নিত করুন
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => updateBooking('rejected')}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
              >
                প্রত্যাখ্যান করুন
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => updateBooking('cancelled')}
                className="px-4 py-2 rounded-lg text-xs font-semibold bg-slate-600 text-white hover:bg-slate-700 cursor-pointer"
              >
                ক্যানসেল করুন
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => updateBooking()}
                className="px-4 py-2 rounded-lg text-xs font-semibold border border-[#DDD3EC] text-[#1F1930] hover:bg-[#F8F7FA] cursor-pointer"
              >
                সময়/তথ্য সংরক্ষণ করুন
              </button>

              {selectedDetail.invoice ? (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedDetail(null);
                    navigate('/admin/invoices');
                  }}
                  className="ml-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold bg-[#FFF1F8] border border-[#F7B6DC] text-[#7C3AED] cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>ইনভয়েস দেখুন ({selectedDetail.invoice.invoice_number})</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={busy}
                  onClick={generateInvoice}
                  className="ml-auto inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-[#FF3558] hover:bg-[#E11D48] text-white transition-colors cursor-pointer"
                >
                  <FileText className="w-3.5 h-3.5" />
                  <span>ইনভয়েস তৈরি করুন</span>
                </button>
              )}
            </div>

            {/* History */}
            <div className="space-y-2 pt-2 border-t border-[#EDE6F5]">
              <h3 className="text-xs font-bold text-[#5E5470]">স্ট্যাটাস পরিবর্তনের ইতিহাস</h3>
              <ul className="space-y-1.5 text-xs text-[#4B445C]">
                {selectedDetail.history.map((h) => (
                  <li key={h.id}>
                    • <strong>{BOOKING_STATUS_META[h.new_status as BookingStatus]?.label ?? h.new_status}</strong> — {h.note_bn} ({formatBengaliDateTime(h.created_at)})
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
