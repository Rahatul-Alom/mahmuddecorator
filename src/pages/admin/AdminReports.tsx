import { useEffect, useState } from 'react';
import { Download, Printer } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../utils/api';
import {
  BOOKING_STATUS_META,
  formatBDT,
  formatBengaliDate,
  PAYMENT_METHOD_LABELS,
  toBengaliDigits,
} from '../../utils/bengali';
import type { BookingStatus, PaymentMethod } from '../../types';
import { getTodayISO } from '../../utils/bookingLogic';

interface ReportPayload {
  bookings: Array<{
    id: string;
    booking_code: string;
    customer_name: string;
    customer_phone: string;
    service_title_bn: string;
    event_date: string;
    status: BookingStatus;
    billed_amount: number;
    paid_amount: number;
    due_amount: number;
  }>;
  payments: Array<{
    id: string;
    invoice_number: string;
    booking_code: string;
    customer_name: string;
    amount: number;
    payment_type: string;
    payment_method: PaymentMethod;
    paid_at: string;
  }>;
}

export function AdminReports() {
  const { adminToken, services } = useApp();
  const [from, setFrom] = useState('2025-01-01');
  const [to, setTo] = useState('2028-12-31');
  const [status, setStatus] = useState('all');
  const [serviceId, setServiceId] = useState('all');
  const [data, setData] = useState<ReportPayload>({ bookings: [], payments: [] });

  const loadReports = () => {
    if (!adminToken) return;
    const qs = new URLSearchParams({ from, to, status, serviceId });
    apiFetch<ReportPayload>(`/api/admin/reports?${qs.toString()}`, {}, adminToken)
      .then(setData)
      .catch(() => {});
  };

  useEffect(() => {
    loadReports();
  }, [adminToken, from, to, status, serviceId]);

  const totalRevenue = data.payments.reduce((acc, p) => acc + (p.payment_type === 'refund' ? -p.amount : p.amount), 0);
  const totalAdvance = data.payments
    .filter((p) => p.payment_type === 'advance')
    .reduce((acc, p) => acc + p.amount, 0);
  const totalDue = data.bookings.reduce((acc, b) => acc + (b.due_amount || 0), 0);

  const exportCsv = () => {
    const header = ['বুকিং আইডি', 'গ্রাহক', 'মোবাইল', 'সার্ভিস', 'তারিখ', 'অবস্থা', 'মোট বিল', 'পরিশোধিত', 'বকেয়া'];
    const rows = data.bookings.map((b) => [
      b.booking_code,
      b.customer_name,
      b.customer_phone,
      b.service_title_bn,
      b.event_date,
      BOOKING_STATUS_META[b.status]?.label ?? b.status,
      String(b.billed_amount),
      String(b.paid_amount),
      String(b.due_amount),
    ]);
    const csvContent =
      '\uFEFF' +
      [header, ...rows].map((row) => row.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(',')).join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mahmud-report-${getTodayISO()}.csv`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#1F1930]">রিপোর্ট ও আর্থিক বিশ্লেষণ</h1>
          <p className="text-sm text-[#6B5E80]">প্রকৃত পেমেন্ট লেনদেনের ভিত্তিতে আয়, অগ্রিম ও বকেয়া রিপোর্ট।</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={exportCsv}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-[#FF3558] hover:bg-[#E11D48] text-white transition-colors cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>CSV ডাউনলোড</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-semibold border border-[#DDD3EC] bg-white text-[#1F1930] cursor-pointer"
          >
            <Printer className="w-4 h-4" />
            <span>প্রিন্ট করুন</span>
          </button>
        </div>
      </div>

      {/* Filters */}
      <div className="no-print bg-white rounded-xl border border-[#EDE6F5] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div>
          <label className="block text-xs font-bold mb-1">শুরুর তারিখ</label>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
        </div>
        <div>
          <label className="block text-xs font-bold mb-1">শেষ তারিখ</label>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
        </div>
        <div>
          <label className="block text-xs font-bold mb-1">বুকিং স্ট্যাটাস</label>
          <select value={status} onChange={(e) => setStatus(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm bg-white">
            <option value="all">সকল স্ট্যাটাস</option>
            <option value="confirmed">কনফার্ম</option>
            <option value="completed">সম্পন্ন</option>
            <option value="pending">পেন্ডিং</option>
            <option value="cancelled">ক্যানসেল</option>
          </select>
        </div>
        <div>
          <label className="block text-xs font-bold mb-1">সার্ভিস</label>
          <select value={serviceId} onChange={(e) => setServiceId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm bg-white">
            <option value="all">সকল সার্ভিস</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title_bn}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Financial Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-xl border border-[#EDE6F5] p-4">
          <p className="text-xs text-[#6B5E80]">মোট বুকিং (ফিল্টারকৃত)</p>
          <p className="text-2xl font-bold tabular-nums text-[#1F1930] mt-1">{toBengaliDigits(data.bookings.length)}</p>
        </div>
        <div className="bg-white rounded-xl border border-[#EDE6F5] p-4">
          <p className="text-xs text-[#6B5E80]">মোট আদায়কৃত আয়</p>
          <p className="text-2xl font-bold tabular-nums text-emerald-700 mt-1">{formatBDT(totalRevenue)}</p>
        </div>
        <div className="bg-white rounded-xl border border-[#EDE6F5] p-4">
          <p className="text-xs text-[#6B5E80]">মোট অগ্রিম গ্রহণ</p>
          <p className="text-2xl font-bold tabular-nums text-[#7C3AED] mt-1">{formatBDT(totalAdvance)}</p>
        </div>
        <div className="bg-white rounded-xl border border-[#EDE6F5] p-4">
          <p className="text-xs text-[#6B5E80]">মোট বকেয়া পাওনা</p>
          <p className="text-2xl font-bold tabular-nums text-rose-700 mt-1">{formatBDT(totalDue)}</p>
        </div>
      </div>

      {/* Booking Report Table */}
      <div className="bg-white rounded-xl border border-[#EDE6F5] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EDE6F5] font-heading font-bold text-[#1F1930]">
          বুকিং ও ইনভয়েস বিস্তারিত রিপোর্ট
        </div>
        <div className="overflow-x-auto">
          <table data-stack className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#F8F7FA] border-b border-[#EDE6F5] text-xs font-semibold text-[#5E5470]">
                <th className="py-3 px-4">বুকিং আইডি</th>
                <th className="py-3 px-4">গ্রাহক</th>
                <th className="py-3 px-4">সার্ভিস</th>
                <th className="py-3 px-4">তারিখ</th>
                <th className="py-3 px-4">অবস্থা</th>
                <th className="py-3 px-4 text-right">পরিশোধিত</th>
                <th className="py-3 px-4 text-right">বকেয়া</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3EDF8]">
              {data.bookings.map((b) => (
                <tr key={b.id}>
                  <td className="py-2.5 px-4 font-semibold text-[#7C3AED]">{b.booking_code}</td>
                  <td className="py-2.5 px-4">{b.customer_name}</td>
                  <td className="py-2.5 px-4 text-xs">{b.service_title_bn}</td>
                  <td className="py-2.5 px-4 text-xs">{formatBengaliDate(b.event_date)}</td>
                  <td className="py-2.5 px-4 text-xs">{BOOKING_STATUS_META[b.status]?.label}</td>
                  <td className="py-2.5 px-4 text-right tabular-nums text-emerald-700 font-semibold">{formatBDT(b.paid_amount)}</td>
                  <td className="py-2.5 px-4 text-right tabular-nums text-rose-700 font-semibold">{formatBDT(b.due_amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payment Ledger */}
      <div className="bg-white rounded-xl border border-[#EDE6F5] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#EDE6F5] font-heading font-bold text-[#1F1930]">
          পেমেন্ট লেনদেন হিস্টোরি
        </div>
        <div className="overflow-x-auto">
          <table data-stack className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-[#F8F7FA] border-b border-[#EDE6F5] text-xs font-semibold text-[#5E5470]">
                <th className="py-3 px-4">তারিখ</th>
                <th className="py-3 px-4">ইনভয়েস</th>
                <th className="py-3 px-4">গ্রাহক</th>
                <th className="py-3 px-4">মাধ্যম</th>
                <th className="py-3 px-4 text-right">টাকা</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#F3EDF8]">
              {data.payments.map((p) => (
                <tr key={p.id}>
                  <td className="py-2.5 px-4 text-xs">{formatBengaliDate(p.paid_at)}</td>
                  <td className="py-2.5 px-4 font-semibold text-[#7C3AED]">{p.invoice_number}</td>
                  <td className="py-2.5 px-4">{p.customer_name}</td>
                  <td className="py-2.5 px-4 text-xs">{PAYMENT_METHOD_LABELS[p.payment_method]}</td>
                  <td className="py-2.5 px-4 text-right tabular-nums font-bold text-emerald-700">{formatBDT(p.amount)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
