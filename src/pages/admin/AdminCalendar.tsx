import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Lock, Trash2, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../utils/api';
import {
  BENGALI_MONTHS,
  BENGALI_WEEKDAYS_FULL,
  BENGALI_WEEKDAYS_SHORT,
  BOOKING_STATUS_META,
  formatBengaliDate,
  formatBengaliDateRange,
  formatBengaliTime12h,
  toBengaliDigits,
} from '../../utils/bengali';
import type { AvailabilityBlock, Booking, BookingStatus } from '../../types';
import { getTodayISO } from '../../utils/bookingLogic';

type CalendarView = 'month' | 'week' | 'day' | 'agenda';

export function AdminCalendar() {
  const { adminToken, services, navigate } = useApp();
  const [view, setView] = useState<CalendarView>('month');
  const [cursorDate, setCursorDate] = useState(() => getTodayISO());
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [blocks, setBlocks] = useState<AvailabilityBlock[]>([]);
  const [statusFilter, setStatusFilter] = useState('all');
  const [serviceFilter, setServiceFilter] = useState('all');

  const [selectedEvent, setSelectedEvent] = useState<Booking | null>(null);
  const [blockDate, setBlockDate] = useState(() => getTodayISO());
  const [blockServiceId, setBlockServiceId] = useState('');
  const [blockFullDay, setBlockFullDay] = useState(true);
  const [blockStart, setBlockStart] = useState('10:00');
  const [blockEnd, setBlockEnd] = useState('18:00');
  const [blockReason, setBlockReason] = useState('');
  const [msg, setMsg] = useState('');

  const loadCalendar = () => {
    if (!adminToken) return;
    apiFetch<{ bookings: Booking[]; blocks: AvailabilityBlock[] }>('/api/admin/calendar', {}, adminToken)
      .then((res) => {
        setBookings(res.bookings);
        setBlocks(res.blocks);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadCalendar();
  }, [adminToken]);

  const filteredBookings = bookings.filter((b) => {
    if (statusFilter !== 'all' && b.status !== statusFilter) return false;
    if (serviceFilter !== 'all' && b.service_id !== serviceFilter) return false;
    return true;
  });

  const handleAddBlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !blockReason.trim()) return;
    await apiFetch(
      '/api/admin/availability',
      {
        method: 'POST',
        body: JSON.stringify({
          block_date: blockDate,
          service_id: blockServiceId || null,
          is_full_day: blockFullDay,
          start_time: blockFullDay ? null : blockStart,
          end_time: blockFullDay ? null : blockEnd,
          reason_bn: blockReason,
        }),
      },
      adminToken
    );
    setBlockReason('');
    setMsg('অনুপলব্ধ তারিখ/সময় ব্লক সংরক্ষিত হয়েছে।');
    loadCalendar();
  };

  const handleRemoveBlock = async (id: string) => {
    if (!adminToken) return;
    await apiFetch(`/api/admin/availability/${id}`, { method: 'DELETE' }, adminToken);
    loadCalendar();
  };

  const quickStatusUpdate = async (bookingId: string, status: BookingStatus) => {
    if (!adminToken) return;
    await apiFetch(`/api/admin/bookings/${bookingId}`, { method: 'PATCH', body: JSON.stringify({ status }) }, adminToken);
    setSelectedEvent(null);
    loadCalendar();
  };

  const shiftCursor = (delta: number) => {
    const d = new Date(cursorDate);
    if (view === 'month') d.setMonth(d.getMonth() + delta);
    else if (view === 'week') d.setDate(d.getDate() + delta * 7);
    else d.setDate(d.getDate() + delta);
    setCursorDate(d.toISOString().slice(0, 10));
  };

  const curYear = Number(cursorDate.slice(0, 4));
  const curMonth = Number(cursorDate.slice(5, 7));
  const daysInMonth = new Date(curYear, curMonth, 0).getDate();
  const firstWeekday = new Date(curYear, curMonth - 1, 1).getDay();

  // Week range around cursorDate
  const cDateObj = new Date(cursorDate);
  const weekStart = new Date(cDateObj);
  weekStart.setDate(cDateObj.getDate() - cDateObj.getDay());
  const weekDays = Array.from({ length: 7 }).map((_, i) => {
    const d = new Date(weekStart);
    d.setDate(weekStart.getDate() + i);
    return d.toISOString().slice(0, 10);
  });

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#1F1930]">বুকিং ক্যালেন্ডার ও সময়সূচি</h1>
          <p className="text-sm text-[#6B5E80]">মাসিক, সাপ্তাহিক, দৈনিক ও এজেন্ডা ভিউতে ইভেন্ট এবং তারিখ ব্লক পরিচালনা করুন।</p>
        </div>

        {/* View Switcher */}
        <div className="flex flex-wrap items-center gap-1.5 bg-white p-1 rounded-xl border border-[#EDE6F5]">
          {(
            [
              ['month', 'মাসিক'],
              ['week', 'সাপ্তাহিক'],
              ['day', 'দৈনিক'],
              ['agenda', 'এজেন্ডা'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setView(id)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold cursor-pointer transition-colors ${
                view === id ? 'bg-[#FF3558] text-white' : 'text-[#4B445C] hover:bg-[#FFF1F8]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Filters & Navigator */}
      <div className="bg-white rounded-xl border border-[#EDE6F5] p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            aria-label="পূর্ববর্তী"
            onClick={() => shiftCursor(-1)}
            className="w-11 h-11 rounded-lg border border-[#EDE6F5] flex items-center justify-center hover:bg-[#FFF1F8] cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="font-heading text-lg font-bold text-[#1F1930] px-2">
            {view === 'day'
              ? formatBengaliDate(cursorDate)
              : `${BENGALI_MONTHS[curMonth - 1]} ${toBengaliDigits(curYear)}`}
          </span>
          <button
            type="button"
            aria-label="পরবর্তী"
            onClick={() => shiftCursor(1)}
            className="w-11 h-11 rounded-lg border border-[#EDE6F5] flex items-center justify-center hover:bg-[#FFF1F8] cursor-pointer"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="স্ট্যাটাস ফিল্টার"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full sm:w-auto sm:max-w-[16rem] px-3 min-h-11 rounded-lg border border-[#DDD3EC] text-sm font-semibold bg-white"
          >
            <option value="all">সকল স্ট্যাটাস</option>
            <option value="pending">পেন্ডিং</option>
            <option value="confirmed">কনফার্ম</option>
            <option value="completed">সম্পন্ন</option>
            <option value="cancelled">ক্যানসেল</option>
          </select>
          <select
            aria-label="সার্ভিস ফিল্টার"
            value={serviceFilter}
            onChange={(e) => setServiceFilter(e.target.value)}
            className="w-full sm:w-auto sm:max-w-[16rem] px-3 min-h-11 rounded-lg border border-[#DDD3EC] text-sm font-semibold bg-white"
          >
            <option value="all">সকল সার্ভিস</option>
            {services.map((s) => (
              <option key={s.id} value={s.id}>
                {s.title_bn}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Calendar Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 bg-white rounded-xl border border-[#EDE6F5] p-4 sm:p-5">
          {view === 'month' && (
            <>
              <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-[#5E5470] mb-2">
                {BENGALI_WEEKDAYS_SHORT.map((w) => (
                  <div key={w} className="py-1">
                    {w}
                  </div>
                ))}
              </div>
              <div className="grid grid-cols-7 gap-1.5">
                {Array.from({ length: firstWeekday }).map((_, i) => (
                  <div key={`e-${i}`} className="min-h-24 bg-[#F8F7FA]/50 rounded-lg" />
                ))}
                {Array.from({ length: daysInMonth }).map((_, idx) => {
                  const dNum = idx + 1;
                  const iso = `${curYear}-${String(curMonth).padStart(2, '0')}-${String(dNum).padStart(2, '0')}`;
                  const dayBookings = filteredBookings.filter(
                    (b) => b.event_date <= iso && (b.end_date || b.event_date) >= iso
                  );
                  const dayBlocks = blocks.filter((blk) => blk.block_date === iso);
                  return (
                    <div
                      key={iso}
                      onClick={() => {
                        // Phones: the cell is too small for event names, so tapping opens that day
                        if (window.matchMedia('(max-width: 639px)').matches) {
                          setCursorDate(iso);
                          setView('day');
                        }
                      }}
                      className={`min-h-16 sm:min-h-24 p-1 sm:p-1.5 rounded-lg border text-xs flex flex-col gap-1 cursor-pointer sm:cursor-default ${
                        dayBlocks.length > 0 ? 'bg-slate-100 border-slate-300' : 'bg-white border-[#EDE6F5]'
                      } ${iso === getTodayISO() ? 'ring-2 ring-[#7C3AED] ring-offset-1' : ''}`}
                    >
                      <span className="font-bold text-[#1F1930] tabular-nums">{toBengaliDigits(dNum)}</span>
                      {dayBlocks.map((blk) => (
                        <div key={blk.id} className="hidden sm:block px-1.5 py-0.5 rounded bg-slate-200 text-slate-700 text-xs truncate">
                          ব্লক: {blk.reason_bn}
                        </div>
                      ))}
                      <div className="sm:hidden flex flex-wrap gap-1" aria-hidden="true">
                        {dayBlocks.length > 0 && <span className="w-2.5 h-2.5 rounded-full bg-slate-400" />}
                        {dayBookings.map((b) => (
                          <span key={b.id} className={`w-2.5 h-2.5 rounded-full ${BOOKING_STATUS_META[b.status].dot}`} />
                        ))}
                      </div>
                      {dayBookings.map((b) => {
                        const meta = BOOKING_STATUS_META[b.status];
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => setSelectedEvent(b)}
                            className={`hidden sm:block text-left px-1.5 py-1 rounded border text-xs font-semibold truncate cursor-pointer ${meta.bg} ${meta.text} ${meta.border}`}
                          >
                            {b.customer_name}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
            </>
          )}

          {view === 'week' && (
            <div className="grid grid-cols-1 sm:grid-cols-7 gap-2">
              {weekDays.map((iso, i) => {
                const dayBks = filteredBookings.filter(
                  (b) => b.event_date <= iso && (b.end_date || b.event_date) >= iso
                );
                return (
                  <div key={iso} className="border border-[#EDE6F5] rounded-lg p-2.5 min-h-48 space-y-2">
                    <div className="text-xs font-bold text-[#7C3AED] border-b border-[#F3EDF8] pb-1.5">
                      {BENGALI_WEEKDAYS_FULL[i]} · {toBengaliDigits(iso.slice(-2))}
                    </div>
                    {dayBks.length === 0 ? (
                      <p className="text-xs text-[#6B5E80]">কোনো বুকিং নেই</p>
                    ) : (
                      dayBks.map((b) => {
                        const meta = BOOKING_STATUS_META[b.status];
                        return (
                          <button
                            key={b.id}
                            type="button"
                            onClick={() => setSelectedEvent(b)}
                            className={`w-full text-left p-2 rounded border text-xs space-y-0.5 cursor-pointer ${meta.bg} ${meta.text} ${meta.border}`}
                          >
                            <div className="font-bold truncate">{b.customer_name}</div>
                            <div className="text-xs">{formatBengaliTime12h(b.start_time)}</div>
                          </button>
                        );
                      })
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {view === 'day' && (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-lg font-bold text-[#1F1930]">{formatBengaliDate(cursorDate)}</h2>
                <input
                  type="date"
                  value={cursorDate}
                  onChange={(e) => setCursorDate(e.target.value)}
                  className="px-3 py-1.5 rounded-lg border border-[#DDD3EC] text-xs"
                />
              </div>
              {filteredBookings.filter((b) => b.event_date <= cursorDate && (b.end_date || b.event_date) >= cursorDate).length === 0 ? (
                <p className="py-10 text-center text-sm text-[#6B5E80]">এই তারিখে কোনো নির্ধারিত বুকিং নেই।</p>
              ) : (
                filteredBookings
                  .filter((b) => b.event_date <= cursorDate && (b.end_date || b.event_date) >= cursorDate)
                  .map((b) => {
                    const meta = BOOKING_STATUS_META[b.status];
                    return (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setSelectedEvent(b)}
                        className="w-full text-left p-4 rounded-xl border border-[#EDE6F5] hover:border-[#7C3AED] flex items-center justify-between gap-4 cursor-pointer"
                      >
                        <div className="space-y-1">
                          <p className="font-bold text-[#1F1930]">
                            {b.customer_name} ({b.booking_code})
                          </p>
                          <p className="text-xs text-[#6B5E80]">
                            {b.service_title_bn} · {b.venue}
                          </p>
                          <p className="text-xs text-[#7C3AED]">
                            {formatBengaliTime12h(b.start_time)} – {formatBengaliTime12h(b.end_time)}
                          </p>
                        </div>
                        <span className={`px-2.5 py-1 rounded border text-xs font-semibold ${meta.bg} ${meta.text} ${meta.border}`}>
                          {meta.label}
                        </span>
                      </button>
                    );
                  })
              )}
            </div>
          )}

          {view === 'agenda' && (
            <div className="divide-y divide-[#F3EDF8]">
              {filteredBookings.length === 0 ? (
                <p className="py-10 text-center text-sm text-[#6B5E80]">কোনো ইভেন্ট পাওয়া যায়নি।</p>
              ) : (
                filteredBookings.map((b) => {
                  const meta = BOOKING_STATUS_META[b.status];
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => setSelectedEvent(b)}
                      className="w-full text-left py-3.5 px-2 hover:bg-[#FFF1F8]/40 flex flex-col sm:flex-row sm:items-center justify-between gap-2 cursor-pointer"
                    >
                      <div>
                        <p className="text-sm font-bold text-[#1F1930]">
                          {formatBengaliDateRange(b.event_date, b.end_date)} — {b.customer_name} ({b.booking_code})
                        </p>
                        <p className="text-xs text-[#6B5E80]">
                          {b.service_title_bn} · {b.venue} · {formatBengaliTime12h(b.start_time)}
                        </p>
                      </div>
                      <span className={`px-2.5 py-1 rounded border text-xs font-semibold self-start sm:self-center ${meta.bg} ${meta.text} ${meta.border}`}>
                        {meta.label}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Block Date / Time Slots Sidebar */}
        <div className="xl:col-span-4 space-y-5">
          <form onSubmit={handleAddBlock} className="bg-white rounded-xl border border-[#EDE6F5] p-5 space-y-4">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#7C3AED]" aria-hidden="true" />
              <h2 className="font-heading text-lg font-bold text-[#1F1930]">তারিখ / সময় ব্লক করুন</h2>
            </div>

            {msg && <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 rounded p-2.5">{msg}</p>}

            <div>
              <label className="block text-xs font-bold text-[#1F1930] mb-1">তারিখ *</label>
              <input
                type="date"
                required
                value={blockDate}
                onChange={(e) => setBlockDate(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-[#1F1930] mb-1">সার্ভিস (ঐচ্ছিক)</label>
              <select
                value={blockServiceId}
                onChange={(e) => setBlockServiceId(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm bg-white"
              >
                <option value="">সকল সার্ভিসের জন্য</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title_bn}
                  </option>
                ))}
              </select>
            </div>

            <label className="flex items-center gap-2 text-xs font-semibold text-[#1F1930] cursor-pointer">
              <input type="checkbox" checked={blockFullDay} onChange={(e) => setBlockFullDay(e.target.checked)} />
              <span>সম্পূর্ণ দিন ব্লক করুন</span>
            </label>

            {!blockFullDay && (
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-xs mb-1">শুরু</label>
                  <input
                    type="time"
                    value={blockStart}
                    onChange={(e) => setBlockStart(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#DDD3EC] text-xs"
                  />
                </div>
                <div>
                  <label className="block text-xs mb-1">শেষ</label>
                  <input
                    type="time"
                    value={blockEnd}
                    onChange={(e) => setBlockEnd(e.target.value)}
                    className="w-full px-2.5 py-1.5 rounded-lg border border-[#DDD3EC] text-xs"
                  />
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-bold text-[#1F1930] mb-1">কারণ *</label>
              <input
                type="text"
                required
                value={blockReason}
                onChange={(e) => setBlockReason(e.target.value)}
                placeholder="যেমন: সরকারি ছুটি / রক্ষণাবেক্ষণ"
                className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm"
              />
            </div>

            <button
              type="submit"
              className="w-full py-2.5 rounded-lg text-xs font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] transition-colors cursor-pointer"
            >
              ব্লক সংরক্ষণ করুন
            </button>
          </form>

          <div className="bg-white rounded-xl border border-[#EDE6F5] p-5 space-y-3">
            <h3 className="text-sm font-bold text-[#1F1930]">সক্রিয় তারিখ ব্লকসমূহ</h3>
            {blocks.length === 0 ? (
              <p className="text-xs text-[#6B5E80]">কোনো তারিখ ব্লক করা নেই।</p>
            ) : (
              <ul className="space-y-2">
                {blocks.map((blk) => (
                  <li key={blk.id} className="flex items-start justify-between gap-2 text-xs p-2.5 rounded-lg bg-[#F8F7FA]">
                    <div>
                      <p className="font-semibold text-[#1F1930]">{formatBengaliDate(blk.block_date)}</p>
                      <p className="text-[#4B445C]">{blk.reason_bn}</p>
                    </div>
                    <button
                      type="button"
                      aria-label="ব্লক মুছুন"
                      onClick={() => handleRemoveBlock(blk.id)}
                      className="text-rose-600 hover:text-rose-800 p-1 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>

      {/* Selected Event Quick Modal */}
      {selectedEvent && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-[#1F1930]/60 flex items-center justify-center p-4"
        >
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-start justify-between">
              <div>
                <p className="text-xs text-[#7C3AED] font-semibold">{selectedEvent.booking_code}</p>
                <h3 className="font-heading text-xl font-bold text-[#1F1930]">{selectedEvent.customer_name}</h3>
              </div>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setSelectedEvent(null)}
                className="p-1.5 rounded-lg border border-[#EDE6F5] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="text-sm space-y-1 text-[#4B445C]">
              <p>সার্ভিস: <strong className="text-[#1F1930]">{selectedEvent.service_title_bn}</strong></p>
              <p>তারিখ: <strong className="text-[#1F1930]">{formatBengaliDateRange(selectedEvent.event_date, selectedEvent.end_date)}</strong></p>
              <p>সময়: <strong className="text-[#1F1930]">{formatBengaliTime12h(selectedEvent.start_time)} – {formatBengaliTime12h(selectedEvent.end_time)}</strong></p>
              <p>স্থান: <strong className="text-[#1F1930]">{selectedEvent.venue}</strong></p>
            </div>
            <div className="flex flex-wrap gap-2 pt-2">
              {selectedEvent.status === 'pending' && (
                <button
                  type="button"
                  onClick={() => quickStatusUpdate(selectedEvent.id, 'confirmed')}
                  className="px-3.5 py-2 rounded-lg text-xs font-semibold bg-emerald-600 text-white cursor-pointer"
                >
                  কনফার্ম করুন
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setSelectedEvent(null);
                  navigate('/admin/bookings');
                }}
                className="px-3.5 py-2 rounded-lg text-xs font-bold bg-[#FF3558] hover:bg-[#E11D48] text-white transition-colors cursor-pointer"
              >
                বুকিং ম্যানেজমেন্টে যান
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
