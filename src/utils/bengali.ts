import type { BookingStatus, PaymentMethod, PaymentStatus } from '../types';

const BENGALI_DIGITS = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];

export const BENGALI_MONTHS = [
  'জানুয়ারি',
  'ফেব্রুয়ারি',
  'মার্চ',
  'এপ্রিল',
  'মে',
  'জুন',
  'জুলাই',
  'আগস্ট',
  'সেপ্টেম্বর',
  'অক্টোবর',
  'নভেম্বর',
  'ডিসেম্বর',
];

export const BENGALI_WEEKDAYS_SHORT = ['রবি', 'সোম', 'মঙ্গল', 'বুধ', 'বৃহঃ', 'শুক্র', 'শনি'];
export const BENGALI_WEEKDAYS_FULL = [
  'রবিবার',
  'সোমবার',
  'মঙ্গলবার',
  'বুধবার',
  'বৃহস্পতিবার',
  'শুক্রবার',
  'শনিবার',
];

export function toBengaliDigits(input: string | number): string {
  return String(input).replace(/\d/g, (d) => BENGALI_DIGITS[Number(d)] ?? d);
}

export function formatBengaliNumber(value: number, useGrouping = true): string {
  const safe = Number.isFinite(value) ? Math.round(value) : 0;
  if (!useGrouping) {
    return toBengaliDigits(safe);
  }
  const formatted = new Intl.NumberFormat('en-IN').format(safe);
  return toBengaliDigits(formatted);
}

export function easeOutCubic(progress: number): number {
  const clamped = Math.max(0, Math.min(1, progress));
  return 1 - Math.pow(1 - clamped, 3);
}

export function interpolateCounterValue(target: number, progress: number): number {
  const safeTarget = Number.isFinite(target) ? target : 0;
  return Math.round(safeTarget * easeOutCubic(progress));
}

export function formatBDT(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const formatted = new Intl.NumberFormat('en-IN').format(Math.abs(safe));
  const prefix = safe < 0 ? '-৳ ' : '৳ ';
  return `${prefix}${toBengaliDigits(formatted)}`;
}

export function formatBengaliDate(isoDate: string): string {
  if (!isoDate) return '';
  const datePart = isoDate.slice(0, 10);
  const parts = datePart.split('-').map(Number);
  if (parts.length !== 3 || parts.some(Number.isNaN)) return isoDate;
  const [year, month, day] = parts;
  const monthName = BENGALI_MONTHS[(month - 1 + 12) % 12] ?? '';
  return `${toBengaliDigits(day)} ${monthName}, ${toBengaliDigits(year)}`;
}

export function countDaysInclusive(startDate: string, endDate?: string): number {
  if (!startDate) return 1;
  if (!endDate || endDate <= startDate) return 1;
  const sParts = startDate.slice(0, 10).split('-').map(Number);
  const eParts = endDate.slice(0, 10).split('-').map(Number);
  if (sParts.length !== 3 || eParts.length !== 3 || sParts.some(Number.isNaN) || eParts.some(Number.isNaN)) {
    return 1;
  }
  const sMs = Date.UTC(sParts[0], sParts[1] - 1, sParts[2]);
  const eMs = Date.UTC(eParts[0], eParts[1] - 1, eParts[2]);
  if (eMs < sMs) return 1;
  return Math.max(1, Math.floor((eMs - sMs) / 86400000) + 1);
}

export function formatBengaliDateRange(startDate: string, endDate?: string): string {
  if (!startDate) return '';
  if (!endDate || endDate <= startDate) {
    return formatBengaliDate(startDate);
  }
  const days = countDaysInclusive(startDate, endDate);
  return `${formatBengaliDate(startDate)} – ${formatBengaliDate(endDate)} (${toBengaliDigits(days)} দিন)`;
}

export function formatBengaliDateTime(isoTimestamp: string): string {
  if (!isoTimestamp) return '';
  const d = new Date(isoTimestamp);
  if (Number.isNaN(d.getTime())) return isoTimestamp;
  const day = d.getDate();
  const month = BENGALI_MONTHS[d.getMonth()];
  const year = d.getFullYear();
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${toBengaliDigits(day)} ${month} ${toBengaliDigits(year)}, ${formatBengaliTime12h(`${hh}:${mm}`)}`;
}

export function formatBengaliTime12h(time24: string): string {
  if (!time24 || !time24.includes(':')) return time24;
  const [hStr, mStr] = time24.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return time24;

  let period = 'রাত';
  if (h >= 5 && h < 12) period = 'সকাল';
  else if (h >= 12 && h < 16) period = 'দুপুর';
  else if (h >= 16 && h < 18) period = 'বিকাল';
  else if (h >= 18 && h < 20) period = 'সন্ধ্যা';

  const h12 = h % 12 === 0 ? 12 : h % 12;
  const minPadded = String(m).padStart(2, '0');
  return `${period} ${toBengaliDigits(h12)}:${toBengaliDigits(minPadded)}`;
}

export const BOOKING_STATUS_META: Record<
  BookingStatus,
  { label: string; bg: string; text: string; border: string; dot: string }
> = {
  pending: {
    label: 'পেন্ডিং',
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
    dot: 'bg-amber-500',
  },
  confirmed: {
    label: 'কনফার্ম',
    bg: 'bg-emerald-50',
    text: 'text-emerald-800',
    border: 'border-emerald-200',
    dot: 'bg-emerald-500',
  },
  cancelled: {
    label: 'ক্যানসেল',
    bg: 'bg-slate-100',
    text: 'text-slate-700',
    border: 'border-slate-300',
    dot: 'bg-slate-500',
  },
  rejected: {
    label: 'বাতিলকৃত',
    bg: 'bg-rose-50',
    text: 'text-rose-800',
    border: 'border-rose-200',
    dot: 'bg-rose-500',
  },
  completed: {
    label: 'সম্পন্ন',
    bg: 'bg-violet-50',
    text: 'text-violet-800',
    border: 'border-violet-200',
    dot: 'bg-violet-600',
  },
};

export const PAYMENT_STATUS_META: Record<
  PaymentStatus,
  { label: string; bg: string; text: string; border: string }
> = {
  unpaid: {
    label: 'অপরিশোধিত',
    bg: 'bg-rose-50',
    text: 'text-rose-800',
    border: 'border-rose-200',
  },
  partially_paid: {
    label: 'আংশিক পরিশোধিত',
    bg: 'bg-amber-50',
    text: 'text-amber-800',
    border: 'border-amber-200',
  },
  paid: {
    label: 'পরিশোধিত',
    bg: 'bg-emerald-50',
    text: 'text-emerald-800',
    border: 'border-emerald-200',
  },
  refunded: {
    label: 'ফেরতকৃত',
    bg: 'bg-slate-100',
    text: 'text-slate-700',
    border: 'border-slate-300',
  },
};

export const PAYMENT_METHOD_LABELS: Record<PaymentMethod, string> = {
  cash: 'নগদ (ক্যাশ)',
  bkash: 'বিকাশ',
  nagad: 'নগদ (মোবাইল ব্যাংকিং)',
  bank_transfer: 'ব্যাংক ট্রান্সফার',
  other: 'অন্যান্য',
};

export const PAYMENT_TYPE_LABELS: Record<'advance' | 'partial' | 'final' | 'refund', string> = {
  advance: 'অগ্রিম পেমেন্ট',
  partial: 'আংশিক পেমেন্ট',
  final: 'চূড়ান্ত পেমেন্ট',
  refund: 'রিফান্ড',
};

export function buildWhatsAppUrl(phoneNumber: string, messageBn: string): string {
  const digits = phoneNumber.replace(/[^\d]/g, '');
  const normalized = digits.startsWith('01') ? `88${digits}` : digits || '8801711000000';
  return `https://wa.me/${normalized}?text=${encodeURIComponent(messageBn)}`;
}
