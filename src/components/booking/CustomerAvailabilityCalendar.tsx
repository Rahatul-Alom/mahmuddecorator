import { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { getTodayISO, isPastDate } from '../../utils/bookingLogic';
import type { CalendarDayStatus } from '../../types';
import { BENGALI_MONTHS, BENGALI_WEEKDAYS_SHORT, toBengaliDigits } from '../../utils/bengali';

interface AvailabilityDay {
  date: string;
  status: CalendarDayStatus;
  remaining_slots: number;
}

function buildFallbackMonthDays(monthStr: string): AvailabilityDay[] {
  const [year, month] = monthStr.split('-').map(Number);
  if (!year || !month) return [];
  const totalDays = new Date(year, month, 0).getDate();
  const today = getTodayISO();
  const result: AvailabilityDay[] = [];
  for (let d = 1; d <= totalDays; d++) {
    const date = `${year}-${String(month).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    const past = isPastDate(date, today);
    result.push({
      date,
      status: past ? 'unavailable' : 'available',
      remaining_slots: past ? 0 : 2,
    });
  }
  return result;
}

interface CustomerAvailabilityCalendarProps {
  serviceId: string | null;
  selectedDate: string;
  endDate?: string;
  onSelectDate: (dateStr: string) => void;
}

const STATUS_STYLE: Record<CalendarDayStatus, { bg: string; text: string; border: string; label: string }> = {
  available: {
    bg: 'bg-emerald-50 hover:bg-emerald-100',
    text: 'text-emerald-900',
    border: 'border-emerald-200',
    label: 'খালি আছে',
  },
  limited: {
    bg: 'bg-amber-50 hover:bg-amber-100',
    text: 'text-amber-900',
    border: 'border-amber-200',
    label: 'সীমিত স্লট',
  },
  full: {
    bg: 'bg-rose-50',
    text: 'text-rose-700',
    border: 'border-rose-200',
    label: 'পূর্ণ বুকড',
  },
  unavailable: {
    bg: 'bg-slate-100',
    text: 'text-slate-400',
    border: 'border-slate-200',
    label: 'অনুপলব্ধ',
  },
};

export function CustomerAvailabilityCalendar({
  serviceId,
  selectedDate,
  endDate,
  onSelectDate,
}: CustomerAvailabilityCalendarProps) {
  const initialMonth = selectedDate ? selectedDate.slice(0, 7) : new Date().toISOString().slice(0, 7);
  const [monthStr, setMonthStr] = useState(initialMonth);
  const [days, setDays] = useState<AvailabilityDay[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams({ month: monthStr });
    if (serviceId) params.set('serviceId', serviceId);

    apiFetch<{ days: AvailabilityDay[] }>(`/api/availability?${params.toString()}`)
      .then((res) => {
        if (active) setDays(Array.isArray(res.days) && res.days.length > 0 ? res.days : buildFallbackMonthDays(monthStr));
      })
      .catch(() => {
        if (active) setDays(buildFallbackMonthDays(monthStr));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [monthStr, serviceId]);

  const [year, month] = monthStr.split('-').map(Number);
  const firstWeekday = new Date(year, month - 1, 1).getDay();

  const shiftMonth = (delta: number) => {
    const d = new Date(year, month - 1 + delta, 1);
    const next = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    setMonthStr(next);
  };

  return (
    <div className="bg-white rounded-xl border border-[#EDE6F5] p-4 sm:p-5">
      <div className="flex items-center justify-between mb-4">
        <button
          type="button"
          onClick={() => shiftMonth(-1)}
          aria-label="পূর্ববর্তী মাস"
          className="w-10 h-10 rounded-lg border border-[#EDE6F5] flex items-center justify-center text-[#1F1930] hover:bg-[#FFF1F8] transition-colors cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <h3 className="font-heading text-lg font-bold text-[#1F1930]">
          {BENGALI_MONTHS[(month - 1 + 12) % 12]} {toBengaliDigits(year)}
        </h3>
        <button
          type="button"
          onClick={() => shiftMonth(1)}
          aria-label="পরবর্তী মাস"
          className="w-10 h-10 rounded-lg border border-[#EDE6F5] flex items-center justify-center text-[#1F1930] hover:bg-[#FFF1F8] transition-colors cursor-pointer"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs text-[#4B445C] mb-4 pb-3 border-b border-[#F3EDF8]">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-emerald-500 inline-block" aria-hidden="true" />
          খালি আছে
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-amber-500 inline-block" aria-hidden="true" />
          সীমিত স্লট
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-rose-500 inline-block" aria-hidden="true" />
          পূর্ণ বুকড
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-slate-300 inline-block" aria-hidden="true" />
          অনুপলব্ধ
        </span>
      </div>

      <div className="grid grid-cols-7 gap-1.5 text-center text-xs font-semibold text-[#5E5470] mb-2">
        {BENGALI_WEEKDAYS_SHORT.map((w) => (
          <div key={w} className="py-1">
            {w}
          </div>
        ))}
      </div>

      {loading ? (
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: 28 }).map((_, idx) => (
            <div key={idx} className="h-11 rounded-lg bg-[#F8F7FA] animate-pulse" />
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-7 gap-1.5">
          {Array.from({ length: firstWeekday }).map((_, idx) => (
            <div key={`empty-${idx}`} className="h-11" />
          ))}
          {days.map((d) => {
            const dayNum = Number(d.date.slice(-2));
            const style = STATUS_STYLE[d.status];
            const effectiveEnd = endDate && endDate >= selectedDate ? endDate : selectedDate;
            const isBoundary = selectedDate === d.date || (Boolean(selectedDate) && effectiveEnd === d.date);
            const isInRange = Boolean(selectedDate && effectiveEnd > selectedDate && d.date > selectedDate && d.date < effectiveEnd);
            const disabled = d.status === 'full' || d.status === 'unavailable';
            return (
              <button
                key={d.date}
                type="button"
                disabled={disabled}
                onClick={() => onSelectDate(d.date)}
                aria-label={`${toBengaliDigits(dayNum)} ${BENGALI_MONTHS[month - 1]} - ${style.label}`}
                className={`h-11 rounded-lg border text-sm font-medium tabular-nums transition-all flex flex-col items-center justify-center ${
                  isBoundary
                    ? 'bg-[#FF3558] text-white font-bold border-[#FF3558] ring-2 ring-[#E11D48]'
                    : isInRange
                    ? 'bg-[#FFE4EA] text-[#9D174D] border-[#FF3558]'
                    : `${style.bg} ${style.text} ${style.border}`
                } ${disabled ? 'cursor-not-allowed opacity-75' : 'cursor-pointer'}`}
              >
                <span>{toBengaliDigits(dayNum)}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
