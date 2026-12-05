import { useEffect, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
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

interface DashboardData {
  kpis: {
    total_bookings: number;
    new_bookings: number;
    pending_bookings: number;
    confirmed_bookings: number;
    cancelled_bookings: number;
    completed_bookings: number;
    total_customers: number;
    total_services: number;
    total_reviews: number;
    total_revenue: number;
    total_due: number;
  };
  charts: {
    monthlyTrends: Array<{ month: string; total_bookings: number; confirmed_bookings: number }>;
    monthlyRevenue: Array<{ month: string; revenue: number }>;
    statusDistribution: Array<{ status: BookingStatus; count: number }>;
    popularServices: Array<{ name: string; bookings: number }>;
    categoryPerformance: Array<{ category: string; bookings: number; value: number }>;
    customerGrowth: Array<{ month: string; customers: number }>;
  };
  recentActivity: {
    bookings: Array<{
      id: string;
      booking_code: string;
      event_date: string;
      status: BookingStatus;
      estimated_total: number;
      customer_name: string;
      service_title_bn: string;
    }>;
    payments: Array<{
      id: string;
      amount: number;
      payment_method: PaymentMethod;
      invoice_number: string;
      customer_name: string;
      paid_at: string;
    }>;
    audits: Array<{ id: string; admin_email: string; action_bn: string; details_bn: string; created_at: string }>;
  };
}

const PIE_COLORS = ['#F59E0B', '#10B981', '#7C3AED', '#64748B', '#F43F5E'];

export function AdminDashboard() {
  const { adminToken, navigate } = useApp();
  const [range, setRange] = useState('30d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!adminToken) return;
    setLoading(true);
    const qs = new URLSearchParams({ range });
    if (range === 'custom' && customFrom && customTo) {
      qs.set('from', customFrom);
      qs.set('to', customTo);
    }
    apiFetch<DashboardData>(`/api/admin/dashboard?${qs.toString()}`, {}, adminToken)
      .then(setData)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [adminToken, range, customFrom, customTo]);

  const kpiCards = data
    ? [
        { label: 'মোট বুকিং', val: toBengaliDigits(data.kpis.total_bookings), accent: 'text-[#1F1930]' },
        { label: 'নতুন বুকিং', val: toBengaliDigits(data.kpis.new_bookings), accent: 'text-[#7C3AED]' },
        { label: 'পেন্ডিং বুকিং', val: toBengaliDigits(data.kpis.pending_bookings), accent: 'text-amber-700' },
        { label: 'কনফার্ম বুকিং', val: toBengaliDigits(data.kpis.confirmed_bookings), accent: 'text-emerald-700' },
        { label: 'ক্যানসেল বুকিং', val: toBengaliDigits(data.kpis.cancelled_bookings), accent: 'text-rose-700' },
        { label: 'সম্পন্ন বুকিং', val: toBengaliDigits(data.kpis.completed_bookings), accent: 'text-[#7C3AED]' },
        { label: 'মোট কাস্টমার', val: toBengaliDigits(data.kpis.total_customers), accent: 'text-[#1F1930]' },
        { label: 'মোট সার্ভিস', val: toBengaliDigits(data.kpis.total_services), accent: 'text-[#1F1930]' },
        { label: 'মোট রিভিউ', val: toBengaliDigits(data.kpis.total_reviews), accent: 'text-[#1F1930]' },
        { label: 'মোট আয়', val: formatBDT(data.kpis.total_revenue), accent: 'text-emerald-700' },
        { label: 'মোট বকেয়া', val: formatBDT(data.kpis.total_due), accent: 'text-rose-700' },
      ]
    : [];

  return (
    <div className="space-y-8">
      {/* Header + Filter Bar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#1F1930]">ড্যাশবোর্ড সারসংক্ষেপ</h1>
          <p className="text-sm text-[#6B5E80]">
            মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস — রিয়েল-টাইম ব্যবসায়িক পরিসংখ্যান
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {[
            { id: 'today', label: 'আজ' },
            { id: '7d', label: 'গত ৭ দিন' },
            { id: '30d', label: 'গত ৩০ দিন' },
            { id: 'this_month', label: 'এই মাস' },
            { id: 'last_month', label: 'গত মাস' },
            { id: 'custom', label: 'কাস্টম' },
          ].map((btn) => (
            <button
              key={btn.id}
              type="button"
              onClick={() => setRange(btn.id)}
              className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                range === btn.id
                  ? 'bg-[#FF3558] text-white'
                  : 'bg-white border border-[#EDE6F5] text-[#4B445C] hover:bg-[#FFF1F8]'
              }`}
            >
              {btn.label}
            </button>
          ))}
          {range === 'custom' && (
            <div className="flex items-center gap-2">
              <input
                type="date"
                aria-label="শুরুর তারিখ"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-[#DDD3EC] bg-white text-xs"
              />
              <input
                type="date"
                aria-label="শেষ তারিখ"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="px-2.5 py-1.5 rounded-lg border border-[#DDD3EC] bg-white text-xs"
              />
            </div>
          )}
        </div>
      </div>

      {/* 11 Statistical KPI Cards */}
      {loading || !data ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
          {Array.from({ length: 11 }).map((_, idx) => (
            <div key={idx} className="h-24 rounded-xl bg-white border border-[#EDE6F5] animate-pulse" />
          ))}
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-4">
            {kpiCards.map((card) => (
              <div key={card.label} className="bg-white rounded-xl border border-[#EDE6F5] p-4 space-y-1.5">
                <p className="text-xs font-medium text-[#6B5E80]">{card.label}</p>
                <p className={`text-xl font-bold tabular-nums ${card.accent}`}>{card.val}</p>
              </div>
            ))}
          </div>

          {/* Interactive Recharts Analytics */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            {/* Monthly Booking Trends */}
            <div className="bg-white rounded-xl border border-[#EDE6F5] p-5 space-y-4">
              <h2 className="font-heading text-lg font-bold text-[#1F1930]">মাসিক বুকিং প্রবণতা (মোট বনাম কনফার্ম)</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.charts.monthlyTrends}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1ECF7" />
                    <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 12 }} />
                    <Tooltip />
                    <Legend />
                    <Area
                      type="monotone"
                      dataKey="total_bookings"
                      name="মোট বুকিং"
                      stroke="#FF8FD0"
                      fill="#FF8FD0"
                      fillOpacity={0.25}
                    />
                    <Area
                      type="monotone"
                      dataKey="confirmed_bookings"
                      name="কনফার্ম বুকিং"
                      stroke="#7C3AED"
                      fill="#7C3AED"
                      fillOpacity={0.25}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Monthly Revenue */}
            <div className="bg-white rounded-xl border border-[#EDE6F5] p-5 space-y-4">
              <h2 className="font-heading text-lg font-bold text-[#1F1930]">মাসিক প্রকৃত আয় (টাকা)</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.charts.monthlyRevenue}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1ECF7" />
                    <XAxis dataKey="month" tick={{ fontSize: 12 }} />
                    <YAxis tick={{ fontSize: 12 }} />
                    <Tooltip formatter={(v) => formatBDT(Number(v ?? 0))} />
                    <Legend />
                    <Bar dataKey="revenue" name="আদায়কৃত আয়" fill="#7C3AED" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Booking Status Distribution */}
            <div className="bg-white rounded-xl border border-[#EDE6F5] p-5 space-y-4">
              <h2 className="font-heading text-lg font-bold text-[#1F1930]">বুকিং স্ট্যাটাস বিন্যাস</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={data.charts.statusDistribution.map((s) => ({
                        name: BOOKING_STATUS_META[s.status]?.label ?? s.status,
                        value: s.count,
                      }))}
                      dataKey="value"
                      nameKey="name"
                      cx="50%"
                      cy="50%"
                      outerRadius={82}
                      label
                    >
                      {data.charts.statusDistribution.map((_, idx) => (
                        <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                    <Legend />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>

            {/* Category Performance */}
            <div className="bg-white rounded-xl border border-[#EDE6F5] p-5 space-y-4">
              <h2 className="font-heading text-lg font-bold text-[#1F1930]">সার্ভিস ক্যাটাগরি অনুযায়ী চাহিদা</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.charts.categoryPerformance} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1ECF7" />
                    <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11 }} />
                    <YAxis type="category" dataKey="category" width={140} tick={{ fontSize: 11 }} />
                    <Tooltip />
                    <Legend />
                    <Bar dataKey="bookings" name="বুকিং সংখ্যা" fill="#FF8FD0" radius={[0, 6, 6, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* Recent Activity Tables */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="bg-white rounded-xl border border-[#EDE6F5] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-lg font-bold text-[#1F1930]">সাম্প্রতিক বুকিংসমূহ</h2>
                <button
                  type="button"
                  onClick={() => navigate('/admin/bookings')}
                  className="text-xs font-semibold text-[#7C3AED] hover:underline cursor-pointer"
                >
                  সব দেখুন
                </button>
              </div>
              <div className="divide-y divide-[#F3EDF8]">
                {data.recentActivity.bookings.map((b) => (
                  <div key={b.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0">
                      <p className="font-semibold text-[#1F1930] truncate">
                        {b.customer_name} · <span className="text-[#7C3AED]">{b.booking_code}</span>
                      </p>
                      <p className="text-xs text-[#6B5E80] truncate">
                        {b.service_title_bn} · {formatBengaliDate(b.event_date)}
                      </p>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded text-xs font-semibold border shrink-0 ${
                        BOOKING_STATUS_META[b.status].bg
                      } ${BOOKING_STATUS_META[b.status].text} ${BOOKING_STATUS_META[b.status].border}`}
                    >
                      {BOOKING_STATUS_META[b.status].label}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            <div className="bg-white rounded-xl border border-[#EDE6F5] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-lg font-bold text-[#1F1930]">সাম্প্রতিক পেমেন্ট ও অডিট লগ</h2>
                <button
                  type="button"
                  onClick={() => navigate('/admin/invoices')}
                  className="text-xs font-semibold text-[#7C3AED] hover:underline cursor-pointer"
                >
                  ইনভয়েস প্যানেল
                </button>
              </div>
              <div className="divide-y divide-[#F3EDF8]">
                {data.recentActivity.payments.map((p) => (
                  <div key={p.id} className="py-3 flex items-center justify-between gap-3 text-sm">
                    <div>
                      <p className="font-semibold text-[#1F1930]">{p.customer_name}</p>
                      <p className="text-xs text-[#6B5E80]">
                        {p.invoice_number} · {PAYMENT_METHOD_LABELS[p.payment_method]}
                      </p>
                    </div>
                    <span className="font-bold text-emerald-700 tabular-nums">{formatBDT(p.amount)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
