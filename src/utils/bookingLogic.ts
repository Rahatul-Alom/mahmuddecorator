import { z } from 'zod';
import type { CalendarDayStatus, PaymentStatus } from '../types';

export const bdPhoneRegex = /^(?:\+?88)?01[3-9]\d{8}$/;

/** সত্যিকারের ক্যালেন্ডার তারিখ কিনা (যেমন ২০২৬-০২-৩১ অবৈধ) */
export function isValidISODate(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [y, m, d] = value.split('-').map(Number);
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1) return false;
  return d <= new Date(Date.UTC(y, m, 0)).getUTCDate();
}

export const isoDateField = (msg: string) => z.string().refine(isValidISODate, msg);
export const hhmmField = (msg: string) => z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, msg);

export const bookingInputSchema = z
  .object({
    service_id: z.string().min(1, 'অনুগ্রহ করে একটি সার্ভিস নির্বাচন করুন').max(100),
    package_id: z.string().max(100).nullable().optional(),
    event_date: isoDateField('সঠিক শুরুর তারিখ নির্বাচন করুন'),
    end_date: isoDateField('সঠিক শেষ তারিখ নির্বাচন করুন').optional(),
    start_time: z.string().regex(/^\d{2}:\d{2}$/, 'শুরুর সময় নির্বাচন করুন'),
    end_time: z.string().regex(/^\d{2}:\d{2}$/, 'শেষ হওয়ার সময় নির্বাচন করুন'),
    event_type: z.string().trim().min(2, 'ইভেন্টের ধরন লিখুন').max(100),
    venue: z.string().trim().min(3, 'ইভেন্টের স্থান বা ভেন্যু উল্লেখ করুন').max(300),
    guest_count: z.coerce
      .number()
      .int('অতিথির সংখ্যা পূর্ণসংখ্যা হতে হবে')
      .min(10, 'অতিথির সংখ্যা কমপক্ষে ১০ জন হতে হবে')
      .max(20000, 'অতিথির সংখ্যা সর্বোচ্চ ২০,০০০ হতে পারে'),
    additional_notes: z.string().max(1000, 'অতিরিক্ত তথ্য সর্বোচ্চ ১০০০ অক্ষরের মধ্যে হতে হবে').optional().default(''),
    customer_name: z.string().trim().min(2, 'আপনার পূর্ণ নাম লিখুন').max(120),
    customer_phone: z
      .string()
      .trim()
      .regex(bdPhoneRegex, 'সঠিক বাংলাদেশি মোবাইল নম্বর দিন (যেমন: 017XXXXXXXX)'),
    customer_whatsapp: z
      .string()
      .trim()
      .regex(bdPhoneRegex, 'সঠিক WhatsApp নম্বর দিন (যেমন: 017XXXXXXXX)'),
    customer_email: z
      .preprocess(
        (v) => (typeof v === 'string' ? v.trim() : v == null ? '' : v),
        z.union([z.literal(''), z.string().email('সঠিক ইমেইল ঠিকানা দিন')])
      )
      .optional()
      .default(''),
    custom_items: z
      .array(
        z.object({
          product_id: z.string().min(1).max(100),
          quantity: z.coerce.number().int().min(1).max(10000),
        })
      )
      .max(100, 'একসাথে সর্বোচ্চ ১০০টি আইটেম নির্বাচন করা যাবে')
      .optional()
      .default([]),
  })
  .refine((data) => data.start_time < data.end_time, {
    message: 'ইভেন্ট শেষ হওয়ার সময় অবশ্যই শুরুর সময়ের চেয়ে পরে হতে হবে',
    path: ['end_time'],
  })
  .refine((data) => !data.end_date || data.end_date >= data.event_date, {
    message: 'শেষ তারিখ অবশ্যই শুরুর তারিখের সমান বা তার পরে হতে হবে',
    path: ['end_date'],
  })
  .refine((data) => !data.end_date || expandDateRange(data.event_date, data.end_date).length <= 30, {
    message: 'একবারে সর্বোচ্চ ৩০ দিনের জন্য বুকিং করা যাবে',
    path: ['end_date'],
  });

export const paymentInputSchema = z.object({
  invoice_id: z.string().min(1, 'ইনভয়েস নির্বাচন করুন'),
  amount: z.coerce.number().positive('পেমেন্টের পরিমাণ শূন্যের চেয়ে বেশি হতে হবে'),
  payment_type: z.enum(['advance', 'partial', 'final', 'refund']),
  payment_method: z.enum(['cash', 'bkash', 'nagad', 'bank_transfer', 'other']),
  reference: z.string().max(120).optional().default(''),
  notes_bn: z.string().max(500).optional().default(''),
});

export const reviewInputSchema = z.object({
  customer_name: z.string().min(2, 'আপনার নাম লিখুন').max(100),
  event_category_bn: z.string().min(2, 'ইভেন্টের ধরন নির্বাচন করুন').max(100),
  service_id: z.string().max(100).nullable().optional(),
  rating: z.coerce.number().int().min(1, 'রেটিং ১ থেকে ৫ এর মধ্যে দিন').max(5),
  comment_bn: z.string().min(10, 'অনুগ্রহ করে কমপক্ষে ১০ অক্ষরের মতামত লিখুন').max(1000),
});

export const contactInputSchema = z.object({
  name: z.string().min(2, 'আপনার নাম লিখুন').max(100),
  phone: z.string().trim().regex(bdPhoneRegex, 'সঠিক মোবাইল নম্বর দিন'),
  subject: z.string().min(2, 'বিষয় লিখুন').max(150),
  message: z.string().min(10, 'বার্তা কমপক্ষে ১০ অক্ষরের হতে হবে').max(2000),
});

export function isPastDate(dateStr: string, referenceTodayStr?: string): boolean {
  const today = referenceTodayStr ?? getTodayISO();
  return dateStr < today;
}

const dhakaDateFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Dhaka',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});

/** আজকের তারিখ (YYYY-MM-DD) — সবসময় বাংলাদেশ সময় (Asia/Dhaka) অনুযায়ী, সার্ভার যে টাইমজোনেই চলুক */
export function getTodayISO(date: Date = new Date()): string {
  return dhakaDateFormatter.format(date);
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function timeRangesOverlap(
  startA: string,
  endA: string,
  startB: string,
  endB: string
): boolean {
  const sA = timeToMinutes(startA);
  const eA = timeToMinutes(endA);
  const sB = timeToMinutes(startB);
  const eB = timeToMinutes(endB);
  return sA < eB && sB < eA;
}

export function expandDateRange(startDate: string, endDate?: string): string[] {
  if (!startDate || !/^\d{4}-\d{2}-\d{2}$/.test(startDate)) return [];
  const effectiveEnd = endDate && /^\d{4}-\d{2}-\d{2}$/.test(endDate) && endDate >= startDate ? endDate : startDate;
  const [sY, sM, sD] = startDate.split('-').map(Number);
  const [eY, eM, eD] = effectiveEnd.split('-').map(Number);
  const startMs = Date.UTC(sY, sM - 1, sD);
  const endMs = Date.UTC(eY, eM - 1, eD);
  const out: string[] = [];
  for (let ms = startMs, count = 0; ms <= endMs && count < 31; ms += 86400000, count++) {
    const dt = new Date(ms);
    const yyyy = dt.getUTCFullYear();
    const mm = String(dt.getUTCMonth() + 1).padStart(2, '0');
    const dd = String(dt.getUTCDate()).padStart(2, '0');
    out.push(`${yyyy}-${mm}-${dd}`);
  }
  return out;
}

export function dateRangesOverlap(
  startA: string,
  endA: string | undefined,
  startB: string,
  endB: string | undefined
): boolean {
  const effectiveEndA = endA && endA >= startA ? endA : startA;
  const effectiveEndB = endB && endB >= startB ? endB : startB;
  return startA <= effectiveEndB && startB <= effectiveEndA;
}

export interface InvoiceCalculationResult {
  totalAmount: number;
  paidAmount: number;
  dueAmount: number;
  paymentStatus: PaymentStatus;
}

export function calculateInvoiceTotals(params: {
  servicePrice: number;
  additionalCharges: number;
  discount: number;
  payments: Array<{ amount: number; payment_type: 'advance' | 'partial' | 'final' | 'refund' }>;
}): InvoiceCalculationResult {
  const servicePrice = Math.max(0, Number(params.servicePrice) || 0);
  const additionalCharges = Math.max(0, Number(params.additionalCharges) || 0);
  const discount = Math.max(0, Number(params.discount) || 0);
  const totalAmount = Math.max(0, servicePrice + additionalCharges - discount);

  let netPaid = 0;
  let totalRefunded = 0;
  for (const p of params.payments) {
    const amt = Math.max(0, Number(p.amount) || 0);
    if (p.payment_type === 'refund') {
      totalRefunded += amt;
    } else {
      netPaid += amt;
    }
  }

  const paidAmount = Math.max(0, netPaid - totalRefunded);
  const dueAmount = Math.max(0, totalAmount - paidAmount);

  let paymentStatus: PaymentStatus = 'unpaid';
  if (totalRefunded > 0 && paidAmount === 0) {
    paymentStatus = 'refunded';
  } else if (totalAmount > 0 && paidAmount >= totalAmount) {
    paymentStatus = 'paid';
  } else if (paidAmount > 0 && paidAmount < totalAmount) {
    paymentStatus = 'partially_paid';
  } else if (totalAmount === 0 && netPaid > 0) {
    paymentStatus = 'paid';
  }

  return {
    totalAmount,
    paidAmount,
    dueAmount,
    paymentStatus,
  };
}

export function computeDayAvailabilityStatus(params: {
  dateStr: string;
  todayStr: string;
  isFullDayBlocked: boolean;
  dailyCapacity: number;
  activeBookingsCount: number;
}): CalendarDayStatus {
  if (params.dateStr < params.todayStr || params.isFullDayBlocked) {
    return 'unavailable';
  }
  const capacity = Math.max(1, params.dailyCapacity);
  if (params.activeBookingsCount >= capacity) {
    return 'full';
  }
  if (params.activeBookingsCount > 0) {
    return 'limited';
  }
  return 'available';
}

export function checkEquipmentConflicts(params: {
  equipmentInventory: Array<{ id: string; name_bn: string; total_quantity: number }>;
  requestedItems: Array<{ equipment_id: string; quantity_required: number }>;
  existingBookings: Array<{
    start_time: string;
    end_time: string;
    equipment_items: Array<{ equipment_id: string; quantity_required: number }>;
  }>;
  targetStartTime: string;
  targetEndTime: string;
}): Array<{ equipment_id: string; name_bn: string; available: number; required: number }> {
  const conflicts: Array<{ equipment_id: string; name_bn: string; available: number; required: number }> = [];

  for (const req of params.requestedItems) {
    const item = params.equipmentInventory.find((eq) => eq.id === req.equipment_id);
    if (!item) continue;

    let reserved = 0;
    for (const b of params.existingBookings) {
      if (timeRangesOverlap(params.targetStartTime, params.targetEndTime, b.start_time, b.end_time)) {
        const match = b.equipment_items.find((e) => e.equipment_id === req.equipment_id);
        if (match) reserved += match.quantity_required;
      }
    }

    const available = Math.max(0, item.total_quantity - reserved);
    if (available < req.quantity_required) {
      conflicts.push({
        equipment_id: item.id,
        name_bn: item.name_bn,
        available,
        required: req.quantity_required,
      });
    }
  }

  return conflicts;
}

export function shouldShowCustomProductStep(packageId: string | null | undefined): boolean {
  return !packageId || packageId.trim() === '';
}

export function calculateCustomItemsTotal(
  selectedItems: Array<{ product_id: string; quantity: number }>,
  catalog: Array<{ id: string; name_bn: string; unit_bn: string; unit_price: number }>
): {
  items: Array<{
    product_id: string;
    product_name_bn: string;
    unit_bn: string;
    unit_price: number;
    quantity: number;
    line_total: number;
  }>;
  total: number;
} {
  const map = new Map(catalog.map((p) => [p.id, p]));
  const items: Array<{
    product_id: string;
    product_name_bn: string;
    unit_bn: string;
    unit_price: number;
    quantity: number;
    line_total: number;
  }> = [];
  let total = 0;

  for (const req of selectedItems) {
    const qty = Math.max(0, Math.floor(Number(req.quantity) || 0));
    if (qty <= 0) continue;
    const prod = map.get(req.product_id);
    if (!prod) continue;
    const unitPrice = Math.max(0, Number(prod.unit_price) || 0);
    const lineTotal = unitPrice * qty;
    total += lineTotal;
    items.push({
      product_id: prod.id,
      product_name_bn: prod.name_bn,
      unit_bn: prod.unit_bn,
      unit_price: unitPrice,
      quantity: qty,
      line_total: lineTotal,
    });
  }

  return { items, total };
}
