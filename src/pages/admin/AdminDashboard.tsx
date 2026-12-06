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
import {
  ArrowRight,
  Banknote,
  CalendarCheck,
  CalendarDays,
  CheckCircle2,
  ClipboardList,
  Clock3,
  FileText,
  Sparkles,
  Star,
  Users,
  Wallet,
  XCircle,
} from 'lucide-react';
import { motion } from 'motion/react';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../utils/api';
import { getTodayISO } from '../../utils/bookingLogic';
import {
  BENGALI_MONTHS,
  BENGALI_WEEKDAYS_FULL,
  BOOKING_STATUS_META,
  formatBDT,
  formatBengaliDate,
  PAYMENT_METHOD_LABELS,
  toBengaliDigits,
} from '../../utils/bengali';
import { AnimatedBengaliCounter } from '../../components/ui/AnimatedBengaliCounter';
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

const RANGES = [
  { id: 'today', label: 'আজ' },
  { id: '7d', label: 'গত ৭ দিন' },
  { id: '30d', label: 'গত ৩০ দিন' },
  { id: 'this_month', label: 'এই মাস' },
  { id: 'last_month', label: 'গত মাস' },
  { id: 'custom', label: 'কাস্টম' },
];

/** "2026-12" → "ডিসেম্বর ২৬" (চার্টের অক্ষে জায়গা কম, তাই সংক্ষিপ্ত) */
function monthLabel(ym: string): string {
  const [y, m] = ym.split('-').map(Number);
  if (!y || !m) return ym;
  return `${BENGALI_MONTHS[m - 1]} ${toBengaliDigits(String(y).slice(2))}`;
}

/** বড় টাকার অঙ্ক সংক্ষেপে: ২৪০০০০ → ২.৪ লাখ */
function compactBDT(value: number): string {
  const abs = Math.abs(value);
  const round = (n: number) => toBengaliDigits(Number(n.toFixed(1)));
  if (abs >= 10_000_000) return `${round(value / 10_000_000)} কোটি`;
  if (abs >= 100_000) return `${round(value / 100_000)} লাখ`;
  if (abs >= 1000) return `${round(value / 1000)} হাজার`;
  return toBengaliDigits(value);
}

const tooltipStyle = {
  borderRadius: 12,
  border: '1px solid #EDE6F5',
  boxShadow: '0 12px 28px -12px rgba(31,25,48,0.25)',
  fontSize: 15,
  fontWeight: 600,
};
const axisTick = { fontSize: 14, fill: '#5E5470', fontWeight: 600 };

function Card({ children, className = '' }: { children: React.ReactNode; className?: string }) {
  return <section className={`bg-white rounded-2xl border border-[#EDE6F5] p-5 sm:p-6 ${className}`}>{children}</section>;
}

export function AdminDashboard() {
  const { adminToken, adminUser, navigate } = useApp();
  const [range, setRange] = useState('30d');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!adminToken) return;
    if (range === 'custom' && !(customFrom && customTo)) return;
    setLoading(true);
    setError('');
    const qs = new URLSearchParams({ range });
    if (range === 'custom') {
      qs.set('from', customFrom);
      qs.set('to', customTo);
    }
    apiFetch<DashboardData>(`/api/admin/dashboard?${qs.toString()}`, {}, adminToken)
      .then(setData)
      .catch((e) => setError(e instanceof Error ? e.message : 'ডাটা লোড করা যায়নি'))
      .finally(() => setLoading(false));
  }, [adminToken, range, customFrom, customTo]);

  const today = getTodayISO();
  const weekday = BENGALI_WEEKDAYS_FULL[new Date(`${today}T00:00:00`).getDay()];
  const firstName = (adminUser?.fullName || 'অ্যাডমিন').trim().split(/\s+/)[0];
  const pendingList = data?.recentActivity.bookings.filter((b) => b.status === 'pending') ?? [];

  const primaryCards = data
    ? [
        {
          label: 'মোট আয়',
          value: data.kpis.total_revenue,
          money: true,
          icon: Banknote,
          tone: 'bg-emerald-50 text-emerald-700 ring-emerald-100',
          bar: 'from-emerald-400 to-emerald-600',
          to: '/admin/invoices',
          hint: 'ইনভয়েস ও পেমেন্ট দেখুন',
        },
        {
          label: 'মোট বকেয়া',
          value: data.kpis.total_due,
          money: true,
          icon: Wallet,
          tone: 'bg-rose-50 text-rose-700 ring-rose-100',
          bar: 'from-rose-400 to-rose-600',
          to: '/admin/invoices',
          hint: 'বকেয়া আদায় করুন',
        },
        {
          label: 'অপেক্ষমাণ বুকিং',
          value: data.kpis.pending_bookings,
          icon: Clock3,
          tone: 'bg-amber-50 text-amber-700 ring-amber-100',
          bar: 'from-amber-400 to-amber-600',
          to: '/admin/bookings',
          hint: 'যাচাই ও কনফার্ম করুন',
        },
        {
          label: 'নতুন বুকিং',
          value: data.kpis.new_bookings,
          icon: Sparkles,
          tone: 'bg-violet-50 text-violet-700 ring-violet-100',
          bar: 'from-violet-400 to-violet-600',
          to: '/admin/bookings',
          hint: 'এই সময়ে আসা আবেদন',
        },
      ]
    : [];

  const secondaryStats = data
    ? [
        { label: 'মোট বুকিং', value: data.kpis.total_bookings, icon: ClipboardList, color: 'text-[#1F1930]' },
        { label: 'কনফার্ম', value: data.kpis.confirmed_bookings, icon: CalendarCheck, color: 'text-emerald-700' },
        { label: 'সম্পন্ন', value: data.kpis.completed_bookings, icon: CheckCircle2, color: 'text-violet-700' },
        { label: 'ক্যানসেল', value: data.kpis.cancelled_bookings, icon: XCircle, color: 'text-rose-700' },
        { label: 'কাস্টমার', value: data.kpis.total_customers, icon: Users, color: 'text-[#1F1930]' },
        { label: 'সার্ভিস', value: data.kpis.total_services, icon: Sparkles, color: 'text-[#1F1930]' },
        { label: 'রিভিউ', value: data.kpis.total_reviews, icon: Star, color: 'text-amber-700' },
      ]
    : [];

  return (
    <div className="space-y-6 lg:space-y-8">
      {/* Greeting hero */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-[#1F1930] via-[#2E2150] to-[#4A2A86] text-white p-6 sm:p-8">
        <div aria-hidden="true" className="absolute -top-16 -right-10 w-64 h-64 rounded-full bg-[#FF3558]/20 blur-3xl" />
        <div aria-hidden="true" className="absolute -bottom-20 left-1/3 w-72 h-72 rounded-full bg-[#7C3AED]/30 blur-3xl" />
        <div className="relative flex flex-col lg:flex-row lg:items-end justify-between gap-6">
          <div className="space-y-2 min-w-0">
            <p className="text-sm font-bold text-[#F7B6DC]">
              {weekday}, {formatBengaliDate(today)}
            </p>
            <h1 className="font-heading text-2xl sm:text-4xl font-bold leading-tight">আসসালামু আলাইকুম, {firstName}</h1>
            <p className="text-base text-white/85 max-w-xl">
              {!data
                ? 'আপনার ব্যবসার সারসংক্ষেপ লোড হচ্ছে...'
                : data.kpis.pending_bookings > 0
                ? `আপনার ${toBengaliDigits(data.kpis.pending_bookings)}টি বুকিং আবেদন যাচাইয়ের অপেক্ষায় আছে।`
                : 'সব বুকিং আবেদন হালনাগাদ আছে। চমৎকার কাজ!'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5">
            {[
              { label: 'বুকিং দেখুন', to: '/admin/bookings', icon: ClipboardList, primary: true },
              { label: 'ক্যালেন্ডার', to: '/admin/calendar', icon: CalendarDays },
              { label: 'ইনভয়েস', to: '/admin/invoices', icon: FileText },
            ].map((a) => (
              <button
                key={a.to}
                type="button"
                onClick={() => navigate(a.to)}
                className={`inline-flex items-center gap-2 px-4 min-h-11 rounded-xl text-sm font-bold cursor-pointer ${
                  a.primary ? 'bg-[#FF3558] hover:bg-[#E11D48] text-white' : 'bg-white/10 hover:bg-white/20 text-white border border-white/20'
                }`}
              >
                <a.icon className="w-4 h-4" aria-hidden="true" />
                {a.label}
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Range filter */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <p className="text-base font-bold text-[#1F1930]">পরিসংখ্যানের সময়কাল</p>
        <div className="-mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto">
          <div role="tablist" aria-label="সময়কাল" className="inline-flex gap-1.5 p-1 bg-white border border-[#EDE6F5] rounded-2xl">
            {RANGES.map((btn) => (
              <button
                key={btn.id}
                type="button"
                role="tab"
                aria-selected={range === btn.id}
                onClick={() => setRange(btn.id)}
                className={`px-4 min-h-10 rounded-xl text-sm font-bold whitespace-nowrap cursor-pointer ${
                  range === btn.id ? 'bg-[#1F1930] text-white' : 'text-[#4B445C] hover:bg-[#F6F4FA]'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        </div>
        {range === 'custom' && (
          <div className="flex items-center gap-2 animate-fade-in">
            <input
              type="date"
              aria-label="শুরুর তারিখ"
              value={customFrom}
              onChange={(e) => setCustomFrom(e.target.value)}
              className="px-3 min-h-11 rounded-xl border border-[#DDD3EC] bg-white text-sm"
            />
            <span className="text-[#6B5E80] font-bold">—</span>
            <input
              type="date"
              aria-label="শেষ তারিখ"
              value={customTo}
              onChange={(e) => setCustomTo(e.target.value)}
              className="px-3 min-h-11 rounded-xl border border-[#DDD3EC] bg-white text-sm"
            />
          </div>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-semibold text-rose-800">
          {error}
        </div>
      )}

      {loading || !data ? (
        <div className="space-y-6" aria-busy="true" aria-label="ডাটা লোড হচ্ছে">
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-36 rounded-2xl skeleton" />
            ))}
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3">
            {Array.from({ length: 7 }).map((_, i) => (
              <div key={i} className="h-20 rounded-2xl skeleton" />
            ))}
          </div>
        </div>
      ) : (
        <>
          {/* Primary KPIs */}
          <div className="grid grid-cols-2 xl:grid-cols-4 gap-3 sm:gap-4">
            {primaryCards.map((card, idx) => (
              <motion.button
                key={card.label}
                type="button"
                onClick={() => navigate(card.to)}
                initial={{ opacity: 0, y: 14 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.4, delay: idx * 0.06, ease: [0.22, 1, 0.36, 1] }}
                className="card-lift group relative text-left bg-white rounded-2xl border border-[#EDE6F5] p-4 sm:p-5 overflow-hidden cursor-pointer"
              >
                <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 bg-gradient-to-r ${card.bar}`} />
                <div className="flex items-start justify-between gap-3">
                  <p className="text-sm font-bold text-[#5E5470]">{card.label}</p>
                  <span className={`hidden sm:flex w-11 h-11 rounded-xl ring-1 flex items-center justify-center shrink-0 ${card.tone}`}>
                    <card.icon className="w-5 h-5" aria-hidden="true" />
                  </span>
                </div>
                <p className="mt-2 sm:mt-3 font-heading text-2xl sm:text-3xl font-bold text-[#1F1930] tabular-nums">
                  {card.money && <span className="text-base sm:text-xl mr-1">৳</span>}
                  <AnimatedBengaliCounter target={card.value} />
                </p>
                <p className="mt-2 hidden sm:inline-flex items-center gap-1 text-sm font-bold text-[#7C3AED]">
                  {card.hint}
                  <ArrowRight className="w-4 h-4 transition-transform group-hover:translate-x-1" aria-hidden="true" />
                </p>
              </motion.button>
            ))}
          </div>

          {/* Secondary stats */}
          <div className="grid grid-cols-2 sm:grid-cols-4 xl:grid-cols-7 gap-3">
            {secondaryStats.map((s, idx) => (
              <motion.div
                key={s.label}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: 0.2 + idx * 0.04 }}
                className="bg-white rounded-2xl border border-[#EDE6F5] p-4 flex items-center gap-3"
              >
                <s.icon className={`w-5 h-5 shrink-0 ${s.color}`} aria-hidden="true" />
                <div className="min-w-0">
                  <p className={`font-heading text-xl font-bold tabular-nums leading-none ${s.color}`}>{toBengaliDigits(s.value)}</p>
                  <p className="text-sm font-semibold text-[#5E5470] mt-1 truncate">{s.label}</p>
                </div>
              </motion.div>
            ))}
          </div>

          {/* Needs attention + recent payments */}
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            <Card className="lg:col-span-3 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-heading text-xl font-bold text-[#1F1930]">অ্যাকশন দরকার</h2>
                <button
                  type="button"
                  onClick={() => navigate('/admin/bookings')}
                  className="text-sm font-bold text-[#7C3AED] hover:underline cursor-pointer min-h-10 px-1"
                >
                  সব বুকিং দেখুন
                </button>
              </div>
              {pendingList.length === 0 ? (
                <div className="py-8 text-center space-y-2">
                  <span className="mx-auto w-12 h-12 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center animate-pop">
                    <CheckCircle2 className="w-6 h-6" aria-hidden="true" />
                  </span>
                  <p className="text-base font-bold text-[#1F1930]">কোনো অপেক্ষমাণ আবেদন নেই</p>
                  <p className="text-sm text-[#5E5470]">নতুন বুকিং এলে এখানে সবার আগে দেখা যাবে।</p>
                </div>
              ) : (
                <ul className="divide-y divide-[#F3EDF8]">
                  {pendingList.map((b) => (
                    <li key={b.id}>
                      <button
                        type="button"
                        onClick={() => navigate('/admin/bookings')}
                        className="w-full py-3.5 flex items-center justify-between gap-3 text-left hover:bg-[#FAF7FD] -mx-2 px-2 rounded-xl cursor-pointer"
                      >
                        <div className="min-w-0">
                          <p className="text-base font-bold text-[#1F1930] truncate">{b.customer_name}</p>
                          <p className="text-sm text-[#5E5470] truncate">
                            <span className="font-bold text-[#7C3AED]">{b.booking_code}</span> · {b.service_title_bn}
                          </p>
                          <p className="text-sm font-semibold text-[#5E5470]">{formatBengaliDate(b.event_date)}</p>
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-base font-bold text-[#1F1930] tabular-nums">{formatBDT(b.estimated_total)}</p>
                          <span className="inline-block mt-1 px-2.5 py-0.5 rounded-lg text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                            যাচাই করুন
                          </span>
                        </div>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="lg:col-span-2 space-y-4">
              <div className="flex items-center justify-between gap-3">
                <h2 className="font-heading text-xl font-bold text-[#1F1930]">সাম্প্রতিক পেমেন্ট</h2>
                <button
                  type="button"
                  onClick={() => navigate('/admin/invoices')}
                  className="text-sm font-bold text-[#7C3AED] hover:underline cursor-pointer min-h-10 px-1"
                >
                  সব দেখুন
                </button>
              </div>
              {data.recentActivity.payments.length === 0 ? (
                <p className="py-8 text-center text-sm text-[#5E5470]">এখনও কোনো পেমেন্ট রেকর্ড করা হয়নি।</p>
              ) : (
                <ul className="divide-y divide-[#F3EDF8]">
                  {data.recentActivity.payments.map((p) => (
                    <li key={p.id} className="py-3.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-base font-bold text-[#1F1930] truncate">{p.customer_name}</p>
                        <p className="text-sm text-[#5E5470] truncate">
                          {p.invoice_number} · {PAYMENT_METHOD_LABELS[p.payment_method]}
                        </p>
                      </div>
                      <span className="text-base font-bold text-emerald-700 tabular-nums shrink-0">{formatBDT(p.amount)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          {/* Charts */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <Card className="space-y-4">
              <h2 className="font-heading text-xl font-bold text-[#1F1930]">মাসিক বুকিং প্রবণতা</h2>
              <div className="h-64 sm:h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.charts.monthlyTrends} margin={{ left: -12, right: 8, top: 8 }}>
                    <defs>
                      <linearGradient id="gTotal" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#FF8FD0" stopOpacity={0.45} />
                        <stop offset="100%" stopColor="#FF8FD0" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="gConf" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#7C3AED" stopOpacity={0.4} />
                        <stop offset="100%" stopColor="#7C3AED" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1ECF7" vertical={false} />
                    <XAxis dataKey="month" tickFormatter={monthLabel} tick={axisTick} tickLine={false} axisLine={false} />
                    <YAxis allowDecimals={false} tickFormatter={(v) => toBengaliDigits(v)} tick={axisTick} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={tooltipStyle} labelFormatter={(l) => monthLabel(String(l))} formatter={(v) => toBengaliDigits(Number(v))} />
                    <Legend wrapperStyle={{ fontSize: 15, fontWeight: 700 }} />
                    <Area type="monotone" dataKey="total_bookings" name="মোট বুকিং" stroke="#FF5FBE" strokeWidth={2.5} fill="url(#gTotal)" />
                    <Area type="monotone" dataKey="confirmed_bookings" name="কনফার্ম বুকিং" stroke="#7C3AED" strokeWidth={2.5} fill="url(#gConf)" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="space-y-4">
              <h2 className="font-heading text-xl font-bold text-[#1F1930]">মাসিক আদায়কৃত আয়</h2>
              <div className="h-64 sm:h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.charts.monthlyRevenue} margin={{ left: -4, right: 8, top: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1ECF7" vertical={false} />
                    <XAxis dataKey="month" tickFormatter={monthLabel} tick={axisTick} tickLine={false} axisLine={false} />
                    <YAxis tickFormatter={compactBDT} tick={axisTick} tickLine={false} axisLine={false} width={72} />
                    <Tooltip contentStyle={tooltipStyle} labelFormatter={(l) => monthLabel(String(l))} formatter={(v) => formatBDT(Number(v ?? 0))} cursor={{ fill: '#F6F4FA' }} />
                    <Legend wrapperStyle={{ fontSize: 15, fontWeight: 700 }} />
                    <Bar dataKey="revenue" name="আদায়কৃত আয়" fill="#7C3AED" radius={[8, 8, 0, 0]} maxBarSize={56} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="space-y-4">
              <h2 className="font-heading text-xl font-bold text-[#1F1930]">বুকিং স্ট্যাটাস বিন্যাস</h2>
              <div className="h-64 sm:h-72">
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
                      cy="48%"
                      innerRadius={52}
                      outerRadius={88}
                      paddingAngle={3}
                      label={({ value }) => toBengaliDigits(Number(value))}
                    >
                      {data.charts.statusDistribution.map((_, idx) => (
                        <Cell key={idx} fill={PIE_COLORS[idx % PIE_COLORS.length]} stroke="#fff" strokeWidth={2} />
                      ))}
                    </Pie>
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => toBengaliDigits(Number(v))} />
                    <Legend wrapperStyle={{ fontSize: 15, fontWeight: 700 }} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </Card>

            <Card className="space-y-4">
              <h2 className="font-heading text-xl font-bold text-[#1F1930]">ক্যাটাগরি অনুযায়ী চাহিদা</h2>
              <div className="h-64 sm:h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.charts.categoryPerformance} layout="vertical" margin={{ left: 0, right: 16, top: 8 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#F1ECF7" horizontal={false} />
                    <XAxis type="number" allowDecimals={false} tickFormatter={(v) => toBengaliDigits(v)} tick={axisTick} tickLine={false} axisLine={false} />
                    <YAxis type="category" dataKey="category" width={104} tick={{ ...axisTick, fontSize: 13 }} tickLine={false} axisLine={false} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v) => toBengaliDigits(Number(v))} cursor={{ fill: '#F6F4FA' }} />
                    <Bar dataKey="bookings" name="বুকিং সংখ্যা" fill="#FF8FD0" radius={[0, 8, 8, 0]} maxBarSize={28} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </Card>
          </div>

          {/* Recent bookings */}
          <Card className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-heading text-xl font-bold text-[#1F1930]">সাম্প্রতিক বুকিংসমূহ</h2>
              <button
                type="button"
                onClick={() => navigate('/admin/bookings')}
                className="text-sm font-bold text-[#7C3AED] hover:underline cursor-pointer min-h-10 px-1"
              >
                সব দেখুন
              </button>
            </div>
            <ul className="divide-y divide-[#F3EDF8]">
              {data.recentActivity.bookings.map((b) => (
                <li key={b.id} className="py-3.5 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-base font-bold text-[#1F1930] truncate">
                      {b.customer_name} · <span className="text-[#7C3AED]">{b.booking_code}</span>
                    </p>
                    <p className="text-sm text-[#5E5470] truncate">
                      {b.service_title_bn} · {formatBengaliDate(b.event_date)}
                    </p>
                  </div>
                  <span
                    className={`px-3 py-1 rounded-lg text-sm font-bold border shrink-0 ${BOOKING_STATUS_META[b.status].bg} ${BOOKING_STATUS_META[b.status].text} ${BOOKING_STATUS_META[b.status].border}`}
                  >
                    {BOOKING_STATUS_META[b.status].label}
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
    </div>
  );
}
