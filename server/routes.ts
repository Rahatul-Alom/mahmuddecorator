import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { z } from 'zod';
import { db, uid } from './db';
import {
  authenticateAdmin,
  clearLoginFailures,
  clearSessionCookie,
  getAuthStatus,
  isLoginLocked,
  rateLimit,
  recordLoginFailure,
  requireAdmin,
  setSessionCookie,
  setupFirstAdmin,
  signSessionToken,
  validatePasswordStrength,
  type AuthedRequest,
} from './auth';
import { dispatchNotification, retryNotificationLog } from './notifications';
import { generateInvoicePdfBuffer } from './pdf';
import {
  bookingInputSchema,
  calculateInvoiceTotals,
  checkEquipmentConflicts,
  computeDayAvailabilityStatus,
  contactInputSchema,
  bdPhoneRegex,
  expandDateRange,
  getTodayISO,
  hhmmField,
  isoDateField,
  isPastDate,
  isValidISODate,
  paymentInputSchema,
  reviewInputSchema,
  timeRangesOverlap,
} from '../src/utils/bookingLogic';
import { formatBDT, formatBengaliDate, formatBengaliDateRange, formatBengaliTime12h } from '../src/utils/bengali';
import type { Invoice, Payment, WebsiteSettings } from '../src/types';

export const apiRouter = express.Router();

// Express 4 does not catch rejected promises from async handlers; an unhandled rejection
// would crash the whole Node process. Wrap every async handler so errors reach the global handler.
for (const method of ['get', 'post', 'put', 'patch', 'delete'] as const) {
  const original = (apiRouter[method] as (...a: unknown[]) => unknown).bind(apiRouter);
  (apiRouter as unknown as Record<string, unknown>)[method] = (routePath: unknown, ...handlers: unknown[]) =>
    original(
      routePath,
      ...handlers.map((h) =>
        typeof h === 'function' && h.constructor.name === 'AsyncFunction'
          ? (req: express.Request, res: express.Response, next: express.NextFunction) =>
              (h as (...a: unknown[]) => Promise<unknown>)(req, res, next).catch(next)
          : h
      )
    );
}

type DispatchParams = Parameters<typeof dispatchNotification>[0];
/** SMS/ইমেইল পাঠানো ব্যর্থ হলেও (বা গেটওয়ে ধীর হলেও) গ্রাহকের রেসপন্স আটকাবে না */
function safeDispatch(params: DispatchParams): void {
  dispatchNotification(params).catch((err) => console.error('[notification] dispatch failed:', err));
}

/** ইউনিক কোড (যেমন MDS-2026-483920) — সংঘর্ষ হলে পুনরায় চেষ্টা করে */
function generateUniqueCode(prefix: string, table: 'bookings' | 'invoices', column: 'booking_code' | 'invoice_number'): string {
  for (let i = 0; i < 20; i++) {
    const code = `${prefix}-${new Date().getFullYear()}-${crypto.randomInt(100000, 1000000)}`;
    const exists = db.prepare(`SELECT 1 FROM ${table} WHERE ${column} = ?`).get(code);
    if (!exists) return code;
  }
  throw new Error('ইউনিক কোড তৈরি করা যায়নি');
}

const safeImageUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v.startsWith('/uploads/') || v.startsWith('/src/assets/') || /^https:\/\/[^\s]+$/i.test(v), 'ছবির লিংক সঠিক নয় (শুধু আপলোড করা ছবি বা https লিংক)');
const httpUrl = z
  .string()
  .trim()
  .max(500)
  .refine((v) => v === '' || /^https?:\/\/[^\s]+$/i.test(v), 'লিংকটি http:// বা https:// দিয়ে শুরু হতে হবে');

const UPLOADS_DIR = path.resolve(process.cwd(), 'public/uploads');
if (!fs.existsSync(UPLOADS_DIR)) {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
}

function recordAudit(adminEmail: string, actionBn: string, entityType: string, entityId: string, detailsBn = ''): void {
  db.prepare(
    'INSERT INTO admin_audit_logs (id, admin_email, action_bn, entity_type, entity_id, details_bn) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(uid('aud'), adminEmail, actionBn, entityType, entityId, detailsBn);
}

function hydrateServices(onlyActive = true) {
  const where = onlyActive ? 'WHERE s.is_active = 1' : '';
  const services = db
    .prepare(
      `SELECT s.*, c.name_bn as category_name_bn, c.slug as category_slug
       FROM services s
       JOIN service_categories c ON c.id = s.category_id
       ${where}
       ORDER BY c.sort_order ASC, s.is_featured DESC, s.created_at ASC`
    )
    .all() as Array<Record<string, unknown>>;

  const images = db.prepare('SELECT * FROM service_images ORDER BY is_primary DESC, sort_order ASC').all() as Array<
    Record<string, unknown>
  >;
  const packages = db
    .prepare(`SELECT * FROM service_packages ${onlyActive ? 'WHERE is_active = 1' : ''} ORDER BY price ASC`)
    .all() as Array<Record<string, unknown>>;
  const eqReqs = db
    .prepare(
      `SELECT se.service_id, se.equipment_id, se.quantity_required, e.name_bn as equipment_name_bn
       FROM service_equipment se
       JOIN equipment e ON e.id = se.equipment_id`
    )
    .all() as Array<Record<string, unknown>>;

  return services.map((s) => ({
    ...s,
    id: String(s.id),
    slug: String(s.slug),
    features_bn: JSON.parse(String(s.features_json || '[]')) as string[],
    is_featured: Boolean(s.is_featured),
    is_active: Boolean(s.is_active),
    images: images
      .filter((img) => img.service_id === s.id)
      .map((img) => ({ ...img, is_primary: Boolean(img.is_primary) })),
    packages: packages
      .filter((p) => p.service_id === s.id)
      .map((p) => ({
        ...p,
        features_bn: JSON.parse(String(p.features_json || '[]')) as string[],
        is_popular: Boolean(p.is_popular),
        is_active: Boolean(p.is_active),
      })),
    equipment_requirements: eqReqs.filter((r) => r.service_id === s.id),
  }));
}

function getSettingsRow(): WebsiteSettings {
  const row = db.prepare('SELECT * FROM website_settings LIMIT 1').get() as Record<string, unknown>;
  return {
    ...(row as unknown as WebsiteSettings),
    sms_enabled: Boolean(row.sms_enabled),
    email_enabled: Boolean(row.email_enabled),
    notify_on_booking: Boolean(row.notify_on_booking),
    notify_on_confirm: Boolean(row.notify_on_confirm),
    notify_on_payment: Boolean(row.notify_on_payment),
  };
}

function checkDateTimeAvailability(params: {
  serviceId: string;
  eventDate: string;
  endDate?: string;
  startTime: string;
  endTime: string;
  excludeBookingId?: string;
}) {
  const today = getTodayISO();
  const effectiveEndDate = params.endDate && params.endDate >= params.eventDate ? params.endDate : params.eventDate;
  if (params.endDate && params.endDate < params.eventDate) {
    return { available: false, reason_bn: 'শেষ তারিখ অবশ্যই শুরুর তারিখের সমান বা তার পরে হতে হবে' };
  }
  const targetDates = expandDateRange(params.eventDate, effectiveEndDate);
  if (targetDates.length === 0 || targetDates.length > 30) {
    return { available: false, reason_bn: 'একবারে সর্বোচ্চ ৩০ দিনের সঠিক তারিখ পরিসীমা নির্বাচন করুন' };
  }
  if (isPastDate(params.eventDate, today)) {
    return { available: false, reason_bn: 'অতীতের কোনো তারিখে বুকিং করা সম্ভব নয়' };
  }

  const service = db.prepare('SELECT id, title_bn, daily_capacity, is_active FROM services WHERE id = ?').get(params.serviceId) as
    | { id: string; title_bn: string; daily_capacity: number; is_active: number }
    | undefined;
  if (!service || !service.is_active) {
    return { available: false, reason_bn: 'নির্বাচিত সার্ভিসটি বর্তমানে সক্রিয় নয়' };
  }

  const eqInventory = db.prepare('SELECT id, name_bn, total_quantity FROM equipment WHERE is_active = 1').all() as Array<{
    id: string;
    name_bn: string;
    total_quantity: number;
  }>;
  const reqItems = db
    .prepare('SELECT equipment_id, quantity_required FROM service_equipment WHERE service_id = ?')
    .all(params.serviceId) as Array<{ equipment_id: string; quantity_required: number }>;

  for (const targetDate of targetDates) {
    const dateLabel = targetDates.length > 1 ? ` (${formatBengaliDate(targetDate)})` : '';
    const blocks = db
      .prepare(
        `SELECT * FROM availability
         WHERE block_date = ? AND (service_id IS NULL OR service_id = ?)`
      )
      .all(targetDate, params.serviceId) as Array<{
      is_full_day: number;
      start_time: string | null;
      end_time: string | null;
      reason_bn: string;
    }>;

    for (const blk of blocks) {
      if (blk.is_full_day) {
        return { available: false, reason_bn: `এই তারিখটি${dateLabel} অনুপলব্ধ (${blk.reason_bn})` };
      }
      if (blk.start_time && blk.end_time && timeRangesOverlap(params.startTime, params.endTime, blk.start_time, blk.end_time)) {
        return { available: false, reason_bn: `নির্বাচিত সময়সূচিটি${dateLabel} ব্লক করা রয়েছে (${blk.reason_bn})` };
      }
    }

    const activeBookings = db
      .prepare(
        `SELECT id, start_time, end_time FROM bookings
         WHERE event_date <= ? AND COALESCE(end_date, event_date) >= ? AND service_id = ? AND status IN ('pending', 'confirmed')
         ${params.excludeBookingId ? 'AND id != ?' : ''}`
      )
      .all(...(params.excludeBookingId ? [targetDate, targetDate, params.serviceId, params.excludeBookingId] : [targetDate, targetDate, params.serviceId])) as Array<{
      id: string;
      start_time: string;
      end_time: string;
    }>;

    const overlappingCount = activeBookings.filter((b) =>
      timeRangesOverlap(params.startTime, params.endTime, b.start_time, b.end_time)
    ).length;

    if (overlappingCount >= Math.max(1, service.daily_capacity)) {
      return {
        available: false,
        reason_bn: `দুঃখিত, ${formatBengaliDate(targetDate)} তারিখে ও সময়ে সার্ভিসটির স্লট পূর্ণ হয়ে গেছে। অনুগ্রহ করে অন্য তারিখ বা সময় নির্বাচন করুন।`,
      };
    }

    // Equipment conflict check against confirmed reservations spanning targetDate
    if (reqItems.length > 0) {
      const dayBookings = db
        .prepare(
          `SELECT b.id, b.start_time, b.end_time
           FROM bookings b
           WHERE b.event_date <= ? AND COALESCE(b.end_date, b.event_date) >= ? AND b.status IN ('confirmed')
           ${params.excludeBookingId ? 'AND b.id != ?' : ''}`
        )
        .all(...(params.excludeBookingId ? [targetDate, targetDate, params.excludeBookingId] : [targetDate, targetDate])) as Array<{
        id: string;
        start_time: string;
        end_time: string;
      }>;

      const existingEqBookings = dayBookings.map((dbk) => ({
        start_time: dbk.start_time,
        end_time: dbk.end_time,
        equipment_items: db
          .prepare('SELECT equipment_id, quantity_reserved as quantity_required FROM equipment_bookings WHERE booking_id = ?')
          .all(dbk.id) as Array<{ equipment_id: string; quantity_required: number }>,
      }));

      const eqConflicts = checkEquipmentConflicts({
        equipmentInventory: eqInventory,
        requestedItems: reqItems,
        existingBookings: existingEqBookings,
        targetStartTime: params.startTime,
        targetEndTime: params.endTime,
      });

      if (eqConflicts.length > 0) {
        return {
          available: false,
          reason_bn: `প্রয়োজনীয় ইকুইপমেন্ট (${eqConflicts.map((c) => c.name_bn).join(', ')}) ${formatBengaliDate(targetDate)} তারিখে পর্যাপ্ত স্টকে নেই`,
        };
      }
    }
  }

  return {
    available: true,
    reason_bn:
      targetDates.length > 1
        ? `নির্বাচিত ${formatBengaliDateRange(params.eventDate, effectiveEndDate)} বুকিংয়ের জন্য খালি রয়েছে`
        : 'নির্বাচিত তারিখ ও সময় বুকিংয়ের জন্য খালি রয়েছে',
  };
}

// ==========================================
// PUBLIC ROUTES
// ==========================================

apiRouter.get('/settings', (_req, res) => {
  res.json(getSettingsRow());
});

apiRouter.get('/categories', (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM service_categories WHERE is_active = 1 ORDER BY sort_order ASC')
    .all() as Array<Record<string, unknown>>;
  res.json(rows.map((r) => ({ ...r, is_active: Boolean(r.is_active) })));
});

apiRouter.get('/services', (_req, res) => {
  res.json(hydrateServices(true));
});

apiRouter.get('/custom-products', (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM custom_products WHERE is_active = 1 ORDER BY sort_order ASC, name_bn ASC')
    .all() as Array<Record<string, unknown>>;
  res.json(rows.map((r) => ({ ...r, is_active: Boolean(r.is_active) })));
});

apiRouter.get('/services/:slug', (req, res) => {
  const all = hydrateServices(true);
  const service = all.find((s) => s.slug === req.params.slug || s.id === req.params.slug);
  if (!service) {
    res.status(404).json({ error: 'সার্ভিসটি খুঁজে পাওয়া যায়নি' });
    return;
  }
  const reviews = db
    .prepare('SELECT * FROM reviews WHERE is_approved = 1 AND (service_id = ? OR service_id IS NULL) ORDER BY review_date DESC LIMIT 6')
    .all(service.id) as Array<Record<string, unknown>>;
  const related = all.filter((s) => s.id !== service.id).slice(0, 3);
  res.json({
    service,
    reviews: reviews.map((r) => ({ ...r, is_approved: Boolean(r.is_approved) })),
    related,
  });
});

apiRouter.get('/gallery', (req, res) => {
  const cat = typeof req.query.category === 'string' ? req.query.category : '';
  const rows =
    cat && cat !== 'all'
      ? db.prepare('SELECT * FROM gallery_items WHERE category_key = ? ORDER BY sort_order ASC').all(cat)
      : db.prepare('SELECT * FROM gallery_items ORDER BY sort_order ASC').all();
  res.json(rows);
});

apiRouter.get('/reviews', (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM reviews WHERE is_approved = 1 ORDER BY review_date DESC, created_at DESC')
    .all() as Array<Record<string, unknown>>;
  res.json(rows.map((r) => ({ ...r, is_approved: Boolean(r.is_approved) })));
});

apiRouter.post('/reviews', rateLimit(10, 60_000), (req, res) => {
  const parsed = reviewInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'তথ্য সঠিক নয়' });
    return;
  }
  const { customer_name, event_category_bn, service_id, rating, comment_bn } = parsed.data;
  if (service_id && !db.prepare('SELECT 1 FROM services WHERE id = ?').get(service_id)) {
    res.status(400).json({ error: 'নির্বাচিত সার্ভিসটি পাওয়া যায়নি' });
    return;
  }
  const revId = uid('rev');
  const today = getTodayISO();
  db.prepare(
    `INSERT INTO reviews (id, customer_name, event_category_bn, service_id, rating, comment_bn, review_date, is_approved)
     VALUES (?, ?, ?, ?, ?, ?, ?, 0)`
  ).run(revId, customer_name.trim(), event_category_bn, service_id || null, rating, comment_bn.trim(), today);

  db.prepare(
    `INSERT INTO admin_notifications (id, title_bn, message_bn, type, reference_id, is_read)
     VALUES (?, ?, ?, 'review', ?, 0)`
  ).run(uid('anot'), 'নতুন কাস্টমার রিভিউ জমা হয়েছে', `${customer_name} একটি ${rating}-স্টার রিভিউ দিয়েছেন।`, revId);

  res.status(201).json({
    message_bn: 'আপনার মূল্যবান রিভিউয়ের জন্য ধন্যবাদ! অ্যাডমিন অনুমোদনের পর এটি ওয়েবসাইটে প্রকাশিত হবে।',
  });
});

apiRouter.post('/contact', rateLimit(10, 60_000), (req, res) => {
  const parsed = contactInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'অনুগ্রহ করে সঠিক তথ্য দিন' });
    return;
  }
  const { name, phone, subject, message } = parsed.data;
  const id = uid('msg');
  db.prepare('INSERT INTO contact_messages (id, name, phone, subject, message) VALUES (?, ?, ?, ?, ?)').run(
    id,
    name.trim(),
    phone.trim(),
    subject.trim(),
    message.trim()
  );
  db.prepare(
    `INSERT INTO admin_notifications (id, title_bn, message_bn, type, reference_id, is_read)
     VALUES (?, ?, ?, 'system', ?, 0)`
  ).run(uid('anot'), 'নতুন যোগাযোগ বার্তা', `${name} (${phone}) যোগাযোগ ফর্মে একটি বার্তা পাঠিয়েছেন।`, id);

  res.status(201).json({ message_bn: 'আপনার বার্তা সফলভাবে পাঠানো হয়েছে। আমাদের টিম শীঘ্রই যোগাযোগ করবে।' });
});

// Public Calendar Availability (strictly no PII)
apiRouter.get('/availability', rateLimit(120, 60_000), (req, res) => {
  if (typeof req.query.month === 'string' && req.query.month && !isValidISODate(`${req.query.month}-01`)) {
    res.status(400).json({ error: 'মাসের ফরম্যাট সঠিক নয় (YYYY-MM)' });
    return;
  }
  const month = typeof req.query.month === 'string' && /^\d{4}-\d{2}$/.test(req.query.month)
    ? req.query.month
    : getTodayISO().slice(0, 7);
  const serviceId = typeof req.query.serviceId === 'string' && req.query.serviceId ? req.query.serviceId : null;

  const [y, m] = month.split('-').map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const today = getTodayISO();

  let dailyCapacity = 2;
  if (serviceId) {
    const srv = db.prepare('SELECT daily_capacity FROM services WHERE id = ?').get(serviceId) as
      | { daily_capacity: number }
      | undefined;
    if (srv) dailyCapacity = srv.daily_capacity;
  } else {
    const agg = db.prepare('SELECT COALESCE(SUM(daily_capacity), 4) as cap FROM services WHERE is_active = 1').get() as {
      cap: number;
    };
    dailyCapacity = Math.min(6, agg.cap || 4);
  }

  const blocks = db
    .prepare(
      `SELECT block_date, is_full_day, start_time, end_time, service_id
       FROM availability
       WHERE block_date LIKE ? AND (service_id IS NULL ${serviceId ? 'OR service_id = ?' : ''})`
    )
    .all(...(serviceId ? [`${month}-%`, serviceId] : [`${month}-%`])) as Array<{
    block_date: string;
    is_full_day: number;
    start_time: string | null;
    end_time: string | null;
    service_id: string | null;
  }>;

  const monthStart = `${month}-01`;
  const monthEnd = `${month}-${String(daysInMonth).padStart(2, '0')}`;
  const spanningBookings = db
    .prepare(
      `SELECT event_date, COALESCE(end_date, event_date) as end_date
       FROM bookings
       WHERE event_date <= ? AND COALESCE(end_date, event_date) >= ? AND status IN ('pending', 'confirmed')
       ${serviceId ? 'AND service_id = ?' : ''}`
    )
    .all(...(serviceId ? [monthEnd, monthStart, serviceId] : [monthEnd, monthStart])) as Array<{
    event_date: string;
    end_date: string;
  }>;

  const countMap = new Map<string, number>();
  for (const bk of spanningBookings) {
    for (const dStr of expandDateRange(bk.event_date, bk.end_date)) {
      if (dStr.startsWith(`${month}-`)) {
        countMap.set(dStr, (countMap.get(dStr) ?? 0) + 1);
      }
    }
  }

  const days = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${month}-${String(d).padStart(2, '0')}`;
    const isFullDayBlocked = blocks.some((b) => b.block_date === dateStr && b.is_full_day === 1);
    const activeCount = countMap.get(dateStr) ?? 0;
    const status = computeDayAvailabilityStatus({
      dateStr,
      todayStr: today,
      isFullDayBlocked,
      dailyCapacity,
      activeBookingsCount: activeCount,
    });
    days.push({
      date: dateStr,
      status,
      remaining_slots: status === 'unavailable' ? 0 : Math.max(0, dailyCapacity - activeCount),
    });
  }

  res.json({ month, serviceId, days });
});

apiRouter.post('/availability/check', rateLimit(60, 60_000), (req, res) => {
  const schema = z.object({
    service_id: z.string().min(1).max(100),
    event_date: isoDateField('সঠিক তারিখ দিন'),
    end_date: isoDateField('সঠিক তারিখ দিন').optional(),
    start_time: hhmmField('সঠিক সময় দিন'),
    end_time: hhmmField('সঠিক সময় দিন'),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ available: false, reason_bn: 'সঠিক তারিখ ও সময় নির্বাচন করুন' });
    return;
  }
  if (parsed.data.start_time >= parsed.data.end_time) {
    res.status(400).json({ available: false, reason_bn: 'শেষ হওয়ার সময় শুরুর সময়ের চেয়ে পরে হতে হবে' });
    return;
  }
  if (parsed.data.end_date && parsed.data.end_date < parsed.data.event_date) {
    res.status(400).json({ available: false, reason_bn: 'শেষ তারিখ অবশ্যই শুরুর তারিখের সমান বা তার পরে হতে হবে' });
    return;
  }
  const result = checkDateTimeAvailability({
    serviceId: parsed.data.service_id,
    eventDate: parsed.data.event_date,
    endDate: parsed.data.end_date,
    startTime: parsed.data.start_time,
    endTime: parsed.data.end_time,
  });
  res.json(result);
});

// Atomic Customer Booking Submission
apiRouter.post('/bookings', rateLimit(15, 60_000), async (req, res) => {
  const parsed = bookingInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'বুকিং তথ্য সঠিক নয়' });
    return;
  }
  const input = parsed.data;
  const effectiveEndDate = input.end_date && input.end_date >= input.event_date ? input.end_date : input.event_date;
  const bookingId = uid('bk');
  let bookingCode = '';
  
  try {
    db.exec('BEGIN IMMEDIATE');
    bookingCode = generateUniqueCode('MDS', 'bookings', 'booking_code');

    const avail = checkDateTimeAvailability({
      serviceId: input.service_id,
      eventDate: input.event_date,
      endDate: effectiveEndDate,
      startTime: input.start_time,
      endTime: input.end_time,
    });

    if (!avail.available) {
      db.exec('ROLLBACK');
      res.status(409).json({ error: avail.reason_bn });
      return;
    }

    const serviceRow = db
      .prepare(
        `SELECT s.id, s.title_bn, s.starting_price, c.name_bn as category_name_bn
         FROM services s JOIN service_categories c ON c.id = s.category_id
         WHERE s.id = ? AND s.is_active = 1`
      )
      .get(input.service_id) as
      | { id: string; title_bn: string; starting_price: number; category_name_bn: string }
      | undefined;

    if (!serviceRow) {
      db.exec('ROLLBACK');
      res.status(404).json({ error: 'সার্ভিস পাওয়া যায়নি' });
      return;
    }

    let estimatedTotal = serviceRow.starting_price;
    let packageNameBn = 'কাস্টম প্যাকেজ';
    let validPackageId: string | null = null;
    if (input.package_id) {
      const pkg = db
        .prepare('SELECT id, name_bn, price FROM service_packages WHERE id = ? AND service_id = ? AND is_active = 1')
        .get(input.package_id, input.service_id) as { id: string; name_bn: string; price: number } | undefined;
      if (pkg) {
        validPackageId = pkg.id;
        estimatedTotal = pkg.price;
        packageNameBn = pkg.name_bn;
      }
    }

    const resolvedCustomItems: Array<{
      id: string;
      product_id: string;
      product_name_bn: string;
      unit_bn: string;
      unit_price: number;
      quantity: number;
      line_total: number;
    }> = [];

    if (!validPackageId && input.custom_items && input.custom_items.length > 0) {
      packageNameBn = 'কাস্টম / স্ট্যান্ডার্ড প্যাকেজ';
      const selectProd = db.prepare(
        'SELECT id, name_bn, unit_bn, unit_price FROM custom_products WHERE id = ? AND is_active = 1'
      );
      const aggregated = new Map<string, number>();
      for (const item of input.custom_items) {
        if (item.quantity > 0) {
          aggregated.set(item.product_id, (aggregated.get(item.product_id) ?? 0) + item.quantity);
        }
      }
      let customSum = 0;
      for (const [productId, quantity] of aggregated.entries()) {
        const prod = selectProd.get(productId) as
          | { id: string; name_bn: string; unit_bn: string; unit_price: number }
          | undefined;
        if (!prod) {
          db.exec('ROLLBACK');
          res.status(400).json({ error: 'নির্বাচিত কাস্টম প্রোডাক্টগুলোর মধ্যে একটি বর্তমানে উপলব্ধ নয়' });
          return;
        }
        const unitPrice = Math.max(0, Number(prod.unit_price) || 0);
        const lineTotal = unitPrice * quantity;
        customSum += lineTotal;
        resolvedCustomItems.push({
          id: uid('bci'),
          product_id: prod.id,
          product_name_bn: prod.name_bn,
          unit_bn: prod.unit_bn,
          unit_price: unitPrice,
          quantity,
          line_total: lineTotal,
        });
      }
      if (resolvedCustomItems.length > 0) {
        estimatedTotal = customSum;
      }
    }

    // Upsert customer by phone
    const cleanPhone = input.customer_phone.replace(/^\+?88/, '');
    let existingCustomer = db.prepare('SELECT id FROM customers WHERE phone = ? LIMIT 1').get(cleanPhone) as
      | { id: string }
      | undefined;
    let customerId = existingCustomer?.id;
    if (!customerId) {
      customerId = uid('cust');
      db.prepare(
        'INSERT INTO customers (id, full_name, phone, whatsapp, email, address) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(
        customerId,
        input.customer_name.trim(),
        cleanPhone,
        input.customer_whatsapp.replace(/^\+?88/, ''),
        input.customer_email || '',
        input.venue.trim()
      );
    } else {
      // শুধু ফোন নম্বর জানা থাকলেই অন্য কেউ বিদ্যমান কাস্টমারের নাম বদলাতে পারবে না;
      // কেবল ফাঁকা তথ্য পূরণ করা হয় (নাম/হোয়াটসঅ্যাপ অ্যাডমিন সম্পাদনা করতে পারেন)
      db.prepare(
        "UPDATE customers SET whatsapp = COALESCE(NULLIF(whatsapp, ''), ?), email = COALESCE(NULLIF(email, ''), ?), updated_at = datetime('now') WHERE id = ?"
      ).run(input.customer_whatsapp.replace(/^\+?88/, ''), input.customer_email || '', customerId);
    }

    db.prepare(
      `INSERT INTO bookings (
        id, booking_code, customer_id, service_id, package_id, event_date, end_date,
        start_time, end_time, event_type, venue, guest_count, additional_notes,
        estimated_total, status
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
    ).run(
      bookingId,
      bookingCode,
      customerId,
      input.service_id,
      validPackageId,
      input.event_date,
      effectiveEndDate,
      input.start_time,
      input.end_time,
      input.event_type.trim(),
      input.venue.trim(),
      input.guest_count,
      input.additional_notes || '',
      estimatedTotal
    );

    if (resolvedCustomItems.length > 0) {
      const insertCustom = db.prepare(
        `INSERT INTO booking_custom_items (
          id, booking_id, product_id, product_name_bn, unit_bn, unit_price, quantity, line_total
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const ci of resolvedCustomItems) {
        insertCustom.run(
          ci.id,
          bookingId,
          ci.product_id,
          ci.product_name_bn,
          ci.unit_bn,
          ci.unit_price,
          ci.quantity,
          ci.line_total
        );
      }
    }

    db.prepare(
      `INSERT INTO booking_status_history (id, booking_id, old_status, new_status, changed_by, note_bn)
       VALUES (?, ?, NULL, 'pending', 'customer', ?)`
    ).run(uid('hist'), bookingId, 'অনলাইনে নতুন বুকিং আবেদন জমা হয়েছে (অপেক্ষমাণ)');

    const eventDateRangeBn = formatBengaliDateRange(input.event_date, effectiveEndDate);
    db.prepare(
      `INSERT INTO admin_notifications (id, title_bn, message_bn, type, reference_id, is_read)
       VALUES (?, ?, ?, 'booking', ?, 0)`
    ).run(
      uid('anot'),
      `নতুন বুকিং আবেদন (${bookingCode})`,
      `${input.customer_name} (${eventDateRangeBn}) তারিখের জন্য ${serviceRow.title_bn} বুকিং করেছেন।`,
      bookingId
    );

    db.exec('COMMIT');

    // Dispatch notification outside transaction
    safeDispatch({
      bookingId,
      recipientPhone: cleanPhone,
      recipientEmail: input.customer_email || undefined,
      eventKey: 'booking_submitted',
      vars: {
        customer_name: input.customer_name,
        booking_code: bookingCode,
        service_title: serviceRow.title_bn,
        event_date: eventDateRangeBn,
        venue: input.venue,
      },
      idempotencySeed: `${bookingId}:pending`,
    });

    res.status(201).json({
      booking: {
        id: bookingId,
        booking_code: bookingCode,
        status: 'pending',
        customer_name: input.customer_name,
        customer_phone: cleanPhone,
        service_title_bn: serviceRow.title_bn,
        category_name_bn: serviceRow.category_name_bn,
        package_name_bn: packageNameBn,
        event_date: input.event_date,
        end_date: effectiveEndDate,
        start_time: input.start_time,
        end_time: input.end_time,
        venue: input.venue,
        guest_count: input.guest_count,
        estimated_total: estimatedTotal,
        custom_items: resolvedCustomItems.map((ci) => ({ ...ci, booking_id: bookingId })),
      },
    });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore if already rolled back
    }
    res.status(500).json({ error: 'বুকিং সংরক্ষণ করতে সমস্যা হয়েছে, অনুগ্রহ করে পুনরায় চেষ্টা করুন' });
  }
});

// Public Booking Status Lookup (requires both bookingCode AND phone)
apiRouter.get(
  '/bookings/lookup',
  rateLimit(8, 60_000, 'lookup-min'),
  rateLimit(40, 60 * 60_000, 'lookup-hour'),
  (req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const code = typeof req.query.bookingCode === 'string' ? req.query.bookingCode.trim().toUpperCase() : '';
  const phone = typeof req.query.phone === 'string' ? req.query.phone.trim().replace(/^\+?88/, '') : '';
  if (!code || !phone) {
    res.status(400).json({ error: 'বুকিং আইডি এবং মোবাইল নম্বর উভয়ই প্রদান করুন' });
    return;
  }

  const row = db
    .prepare(
      `SELECT b.id, b.booking_code, b.event_date, COALESCE(b.end_date, b.event_date) as end_date,
              b.start_time, b.end_time, b.event_type, b.venue,
              b.guest_count, b.estimated_total, b.status, b.created_at,
              c.full_name as customer_name, c.phone as customer_phone,
              s.title_bn as service_title_bn,
              COALESCE(p.name_bn, 'কাস্টম / স্ট্যান্ডার্ড প্যাকেজ') as package_name_bn
       FROM bookings b
       JOIN customers c ON c.id = b.customer_id
       JOIN services s ON s.id = b.service_id
       LEFT JOIN service_packages p ON p.id = b.package_id
       WHERE UPPER(b.booking_code) = ? AND c.phone = ?
       LIMIT 1`
    )
    .get(code, phone) as Record<string, unknown> | undefined;

  if (!row) {
    res.status(404).json({ error: 'প্রদত্ত বুকিং আইডি ও মোবাইল নম্বরের সাথে কোনো বুকিং পাওয়া যায়নি' });
    return;
  }

  const customItems = db
    .prepare('SELECT id, booking_id, product_id, product_name_bn, unit_bn, unit_price, quantity, line_total FROM booking_custom_items WHERE booking_id = ?')
    .all(String(row.id));

  res.json({ ...row, custom_items: customItems });
  }
);


// ==========================================
// ADMIN AUTH ROUTES
// ==========================================

apiRouter.get('/admin/auth/status', rateLimit(60, 60_000), (_req, res) => {
  res.setHeader('Cache-Control', 'no-store');
  res.json(getAuthStatus());
});

apiRouter.post('/admin/auth/setup', rateLimit(5, 15 * 60_000), (req, res) => {
  const schema = z.object({
    email: z.string().trim().email('সঠিক ইমেইল দিন').max(200),
    full_name: z.string().trim().min(2, 'পূর্ণ নাম লিখুন').max(120),
    password: z.string().max(200),
    setup_key: z.string().min(1, 'সেটআপ কোড দিন').max(100),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'তথ্য সঠিক নয়' });
    return;
  }
  const weak = validatePasswordStrength(parsed.data.password);
  if (weak) {
    res.status(400).json({ error: weak });
    return;
  }
  try {
    const result = setupFirstAdmin(parsed.data.email, parsed.data.full_name, parsed.data.password, parsed.data.setup_key);
    setSessionCookie(req, res, result.token);
    res.status(201).json(result);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'সেটআপ সম্পন্ন করা যায়নি' });
  }
});

apiRouter.post('/admin/auth/login', rateLimit(20, 60_000), (req, res) => {
  const schema = z.object({
    email: z.string().max(200).optional().default('admin@mahmuddecorator.com'),
    password: z.string().min(1, 'পাসওয়ার্ড দিন').max(200),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'লগইন তথ্য দিন' });
    return;
  }
  const { email, password } = parsed.data;
  if (isLoginLocked(req.ip, email)) {
    res.setHeader('Retry-After', '900');
    res.status(429).json({ error: 'অনেকবার ভুল চেষ্টা করা হয়েছে। নিরাপত্তার জন্য ১৫ মিনিট পর আবার চেষ্টা করুন' });
    return;
  }
  const result = authenticateAdmin(email, password);
  if (!result) {
    recordLoginFailure(req.ip, email);
    res.status(401).json({ error: 'ইমেইল অথবা পাসওয়ার্ড সঠিক নয়' });
    return;
  }
  clearLoginFailures(req.ip, email);
  setSessionCookie(req, res, result.token);
  res.json(result);
});

// পেজ রিফ্রেশের পরে HttpOnly কুকি থেকে সেশন পুনরুদ্ধার (শুধু GET; অন্য সাইট রেসপন্স পড়তে পারে না)
apiRouter.get('/admin/auth/session', requireAdmin, (req: AuthedRequest, res) => {
  res.setHeader('Cache-Control', 'no-store');
  const { adminId, email, fullName, role } = req.admin!;
  res.json({ token: signSessionToken({ adminId, email, fullName, role }), admin: { adminId, email, fullName, role } });
});

apiRouter.post('/admin/auth/logout', (req, res) => {
  clearSessionCookie(req, res);
  res.json({ ok: true });
});

apiRouter.get('/admin/auth/me', requireAdmin, (req: AuthedRequest, res) => {
  res.json({ admin: req.admin });
});

// ==========================================
// PROTECTED ADMIN ROUTES
// ==========================================

apiRouter.use('/admin', requireAdmin);

apiRouter.get('/admin/dashboard', (req, res) => {
  const range = typeof req.query.range === 'string' ? req.query.range : '30d';
  const today = getTodayISO();
  const now = new Date();

  let fromDate = '2000-01-01';
  let toDate = '2099-12-31';
  if (range === 'today') {
    fromDate = today;
    toDate = today;
  } else if (range === '7d') {
    fromDate = getTodayISO(new Date(now.getTime() - 7 * 86400000));
    toDate = getTodayISO(new Date(now.getTime() + 60 * 86400000));
  } else if (range === '30d') {
    fromDate = getTodayISO(new Date(now.getTime() - 30 * 86400000));
    toDate = getTodayISO(new Date(now.getTime() + 90 * 86400000));
  } else if (range === 'this_month') {
    fromDate = `${today.slice(0, 7)}-01`;
    toDate = `${today.slice(0, 7)}-31`;
  } else if (range === 'last_month') {
    const [ty, tm] = today.split('-').map(Number);
    const ym = tm === 1 ? `${ty - 1}-12` : `${ty}-${String(tm - 1).padStart(2, '0')}`;
    fromDate = `${ym}-01`;
    toDate = `${ym}-31`;
  } else if (range === 'custom') {
    if (typeof req.query.from === 'string' && isValidISODate(req.query.from)) fromDate = req.query.from;
    if (typeof req.query.to === 'string' && isValidISODate(req.query.to)) toDate = req.query.to;
  }

  const bookingStats = db
    .prepare(
      `SELECT
        COUNT(*) as total,
        SUM(CASE WHEN date(created_at) >= date('now', '-7 days') THEN 1 ELSE 0 END) as new_bookings,
        SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END) as pending,
        SUM(CASE WHEN status = 'confirmed' THEN 1 ELSE 0 END) as confirmed,
        SUM(CASE WHEN status = 'cancelled' OR status = 'rejected' THEN 1 ELSE 0 END) as cancelled,
        SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END) as completed
       FROM bookings
       WHERE event_date BETWEEN ? AND ?`
    )
    .get(fromDate, toDate) as Record<string, number>;

  const totalCustomers = (db.prepare('SELECT COUNT(*) as c FROM customers').get() as { c: number }).c;
  const totalServices = (db.prepare('SELECT COUNT(*) as c FROM services WHERE is_active = 1').get() as { c: number }).c;
  const totalReviews = (db.prepare('SELECT COUNT(*) as c FROM reviews').get() as { c: number }).c;

  // Real recorded revenue from payments table (never pending booking values!)
  const revenueAgg = db
    .prepare(
      `SELECT
        COALESCE(SUM(CASE WHEN payment_type != 'refund' THEN amount ELSE -amount END), 0) as total_revenue
       FROM payments`
    )
    .get() as { total_revenue: number };

  const dueAgg = db.prepare('SELECT COALESCE(SUM(due_amount), 0) as total_due FROM invoices').get() as {
    total_due: number;
  };

  // Monthly trends
  const monthlyTrends = db
    .prepare(
      `SELECT substr(event_date, 1, 7) as month,
              COUNT(*) as total_bookings,
              SUM(CASE WHEN status = 'confirmed' OR status = 'completed' THEN 1 ELSE 0 END) as confirmed_bookings
       FROM bookings
       GROUP BY substr(event_date, 1, 7)
       ORDER BY month ASC`
    )
    .all();

  const monthlyRevenue = db
    .prepare(
      `SELECT substr(paid_at, 1, 7) as month,
              COALESCE(SUM(CASE WHEN payment_type != 'refund' THEN amount ELSE -amount END), 0) as revenue
       FROM payments
       GROUP BY substr(paid_at, 1, 7)
       ORDER BY month ASC`
    )
    .all();

  const statusDistribution = db
    .prepare('SELECT status, COUNT(*) as count FROM bookings GROUP BY status')
    .all();

  const popularServices = db
    .prepare(
      `SELECT s.title_bn as name, COUNT(b.id) as bookings
       FROM services s
       LEFT JOIN bookings b ON b.service_id = s.id
       GROUP BY s.id
       ORDER BY bookings DESC
       LIMIT 6`
    )
    .all();

  const categoryPerformance = db
    .prepare(
      `SELECT c.name_bn as category, COUNT(b.id) as bookings, COALESCE(SUM(CASE WHEN b.status IN ('confirmed','completed') THEN b.estimated_total ELSE 0 END), 0) as value
       FROM service_categories c
       LEFT JOIN services s ON s.category_id = c.id
       LEFT JOIN bookings b ON b.service_id = s.id
       GROUP BY c.id
       ORDER BY bookings DESC`
    )
    .all();

  const customerGrowth = db
    .prepare(
      `SELECT substr(created_at, 1, 7) as month, COUNT(*) as customers
       FROM customers
       GROUP BY substr(created_at, 1, 7)
       ORDER BY month ASC`
    )
    .all();

  const recentBookings = db
    .prepare(
      `SELECT b.id, b.booking_code, b.event_date, b.status, b.estimated_total, b.created_at,
              c.full_name as customer_name, s.title_bn as service_title_bn
       FROM bookings b
       JOIN customers c ON c.id = b.customer_id
       JOIN services s ON s.id = b.service_id
       ORDER BY b.created_at DESC
       LIMIT 5`
    )
    .all();

  const recentPayments = db
    .prepare(
      `SELECT p.id, p.amount, p.payment_method, p.payment_type, p.paid_at, c.full_name as customer_name, i.invoice_number
       FROM payments p
       JOIN invoices i ON i.id = p.invoice_id
       JOIN bookings b ON b.id = p.booking_id
       JOIN customers c ON c.id = b.customer_id
       ORDER BY p.paid_at DESC
       LIMIT 5`
    )
    .all();

  const recentAudit = db
    .prepare('SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT 8')
    .all();

  res.json({
    kpis: {
      total_bookings: bookingStats.total ?? 0,
      new_bookings: bookingStats.new_bookings ?? 0,
      pending_bookings: bookingStats.pending ?? 0,
      confirmed_bookings: bookingStats.confirmed ?? 0,
      cancelled_bookings: bookingStats.cancelled ?? 0,
      completed_bookings: bookingStats.completed ?? 0,
      total_customers: totalCustomers,
      total_services: totalServices,
      total_reviews: totalReviews,
      total_revenue: revenueAgg.total_revenue ?? 0,
      total_due: dueAgg.total_due ?? 0,
    },
    charts: {
      monthlyTrends,
      monthlyRevenue,
      statusDistribution,
      popularServices,
      categoryPerformance,
      customerGrowth,
    },
    recentActivity: {
      bookings: recentBookings,
      payments: recentPayments,
      audits: recentAudit,
    },
  });
});

// Admin Bookings
apiRouter.get('/admin/bookings', (req, res) => {
  const status = typeof req.query.status === 'string' ? req.query.status : '';
  const serviceId = typeof req.query.serviceId === 'string' ? req.query.serviceId : '';
  const search = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';

  const rows = db
    .prepare(
      `SELECT b.*,
              c.full_name as customer_name, c.phone as customer_phone, c.whatsapp as customer_whatsapp, c.email as customer_email,
              s.title_bn as service_title_bn, sc.id as category_id, sc.name_bn as category_name_bn,
              COALESCE(p.name_bn, 'কাস্টম প্যাকেজ') as package_name_bn
       FROM bookings b
       JOIN customers c ON c.id = b.customer_id
       JOIN services s ON s.id = b.service_id
       JOIN service_categories sc ON sc.id = s.category_id
       LEFT JOIN service_packages p ON p.id = b.package_id
       ORDER BY b.event_date DESC, b.created_at DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const filtered = rows.filter((r) => {
    if (status && status !== 'all' && r.status !== status) return false;
    if (serviceId && serviceId !== 'all' && r.service_id !== serviceId) return false;
    if (search) {
      const hay = `${r.booking_code} ${r.customer_name} ${r.customer_phone} ${r.venue} ${r.service_title_bn}`.toLowerCase();
      if (!hay.includes(search)) return false;
    }
    return true;
  });

  res.json(filtered);
});

apiRouter.get('/admin/bookings/:id', (req, res) => {
  const booking = db
    .prepare(
      `SELECT b.*,
              c.full_name as customer_name, c.phone as customer_phone, c.whatsapp as customer_whatsapp, c.email as customer_email, c.address as customer_address,
              s.title_bn as service_title_bn, sc.id as category_id, sc.name_bn as category_name_bn,
              COALESCE(p.name_bn, 'কাস্টম প্যাকেজ') as package_name_bn
       FROM bookings b
       JOIN customers c ON c.id = b.customer_id
       JOIN services s ON s.id = b.service_id
       JOIN service_categories sc ON sc.id = s.category_id
       LEFT JOIN service_packages p ON p.id = b.package_id
       WHERE b.id = ?`
    )
    .get(req.params.id);

  if (!booking) {
    res.status(404).json({ error: 'বুকিং পাওয়া যায়নি' });
    return;
  }

  const history = db
    .prepare('SELECT * FROM booking_status_history WHERE booking_id = ? ORDER BY created_at DESC')
    .all(req.params.id);
  const invoice = db.prepare('SELECT * FROM invoices WHERE booking_id = ?').get(req.params.id) ?? null;
  const equipment = db
    .prepare(
      `SELECT se.equipment_id, se.quantity_required, e.name_bn, e.total_quantity
       FROM service_equipment se JOIN equipment e ON e.id = se.equipment_id
       WHERE se.service_id = ?`
    )
    .all((booking as { service_id: string }).service_id);
  const custom_items = db
    .prepare('SELECT * FROM booking_custom_items WHERE booking_id = ? ORDER BY rowid ASC')
    .all(req.params.id);

  res.json({ booking, history, invoice, equipment, custom_items });
});

apiRouter.patch('/admin/bookings/:id', async (req: AuthedRequest, res) => {
  const schema = z.object({
    status: z.enum(['pending', 'confirmed', 'cancelled', 'rejected', 'completed']).optional(),
    event_date: isoDateField('সঠিক তারিখ দিন').optional(),
    end_date: isoDateField('সঠিক তারিখ দিন').optional(),
    start_time: hhmmField('সঠিক সময় দিন').optional(),
    end_time: hhmmField('সঠিক সময় দিন').optional(),
    venue: z.string().trim().min(2).max(300).optional(),
    guest_count: z.coerce.number().int().min(1).max(20000).optional(),
    estimated_total: z.coerce.number().min(0).max(1_000_000_000).optional(),
    internal_notes: z.string().max(2000).optional(),
    status_note_bn: z.string().max(500).optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'আপডেট তথ্য সঠিক নয়' });
    return;
  }

  const existing = db
    .prepare(
      `SELECT b.*, c.full_name as customer_name, c.phone as customer_phone, c.email as customer_email, s.title_bn as service_title_bn
       FROM bookings b
       JOIN customers c ON c.id = b.customer_id
       JOIN services s ON s.id = b.service_id
       WHERE b.id = ?`
    )
    .get(req.params.id) as Record<string, unknown> | undefined;

  if (!existing) {
    res.status(404).json({ error: 'বুকিং পাওয়া যায়নি' });
    return;
  }

  const data = parsed.data;
  const newDate = data.event_date ?? String(existing.event_date);
  const newEndDate = data.end_date ?? (existing.end_date ? String(existing.end_date) : newDate);
  const effectiveEndDate = newEndDate >= newDate ? newEndDate : newDate;
  const newStart = data.start_time ?? String(existing.start_time);
  const newEnd = data.end_time ?? String(existing.end_time);
  const newStatus = data.status ?? (existing.status as string);

  if (data.end_date && data.end_date < newDate) {
    res.status(400).json({ error: 'শেষ তারিখ অবশ্যই শুরুর তারিখের সমান বা তার পরে হতে হবে' });
    return;
  }
  if (newStart >= newEnd) {
    res.status(400).json({ error: 'শেষ হওয়ার সময় শুরুর সময়ের চেয়ে পরে হতে হবে' });
    return;
  }

  try {
    db.exec('BEGIN IMMEDIATE');

    // Availability is re-checked only when confirming or when the schedule changes.
    // (Previously editing just the notes of a confirmed past booking returned a 409.)
    const scheduleChanged =
      newDate !== String(existing.event_date) ||
      effectiveEndDate !== String(existing.end_date || existing.event_date) ||
      newStart !== String(existing.start_time) ||
      newEnd !== String(existing.end_time);
    const statusChanged = newStatus !== existing.status;
    const needsAvailabilityCheck =
      (newStatus === 'confirmed' && (statusChanged || scheduleChanged)) || (newStatus === 'pending' && scheduleChanged);

    if (needsAvailabilityCheck) {
      const avail = checkDateTimeAvailability({
        serviceId: String(existing.service_id),
        eventDate: newDate,
        endDate: effectiveEndDate,
        startTime: newStart,
        endTime: newEnd,
        excludeBookingId: String(existing.id),
      });
      if (!avail.available) {
        db.exec('ROLLBACK');
        res.status(409).json({ error: avail.reason_bn });
        return;
      }
    }

    if (newStatus === 'confirmed' && (statusChanged || scheduleChanged)) {

      // Refresh equipment reservations for this booking
      db.prepare('DELETE FROM equipment_bookings WHERE booking_id = ?').run(String(existing.id));
      const reqs = db
        .prepare('SELECT equipment_id, quantity_required FROM service_equipment WHERE service_id = ?')
        .all(String(existing.service_id)) as Array<{ equipment_id: string; quantity_required: number }>;
      const insEq = db.prepare(
        `INSERT INTO equipment_bookings (id, booking_id, equipment_id, quantity_reserved, event_date, end_date, start_time, end_time)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      );
      for (const r of reqs) {
        insEq.run(uid('eb'), String(existing.id), r.equipment_id, r.quantity_required, newDate, effectiveEndDate, newStart, newEnd);
      }
    } else if (newStatus === 'cancelled' || newStatus === 'rejected' || newStatus === 'pending') {
      // Moving back to pending must also release the equipment (it used to stay reserved)
      db.prepare('DELETE FROM equipment_bookings WHERE booking_id = ?').run(String(existing.id));
    }

    db.prepare(
      `UPDATE bookings
       SET status = ?, event_date = ?, end_date = ?, start_time = ?, end_time = ?,
           venue = ?, guest_count = ?, estimated_total = ?, internal_notes = ?,
           updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      newStatus,
      newDate,
      effectiveEndDate,
      newStart,
      newEnd,
      String(data.venue ?? existing.venue),
      Number(data.guest_count ?? existing.guest_count),
      Number(data.estimated_total ?? existing.estimated_total),
      String(data.internal_notes ?? existing.internal_notes ?? ''),
      String(existing.id)
    );

    if (newStatus !== existing.status) {
      db.prepare(
        `INSERT INTO booking_status_history (id, booking_id, old_status, new_status, changed_by, note_bn)
         VALUES (?, ?, ?, ?, ?, ?)`
      ).run(
        uid('hist'),
        String(existing.id),
        String(existing.status),
        newStatus,
        req.admin?.email ?? 'admin',
        data.status_note_bn || `স্ট্যাটাস পরিবর্তন করা হয়েছে`
      );
    }

    const formattedRange = formatBengaliDateRange(newDate, effectiveEndDate);
    recordAudit(
      req.admin?.email ?? 'admin',
      `বুকিং (${existing.booking_code}) আপডেট`,
      'bookings',
      String(existing.id),
      `অবস্থা: ${newStatus}, তারিখ: ${formattedRange}`
    );

    db.exec('COMMIT');

    if (newStatus !== existing.status && (newStatus === 'confirmed' || newStatus === 'cancelled' || newStatus === 'rejected')) {
      safeDispatch({
        bookingId: String(existing.id),
        recipientPhone: String(existing.customer_phone),
        recipientEmail: String(existing.customer_email || '') || undefined,
        eventKey: newStatus === 'confirmed' ? 'booking_confirmed' : 'booking_cancelled',
        vars: {
          customer_name: String(existing.customer_name),
          booking_code: String(existing.booking_code),
          service_title: String(existing.service_title_bn),
          event_date: formattedRange,
          venue: String(data.venue ?? existing.venue),
        },
        idempotencySeed: `${existing.id}:${newStatus}`,
      });
    }

    res.json({ ok: true });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({ error: 'বুকিং আপডেট করতে সমস্যা হয়েছে' });
  }
});

// Admin Calendar & Availability Blocks
apiRouter.get('/admin/calendar', (_req, res) => {
  const bookings = db
    .prepare(
      `SELECT b.*, c.full_name as customer_name, c.phone as customer_phone,
              s.title_bn as service_title_bn, sc.name_bn as category_name_bn
       FROM bookings b
       JOIN customers c ON c.id = b.customer_id
       JOIN services s ON s.id = b.service_id
       JOIN service_categories sc ON sc.id = s.category_id
       ORDER BY b.event_date ASC, b.start_time ASC`
    )
    .all();

  const blocks = db
    .prepare(
      `SELECT a.*, s.title_bn as service_title_bn
       FROM availability a
       LEFT JOIN services s ON s.id = a.service_id
       ORDER BY a.block_date ASC`
    )
    .all() as Array<Record<string, unknown>>;

  res.json({
    bookings,
    blocks: blocks.map((b) => ({ ...b, is_full_day: Boolean(b.is_full_day) })),
  });
});

apiRouter.post('/admin/availability', (req: AuthedRequest, res) => {
  const schema = z.object({
    block_date: isoDateField('সঠিক তারিখ দিন'),
    service_id: z.string().max(100).nullable().optional(),
    is_full_day: z.boolean().default(true),
    start_time: hhmmField('সঠিক সময় দিন').nullable().optional(),
    end_time: hhmmField('সঠিক সময় দিন').nullable().optional(),
    reason_bn: z.string().trim().min(2, 'কারণ উল্লেখ করুন').max(300),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'তথ্য সঠিক নয়' });
    return;
  }
  const d = parsed.data;
  const id = uid('avl');
  db.prepare(
    `INSERT INTO availability (id, block_date, start_time, end_time, service_id, is_full_day, reason_bn)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(id, d.block_date, d.is_full_day ? null : d.start_time ?? '09:00', d.is_full_day ? null : d.end_time ?? '23:00', d.service_id || null, d.is_full_day ? 1 : 0, d.reason_bn);

  recordAudit(req.admin?.email ?? 'admin', 'তারিখ/সময় ব্লক যুক্ত করা হয়েছে', 'availability', id, `${d.block_date}: ${d.reason_bn}`);
  res.status(201).json({ id });
});

apiRouter.delete('/admin/availability/:id', (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM availability WHERE id = ?').run(req.params.id);
  recordAudit(req.admin?.email ?? 'admin', 'তারিখ ব্লক অপসারণ', 'availability', req.params.id);
  res.json({ ok: true });
});

// Admin Customers
apiRouter.get('/admin/customers', (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim().toLowerCase() : '';
  const rows = db
    .prepare(
      `SELECT c.*, COUNT(b.id) as total_bookings
       FROM customers c
       LEFT JOIN bookings b ON b.customer_id = c.id
       GROUP BY c.id
       ORDER BY c.created_at DESC`
    )
    .all() as Array<Record<string, unknown>>;

  const filtered = q
    ? rows.filter((r) => `${r.full_name} ${r.phone} ${r.email} ${r.address}`.toLowerCase().includes(q))
    : rows;
  res.json(filtered);
});

apiRouter.get('/admin/customers/:id', (req, res) => {
  const customer = db.prepare('SELECT * FROM customers WHERE id = ?').get(req.params.id);
  if (!customer) {
    res.status(404).json({ error: 'কাস্টমার পাওয়া যায়নি' });
    return;
  }
  const bookings = db
    .prepare(
      `SELECT b.*, s.title_bn as service_title_bn
       FROM bookings b JOIN services s ON s.id = b.service_id
       WHERE b.customer_id = ? ORDER BY b.event_date DESC`
    )
    .all(req.params.id);
  res.json({ customer, bookings });
});

apiRouter.patch('/admin/customers/:id', (req: AuthedRequest, res) => {
  const schema = z.object({
    full_name: z.string().trim().min(2).max(120),
    phone: z.string().trim().regex(bdPhoneRegex, 'সঠিক বাংলাদেশি মোবাইল নম্বর দিন'),
    whatsapp: z.string().trim().regex(bdPhoneRegex, 'সঠিক WhatsApp নম্বর দিন'),
    email: z.union([z.literal(''), z.string().trim().email('সঠিক ইমেইল দিন')]).optional().default(''),
    address: z.string().max(500).optional().default(''),
    internal_notes: z.string().max(2000).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'কাস্টমারের তথ্য সঠিক নয়' });
    return;
  }
  const d = parsed.data;
  d.phone = d.phone.replace(/^\+?88/, '');
  d.whatsapp = d.whatsapp.replace(/^\+?88/, '');
  const dup = db.prepare('SELECT id FROM customers WHERE phone = ? AND id != ?').get(d.phone, req.params.id);
  if (dup) {
    res.status(409).json({ error: 'এই মোবাইল নম্বরটি অন্য একজন কাস্টমারের নামে আছে' });
    return;
  }
  db.prepare(
    `UPDATE customers SET full_name = ?, phone = ?, whatsapp = ?, email = ?, address = ?, internal_notes = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(d.full_name, d.phone, d.whatsapp, d.email, d.address, d.internal_notes, req.params.id);
  recordAudit(req.admin?.email ?? 'admin', 'কাস্টমার তথ্য হালনাগাদ', 'customers', req.params.id, d.full_name);
  res.json({ ok: true });
});

// Admin Services & Secure Image Upload
apiRouter.get('/admin/services', (_req, res) => {
  res.json(hydrateServices(false));
});

apiRouter.post('/admin/services', (req: AuthedRequest, res) => {
  const schema = z.object({
    category_id: z.string().min(1).max(100),
    title_bn: z.string().trim().min(3, 'সার্ভিসের নাম কমপক্ষে ৩ অক্ষরের হতে হবে').max(200),
    short_description_bn: z.string().trim().min(5, 'সংক্ষিপ্ত বিবরণ কমপক্ষে ৫ অক্ষরের হতে হবে').max(300),
    full_description_bn: z.string().trim().min(10, 'বিস্তারিত বিবরণ কমপক্ষে ১০ অক্ষরের হতে হবে').max(5000),
    features_bn: z.array(z.string().trim().max(200)).max(50).default([]),
    starting_price: z.coerce.number().min(0).max(1_000_000_000),
    daily_capacity: z.coerce.number().int().min(1).max(20).default(2),
    is_featured: z.boolean().default(false),
    is_active: z.boolean().default(true),
    image_url: safeImageUrl.optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'সার্ভিস তথ্য সঠিক নয়' });
    return;
  }
  const d = parsed.data;
  if (!db.prepare('SELECT 1 FROM service_categories WHERE id = ?').get(d.category_id)) {
    res.status(400).json({ error: 'নির্বাচিত ক্যাটাগরি পাওয়া যায়নি' });
    return;
  }
  const id = uid('srv');
  const slug = `service-${Date.now()}`;
  db.prepare(
    `INSERT INTO services (id, category_id, slug, title_bn, short_description_bn, full_description_bn, features_json, starting_price, daily_capacity, is_featured, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    id,
    d.category_id,
    slug,
    d.title_bn,
    d.short_description_bn,
    d.full_description_bn,
    JSON.stringify(d.features_bn),
    d.starting_price,
    d.daily_capacity,
    d.is_featured ? 1 : 0,
    d.is_active ? 1 : 0
  );

  if (d.image_url) {
    db.prepare(
      'INSERT INTO service_images (id, service_id, image_url, alt_bn, is_primary, sort_order) VALUES (?, ?, ?, ?, 1, 1)'
    ).run(uid('img'), id, d.image_url, d.title_bn);
  }

  recordAudit(req.admin?.email ?? 'admin', 'নতুন সার্ভিস যুক্ত করা হয়েছে', 'services', id, d.title_bn);
  res.status(201).json({ id, slug });
});

apiRouter.patch('/admin/services/:id', (req: AuthedRequest, res) => {
  const schema = z.object({
    category_id: z.string().max(100).optional(),
    title_bn: z.string().trim().min(3, 'সার্ভিসের নাম কমপক্ষে ৩ অক্ষরের হতে হবে').max(200).optional(),
    short_description_bn: z.string().trim().min(5, 'সংক্ষিপ্ত বিবরণ কমপক্ষে ৫ অক্ষরের হতে হবে').max(300).optional(),
    full_description_bn: z.string().trim().min(10, 'বিস্তারিত বিবরণ কমপক্ষে ১০ অক্ষরের হতে হবে').max(5000).optional(),
    features_bn: z.array(z.string().trim().max(200)).max(50).optional(),
    starting_price: z.coerce.number().min(0).max(1_000_000_000).optional(),
    daily_capacity: z.coerce.number().int().min(1).max(20).optional(),
    is_featured: z.boolean().optional(),
    is_active: z.boolean().optional(),
    image_url: safeImageUrl.optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'সার্ভিস আপডেট তথ্য সঠিক নয়' });
    return;
  }
  const existing = db.prepare('SELECT * FROM services WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'সার্ভিস পাওয়া যায়নি' });
    return;
  }
  const d = parsed.data;
  if (d.category_id && !db.prepare('SELECT 1 FROM service_categories WHERE id = ?').get(d.category_id)) {
    res.status(400).json({ error: 'নির্বাচিত ক্যাটাগরি পাওয়া যায়নি' });
    return;
  }
  db.prepare(
    `UPDATE services
     SET category_id = ?, title_bn = ?, short_description_bn = ?, full_description_bn = ?,
         features_json = ?, starting_price = ?, daily_capacity = ?, is_featured = ?, is_active = ?,
         updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    String(d.category_id ?? existing.category_id),
    String(d.title_bn ?? existing.title_bn),
    String(d.short_description_bn ?? existing.short_description_bn),
    String(d.full_description_bn ?? existing.full_description_bn),
    d.features_bn ? JSON.stringify(d.features_bn) : String(existing.features_json ?? '[]'),
    Number(d.starting_price ?? existing.starting_price),
    Number(d.daily_capacity ?? existing.daily_capacity),
    d.is_featured !== undefined ? (d.is_featured ? 1 : 0) : Number(existing.is_featured ?? 0),
    d.is_active !== undefined ? (d.is_active ? 1 : 0) : Number(existing.is_active ?? 1),
    req.params.id
  );

  if (d.image_url) {
    db.prepare('UPDATE service_images SET is_primary = 0 WHERE service_id = ?').run(req.params.id);
    db.prepare(
      'INSERT INTO service_images (id, service_id, image_url, alt_bn, is_primary, sort_order) VALUES (?, ?, ?, ?, 1, 0)'
    ).run(uid('img'), req.params.id, d.image_url, String(d.title_bn ?? existing.title_bn));
  }

  recordAudit(req.admin?.email ?? 'admin', 'সার্ভিস হালনাগাদ', 'services', req.params.id, String(d.title_bn ?? existing.title_bn));
  res.json({ ok: true });
});

apiRouter.delete('/admin/services/:id', (req: AuthedRequest, res) => {
  const target = db.prepare('SELECT title_bn FROM services WHERE id = ?').get(req.params.id) as { title_bn: string } | undefined;
  if (!target) {
    res.status(404).json({ error: 'সার্ভিসটি আগেই মুছে ফেলা হয়েছে বা পাওয়া যায়নি' });
    return;
  }
  const hasBookings = db.prepare('SELECT COUNT(*) as c FROM bookings WHERE service_id = ?').get(req.params.id) as {
    c: number;
  };
  if (hasBookings.c > 0) {
    // Soft deactivate instead of breaking foreign keys
    db.prepare('UPDATE services SET is_active = 0 WHERE id = ?').run(req.params.id);
    recordAudit(req.admin?.email ?? 'admin', 'সার্ভিস নিষ্ক্রিয় করা হয়েছে', 'services', req.params.id, target.title_bn);
    res.json({ ok: true, softDeactivated: true });
    return;
  }
  db.prepare('DELETE FROM services WHERE id = ?').run(req.params.id);
  recordAudit(req.admin?.email ?? 'admin', 'সার্ভিস মুছে ফেলা হয়েছে', 'services', req.params.id, target.title_bn);
  res.json({ ok: true });
});

apiRouter.post('/admin/services/:id/packages', (req: AuthedRequest, res) => {
  const schema = z.object({
    name_bn: z.string().min(2),
    description_bn: z.string().default(''),
    price: z.coerce.number().min(0),
    features_bn: z.array(z.string()).default([]),
    is_popular: z.boolean().default(false),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'প্যাকেজের তথ্য সঠিক নয়' });
    return;
  }
  const d = parsed.data;
  const id = uid('pkg');
  db.prepare(
    'INSERT INTO service_packages (id, service_id, name_bn, description_bn, price, features_json, is_popular) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(id, req.params.id, d.name_bn, d.description_bn, d.price, JSON.stringify(d.features_bn), d.is_popular ? 1 : 0);
  recordAudit(req.admin?.email ?? 'admin', 'নতুন সার্ভিস প্যাকেজ যুক্ত', 'service_packages', id, d.name_bn);
  res.status(201).json({ id });
});

apiRouter.delete('/admin/packages/:id', (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM service_packages WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

// Secure image upload via base64 JSON payload (max 3MB)
apiRouter.post('/admin/upload', (req: AuthedRequest, res) => {
  const schema = z.object({
    filename: z.string().min(1),
    mimeType: z.enum(['image/jpeg', 'image/png', 'image/webp']),
    dataBase64: z.string().min(10),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'শুধুমাত্র JPG, PNG বা WebP ছবি আপলোড করা যাবে' });
    return;
  }
  if (parsed.data.dataBase64.length > 4.2 * 1024 * 1024 || !/^[A-Za-z0-9+/=\s]+$/.test(parsed.data.dataBase64)) {
    res.status(400).json({ error: 'ছবির ফাইল সঠিক নয় অথবা আকার ৩ মেগাবাইটের বেশি' });
    return;
  }
  const buf = Buffer.from(parsed.data.dataBase64, 'base64');
  if (buf.length > 3 * 1024 * 1024) {
    res.status(400).json({ error: 'ছবির আকার সর্বোচ্চ ৩ মেগাবাইট হতে পারবে' });
    return;
  }
  // Magic byte verification
  const isJpeg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isWebp = buf.subarray(0, 4).toString('ascii') === 'RIFF' && buf.subarray(8, 12).toString('ascii') === 'WEBP';
  if (!isJpeg && !isPng && !isWebp) {
    res.status(400).json({ error: 'অবৈধ ছবির ফাইল ফরম্যাট' });
    return;
  }
  const ext = isJpeg ? '.jpg' : isPng ? '.png' : '.webp';
  const safeName = `srv-${Date.now()}-${crypto.randomBytes(4).toString('hex')}${ext}`;
  const targetPath = path.resolve(UPLOADS_DIR, safeName);
  if (!targetPath.startsWith(UPLOADS_DIR + path.sep)) {
    res.status(400).json({ error: 'অবৈধ ফাইল পাথ' });
    return;
  }
  fs.writeFileSync(targetPath, buf);
  res.status(201).json({ url: `/uploads/${safeName}` });
});

// Equipment Inventory
apiRouter.get('/admin/equipment', (_req, res) => {
  const rows = db.prepare('SELECT * FROM equipment ORDER BY category_bn ASC, name_bn ASC').all() as Array<
    Record<string, unknown>
  >;
  const reservations = db
    .prepare(
      `SELECT eb.*, b.booking_code, b.status
       FROM equipment_bookings eb JOIN bookings b ON b.id = eb.booking_id
       WHERE b.status = 'confirmed' AND eb.event_date >= date('now')`
    )
    .all();
  res.json({
    equipment: rows.map((r) => ({ ...r, is_active: Boolean(r.is_active) })),
    reservations,
  });
});

apiRouter.post('/admin/equipment', (req: AuthedRequest, res) => {
  const schema = z.object({
    name_bn: z.string().min(2),
    category_bn: z.string().min(2),
    total_quantity: z.coerce.number().int().min(1),
    unit_price: z.coerce.number().min(0),
    description_bn: z.string().optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'ইকুইপমেন্ট তথ্য সঠিক নয়' });
    return;
  }
  const d = parsed.data;
  const id = uid('eq');
  db.prepare(
    'INSERT INTO equipment (id, name_bn, category_bn, total_quantity, unit_price, description_bn) VALUES (?, ?, ?, ?, ?, ?)'
  ).run(id, d.name_bn, d.category_bn, d.total_quantity, d.unit_price, d.description_bn);
  recordAudit(req.admin?.email ?? 'admin', 'নতুন ইকুইপমেন্ট যুক্ত', 'equipment', id, d.name_bn);
  res.status(201).json({ id });
});

apiRouter.patch('/admin/equipment/:id', (req: AuthedRequest, res) => {
  const schema = z.object({
    name_bn: z.string().min(2).optional(),
    category_bn: z.string().min(2).optional(),
    total_quantity: z.coerce.number().int().min(0).optional(),
    unit_price: z.coerce.number().min(0).optional(),
    description_bn: z.string().optional(),
    is_active: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'আপডেট তথ্য সঠিক নয়' });
    return;
  }
  const existing = db.prepare('SELECT * FROM equipment WHERE id = ?').get(req.params.id) as Record<string, unknown> | undefined;
  if (!existing) {
    res.status(404).json({ error: 'ইকুইপমেন্ট পাওয়া যায়নি' });
    return;
  }
  const d = parsed.data;
  db.prepare(
    `UPDATE equipment SET name_bn = ?, category_bn = ?, total_quantity = ?, unit_price = ?, description_bn = ?, is_active = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(
    String(d.name_bn ?? existing.name_bn),
    String(d.category_bn ?? existing.category_bn),
    Number(d.total_quantity ?? existing.total_quantity),
    Number(d.unit_price ?? existing.unit_price),
    String(d.description_bn ?? existing.description_bn ?? ''),
    d.is_active !== undefined ? (d.is_active ? 1 : 0) : Number(existing.is_active ?? 1),
    req.params.id
  );
  res.json({ ok: true });
});

// Admin Custom Products Management (টেবিল, চেয়ার, স্টেইজ, গেইট, প্লেট, গ্লাস, জগ, পাতিল ইত্যাদি)
apiRouter.get('/admin/products', (_req, res) => {
  const rows = db
    .prepare('SELECT * FROM custom_products ORDER BY sort_order ASC, created_at ASC')
    .all() as Array<Record<string, unknown>>;
  res.json(rows.map((r) => ({ ...r, is_active: Boolean(r.is_active) })));
});

apiRouter.post('/admin/products', (req: AuthedRequest, res) => {
  const schema = z.object({
    name_bn: z.string().trim().min(1, 'প্রোডাক্টের নাম লিখুন').max(120),
    category_bn: z.string().trim().min(1, 'বিভাগ নির্বাচন করুন').max(100),
    unit_bn: z.string().trim().min(1, 'একক লিখুন (যেমন: টি)').max(40).default('টি'),
    unit_price: z.coerce.number().min(0, 'মূল্য শূন্য বা তার বেশি হতে হবে'),
    description_bn: z.string().trim().max(300).optional().default(''),
    sort_order: z.coerce.number().int().min(0).optional().default(0),
    is_active: z.boolean().optional().default(true),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'প্রোডাক্টের তথ্য সঠিক নয়' });
    return;
  }
  const d = parsed.data;
  const id = uid('prod');
  const maxOrder = db.prepare('SELECT COALESCE(MAX(sort_order), 0) as m FROM custom_products').get() as { m: number };
  const sortOrder = d.sort_order > 0 ? d.sort_order : (maxOrder.m ?? 0) + 1;

  db.prepare(
    `INSERT INTO custom_products (id, name_bn, category_bn, unit_bn, unit_price, description_bn, sort_order, is_active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(id, d.name_bn, d.category_bn, d.unit_bn, d.unit_price, d.description_bn, sortOrder, d.is_active ? 1 : 0);

  recordAudit(
    req.admin?.email ?? 'admin',
    'নতুন কাস্টম প্রোডাক্ট যুক্ত করা হয়েছে',
    'custom_products',
    id,
    `${d.name_bn} (${formatBDT(d.unit_price)}/${d.unit_bn})`
  );

  const created = db.prepare('SELECT * FROM custom_products WHERE id = ?').get(id) as Record<string, unknown>;
  res.status(201).json({ ...created, is_active: Boolean(created.is_active) });
});

apiRouter.patch('/admin/products/:id', (req: AuthedRequest, res) => {
  const schema = z.object({
    name_bn: z.string().trim().min(1, 'প্রোডাক্টের নাম লিখুন').max(120).optional(),
    category_bn: z.string().trim().min(1).max(100).optional(),
    unit_bn: z.string().trim().min(1).max(40).optional(),
    unit_price: z.coerce.number().min(0, 'মূল্য শূন্য বা তার বেশি হতে হবে').optional(),
    description_bn: z.string().trim().max(300).optional(),
    sort_order: z.coerce.number().int().min(0).optional(),
    is_active: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'প্রোডাক্ট আপডেট তথ্য সঠিক নয়' });
    return;
  }
  const existing = db.prepare('SELECT * FROM custom_products WHERE id = ?').get(req.params.id) as
    | Record<string, unknown>
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'প্রোডাক্টটি পাওয়া যায়নি' });
    return;
  }
  const d = parsed.data;
  const nextName = d.name_bn ?? String(existing.name_bn);
  const nextCat = d.category_bn ?? String(existing.category_bn);
  const nextUnit = d.unit_bn ?? String(existing.unit_bn);
  const nextPrice = d.unit_price !== undefined ? d.unit_price : Number(existing.unit_price);
  const nextDesc = d.description_bn !== undefined ? d.description_bn : String(existing.description_bn ?? '');
  const nextOrder = d.sort_order !== undefined ? d.sort_order : Number(existing.sort_order ?? 0);
  const nextActive = d.is_active !== undefined ? (d.is_active ? 1 : 0) : Number(existing.is_active ?? 1);

  db.prepare(
    `UPDATE custom_products
     SET name_bn = ?, category_bn = ?, unit_bn = ?, unit_price = ?, description_bn = ?,
         sort_order = ?, is_active = ?, updated_at = datetime('now')
     WHERE id = ?`
  ).run(nextName, nextCat, nextUnit, nextPrice, nextDesc, nextOrder, nextActive, req.params.id);

  recordAudit(
    req.admin?.email ?? 'admin',
    'কাস্টম প্রোডাক্ট হালনাগাদ',
    'custom_products',
    req.params.id,
    `${nextName} (${formatBDT(nextPrice)}/${nextUnit})`
  );

  const updated = db.prepare('SELECT * FROM custom_products WHERE id = ?').get(req.params.id) as Record<string, unknown>;
  res.json({ ...updated, is_active: Boolean(updated.is_active) });
});

apiRouter.delete('/admin/products/:id', (req: AuthedRequest, res) => {
  const existing = db.prepare('SELECT id, name_bn FROM custom_products WHERE id = ?').get(req.params.id) as
    | { id: string; name_bn: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'প্রোডাক্টটি পাওয়া যায়নি' });
    return;
  }
  db.prepare('DELETE FROM custom_products WHERE id = ?').run(req.params.id);
  recordAudit(req.admin?.email ?? 'admin', 'কাস্টম প্রোডাক্ট মুছে ফেলা হয়েছে', 'custom_products', req.params.id, existing.name_bn);
  res.json({ ok: true });
});

// Invoices & Payments
function hydrateInvoices() {
  return db
    .prepare(
      `SELECT i.*,
              b.booking_code, b.event_date, COALESCE(b.end_date, b.event_date) as end_date, b.start_time, b.end_time, b.venue,
              c.full_name as customer_name, c.phone as customer_phone, c.address as customer_address, c.email as customer_email,
              s.title_bn as service_title_bn, COALESCE(p.name_bn, 'কাস্টম প্যাকেজ') as package_name_bn
       FROM invoices i
       JOIN bookings b ON b.id = i.booking_id
       JOIN customers c ON c.id = i.customer_id
       JOIN services s ON s.id = b.service_id
       LEFT JOIN service_packages p ON p.id = b.package_id
       ORDER BY i.issued_at DESC`
    )
    .all()
    .map((row: Record<string, unknown>) => ({
      ...row,
      event_time: `${formatBengaliTime12h(String(row.start_time))} - ${formatBengaliTime12h(String(row.end_time))}`,
    })) as unknown as Array<Invoice & { customer_email?: string }>;
}

apiRouter.get('/admin/invoices', (_req, res) => {
  res.json(hydrateInvoices());
});

apiRouter.post('/admin/invoices', async (req: AuthedRequest, res) => {
  const schema = z.object({
    booking_id: z.string().min(1),
    additional_charges: z.coerce.number().min(0).max(1_000_000_000).default(0),
    discount: z.coerce.number().min(0).max(1_000_000_000).default(0),
    notes_bn: z.string().max(1000).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'ইনভয়েস তথ্য সঠিক নয়' });
    return;
  }

  const booking = db
    .prepare(
      `SELECT b.*, c.full_name as customer_name, c.phone as customer_phone, c.email as customer_email, s.title_bn as service_title_bn
       FROM bookings b
       JOIN customers c ON c.id = b.customer_id
       JOIN services s ON s.id = b.service_id
       WHERE b.id = ?`
    )
    .get(parsed.data.booking_id) as Record<string, unknown> | undefined;

  if (!booking) {
    res.status(404).json({ error: 'বুকিং পাওয়া যায়নি' });
    return;
  }

  const existingInv = db.prepare('SELECT id, invoice_number FROM invoices WHERE booking_id = ?').get(booking.id as string) as
    | { id: string; invoice_number: string }
    | undefined;

  if (existingInv) {
    // Recalculate existing invoice
    const existingPayments = db
      .prepare('SELECT amount, payment_type FROM payments WHERE invoice_id = ?')
      .all(existingInv.id) as Array<{ amount: number; payment_type: 'advance' | 'partial' | 'final' | 'refund' }>;
    const calc = calculateInvoiceTotals({
      servicePrice: Number(booking.estimated_total),
      additionalCharges: parsed.data.additional_charges,
      discount: parsed.data.discount,
      payments: existingPayments,
    });
    db.prepare(
      `UPDATE invoices SET service_price = ?, additional_charges = ?, discount = ?, total_amount = ?,
       paid_amount = ?, due_amount = ?, payment_status = ?, notes_bn = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      Number(booking.estimated_total),
      parsed.data.additional_charges,
      parsed.data.discount,
      calc.totalAmount,
      calc.paidAmount,
      calc.dueAmount,
      calc.paymentStatus,
      parsed.data.notes_bn,
      existingInv.id
    );
    res.json({ id: existingInv.id, invoice_number: existingInv.invoice_number, regenerated: true });
    return;
  }

  const invId = uid('inv');
  const invNo = generateUniqueCode('INV', 'invoices', 'invoice_number');
  const calc = calculateInvoiceTotals({
    servicePrice: Number(booking.estimated_total),
    additionalCharges: parsed.data.additional_charges,
    discount: parsed.data.discount,
    payments: [],
  });

  db.prepare(
    `INSERT INTO invoices (
      id, invoice_number, booking_id, customer_id, service_price, additional_charges,
      discount, total_amount, paid_amount, due_amount, payment_status, notes_bn
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    invId,
    invNo,
    String(booking.id),
    String(booking.customer_id),
    Number(booking.estimated_total),
    parsed.data.additional_charges,
    parsed.data.discount,
    calc.totalAmount,
    calc.paidAmount,
    calc.dueAmount,
    calc.paymentStatus,
    parsed.data.notes_bn
  );

  recordAudit(req.admin?.email ?? 'admin', 'নতুন ইনভয়েস তৈরি', 'invoices', invId, `${invNo} (${booking.booking_code})`);

  safeDispatch({
    bookingId: String(booking.id),
    recipientPhone: String(booking.customer_phone),
    recipientEmail: String(booking.customer_email || '') || undefined,
    eventKey: 'invoice_generated',
    vars: {
      customer_name: String(booking.customer_name),
      booking_code: String(booking.booking_code),
      invoice_number: invNo,
      total_amount: formatBDT(calc.totalAmount),
    },
    idempotencySeed: `${invId}:generated`,
  });

  res.status(201).json({ id: invId, invoice_number: invNo });
});

apiRouter.get('/admin/invoices/:id/pdf', async (req, res) => {
  const all = hydrateInvoices();
  const invoice = all.find((i) => i.id === req.params.id);
  if (!invoice) {
    res.status(404).json({ error: 'ইনভয়েস পাওয়া যায়নি' });
    return;
  }
  const payments = db
    .prepare('SELECT * FROM payments WHERE invoice_id = ? ORDER BY paid_at ASC')
    .all(invoice.id) as unknown as Payment[];
  const settings = getSettingsRow();
  try {
    const pdfBuf = await generateInvoicePdfBuffer({ invoice, payments, settings });
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${invoice.invoice_number}.pdf"`);
    res.send(pdfBuf);
  } catch (err) {
    res.status(500).json({ error: 'পিডিএফ তৈরি করতে সমস্যা হয়েছে' });
  }
});

// Payments
apiRouter.get('/admin/payments', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT p.*, i.invoice_number, b.booking_code, c.full_name as customer_name
       FROM payments p
       JOIN invoices i ON i.id = p.invoice_id
       JOIN bookings b ON b.id = p.booking_id
       JOIN customers c ON c.id = b.customer_id
       ORDER BY p.paid_at DESC`
    )
    .all();
  res.json(rows);
});

apiRouter.post('/admin/payments', async (req: AuthedRequest, res) => {
  const parsed = paymentInputSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'পেমেন্ট তথ্য সঠিক নয়' });
    return;
  }
  const d = parsed.data;
  const inv = db
    .prepare(
      `SELECT i.*, b.booking_code, c.full_name as customer_name, c.phone as customer_phone, c.email as customer_email
       FROM invoices i
       JOIN bookings b ON b.id = i.booking_id
       JOIN customers c ON c.id = i.customer_id
       WHERE i.id = ?`
    )
    .get(d.invoice_id) as Record<string, unknown> | undefined;

  if (!inv) {
    res.status(404).json({ error: 'ইনভয়েস পাওয়া যায়নি' });
    return;
  }

  const payId = uid('pay');
  let calcResult: ReturnType<typeof calculateInvoiceTotals>;

  try {
    db.exec('BEGIN IMMEDIATE');

    const priorPayments = db
      .prepare('SELECT amount, payment_type FROM payments WHERE invoice_id = ?')
      .all(String(inv.id)) as Array<{ amount: number; payment_type: 'advance' | 'partial' | 'final' | 'refund' }>;
    const before = calculateInvoiceTotals({
      servicePrice: Number(inv.service_price),
      additionalCharges: Number(inv.additional_charges),
      discount: Number(inv.discount),
      payments: priorPayments,
    });
    if (d.payment_type === 'refund' && d.amount > before.paidAmount + 0.001) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: `ফেরতের পরিমাণ এখন পর্যন্ত গৃহীত পেমেন্ট (${formatBDT(before.paidAmount)}) এর বেশি হতে পারে না` });
      return;
    }
    if (d.payment_type !== 'refund' && d.amount > before.dueAmount + 0.001) {
      db.exec('ROLLBACK');
      res.status(400).json({ error: `পেমেন্টের পরিমাণ বকেয়া (${formatBDT(before.dueAmount)}) এর বেশি হতে পারে না` });
      return;
    }

    db.prepare(
      `INSERT INTO payments (id, invoice_id, booking_id, amount, payment_type, payment_method, reference, notes_bn)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(payId, String(inv.id), String(inv.booking_id), d.amount, d.payment_type, d.payment_method, d.reference, d.notes_bn);

    const allPayments = db
      .prepare('SELECT amount, payment_type FROM payments WHERE invoice_id = ?')
      .all(String(inv.id)) as Array<{ amount: number; payment_type: 'advance' | 'partial' | 'final' | 'refund' }>;

    calcResult = calculateInvoiceTotals({
      servicePrice: Number(inv.service_price),
      additionalCharges: Number(inv.additional_charges),
      discount: Number(inv.discount),
      payments: allPayments,
    });

    db.prepare(
      `UPDATE invoices SET paid_amount = ?, due_amount = ?, payment_status = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(calcResult.paidAmount, calcResult.dueAmount, calcResult.paymentStatus, String(inv.id));

    db.prepare(
      `INSERT INTO admin_notifications (id, title_bn, message_bn, type, reference_id, is_read)
       VALUES (?, ?, ?, 'payment', ?, 0)`
    ).run(
      uid('anot'),
      `পেমেন্ট যুক্ত হয়েছে (${inv.invoice_number})`,
      `${inv.customer_name} এর কাছ থেকে ${formatBDT(d.amount)} পেমেন্ট গ্রহণ করা হয়েছে।`,
      payId
    );

    recordAudit(
      req.admin?.email ?? 'admin',
      'পেমেন্ট রেকর্ড করা হয়েছে',
      'payments',
      payId,
      `${inv.invoice_number}: ${formatBDT(d.amount)}`
    );

    db.exec('COMMIT');

    safeDispatch({
      bookingId: String(inv.booking_id),
      recipientPhone: String(inv.customer_phone),
      recipientEmail: String(inv.customer_email || '') || undefined,
      eventKey: 'payment_recorded',
      vars: {
        customer_name: String(inv.customer_name),
        booking_code: String(inv.booking_code),
        paid_amount: formatBDT(d.amount),
        due_amount: formatBDT(calcResult.dueAmount),
      },
      idempotencySeed: `${payId}:recorded`,
    });

    res.status(201).json({ id: payId, totals: calcResult });
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // ignore
    }
    res.status(500).json({ error: 'পেমেন্ট সংরক্ষণে সমস্যা হয়েছে' });
  }
});

// Reviews Management
apiRouter.get('/admin/reviews', (_req, res) => {
  const rows = db.prepare('SELECT * FROM reviews ORDER BY created_at DESC').all() as Array<Record<string, unknown>>;
  res.json(rows.map((r) => ({ ...r, is_approved: Boolean(r.is_approved) })));
});

apiRouter.patch('/admin/reviews/:id', (req: AuthedRequest, res) => {
  const schema = z.object({ is_approved: z.boolean() });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'অবৈধ অনুরোধ' });
    return;
  }
  db.prepare('UPDATE reviews SET is_approved = ? WHERE id = ?').run(parsed.data.is_approved ? 1 : 0, req.params.id);
  recordAudit(
    req.admin?.email ?? 'admin',
    parsed.data.is_approved ? 'রিভিউ অনুমোদন' : 'রিভিউ গোপন',
    'reviews',
    req.params.id
  );
  res.json({ ok: true });
});

apiRouter.delete('/admin/reviews/:id', (req: AuthedRequest, res) => {
  db.prepare('DELETE FROM reviews WHERE id = ?').run(req.params.id);
  recordAudit(req.admin?.email ?? 'admin', 'রিভিউ মুছে ফেলা হয়েছে', 'reviews', req.params.id);
  res.json({ ok: true });
});

// Notifications & Templates
apiRouter.get('/admin/notifications', (_req, res) => {
  const items = db.prepare('SELECT * FROM admin_notifications ORDER BY created_at DESC LIMIT 30').all() as Array<
    Record<string, unknown>
  >;
  const unreadCount = items.filter((i) => !i.is_read).length;
  res.json({
    unreadCount,
    items: items.map((i) => ({ ...i, is_read: Boolean(i.is_read) })),
  });
});

apiRouter.post('/admin/notifications/read-all', (_req, res) => {
  db.prepare('UPDATE admin_notifications SET is_read = 1 WHERE is_read = 0').run();
  res.json({ ok: true });
});

apiRouter.get('/admin/notification-logs', (_req, res) => {
  const rows = db
    .prepare(
      `SELECT l.*, b.booking_code
       FROM notification_logs l
       LEFT JOIN bookings b ON b.id = l.booking_id
       ORDER BY l.created_at DESC LIMIT 100`
    )
    .all();
  res.json(rows);
});

apiRouter.post('/admin/notification-logs/:id/retry', async (req, res) => {
  try {
    const result = await retryNotificationLog(req.params.id);
    res.json(result);
  } catch (err) {
    res.status(404).json({ error: err instanceof Error ? err.message : 'পুনরায় চেষ্টা ব্যর্থ হয়েছে' });
  }
});

apiRouter.get('/admin/notification-templates', (_req, res) => {
  const rows = db.prepare('SELECT * FROM notification_templates ORDER BY id ASC').all() as Array<Record<string, unknown>>;
  res.json(rows.map((r) => ({ ...r, is_active: Boolean(r.is_active) })));
});

apiRouter.patch('/admin/notification-templates/:id', (req: AuthedRequest, res) => {
  const schema = z.object({
    sms_template_bn: z.string().min(5),
    email_subject_bn: z.string().min(2),
    email_template_bn: z.string().min(5),
    is_active: z.boolean(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'টেমপ্লেট তথ্য সঠিক নয়' });
    return;
  }
  const d = parsed.data;
  db.prepare(
    'UPDATE notification_templates SET sms_template_bn = ?, email_subject_bn = ?, email_template_bn = ?, is_active = ? WHERE id = ?'
  ).run(d.sms_template_bn, d.email_subject_bn, d.email_template_bn, d.is_active ? 1 : 0, req.params.id);
  recordAudit(req.admin?.email ?? 'admin', 'নোটিফিকেশন টেমপ্লেট আপডেট', 'notification_templates', req.params.id);
  res.json({ ok: true });
});

// Reports
apiRouter.get('/admin/reports', (req, res) => {
  const from = typeof req.query.from === 'string' && isValidISODate(req.query.from) ? req.query.from : '2000-01-01';
  const to = typeof req.query.to === 'string' && isValidISODate(req.query.to) ? req.query.to : '2099-12-31';
  const status = typeof req.query.status === 'string' ? req.query.status : 'all';
  const serviceId = typeof req.query.serviceId === 'string' ? req.query.serviceId : 'all';

  const bookings = db
    .prepare(
      `SELECT b.*, c.full_name as customer_name, c.phone as customer_phone, s.title_bn as service_title_bn,
              COALESCE(i.total_amount, b.estimated_total) as billed_amount,
              COALESCE(i.paid_amount, 0) as paid_amount,
              COALESCE(i.due_amount, 0) as due_amount
       FROM bookings b
       JOIN customers c ON c.id = b.customer_id
       JOIN services s ON s.id = b.service_id
       LEFT JOIN invoices i ON i.booking_id = b.id
       WHERE b.event_date BETWEEN ? AND ?
       ORDER BY b.event_date DESC`
    )
    .all(from, to) as Array<Record<string, unknown>>;

  const filtered = bookings.filter((b) => {
    if (status !== 'all' && b.status !== status) return false;
    if (serviceId !== 'all' && b.service_id !== serviceId) return false;
    return true;
  });

  const payments = db
    .prepare(
      `SELECT p.*, i.invoice_number, b.booking_code, c.full_name as customer_name
       FROM payments p
       JOIN invoices i ON i.id = p.invoice_id
       JOIN bookings b ON b.id = p.booking_id
       JOIN customers c ON c.id = b.customer_id
       WHERE date(p.paid_at) BETWEEN ? AND ?
       ORDER BY p.paid_at DESC`
    )
    .all(from, to);

  res.json({ bookings: filtered, payments });
});

// Settings & Audit Logs & Contact Messages
apiRouter.get('/admin/settings', (_req, res) => {
  res.json(getSettingsRow());
});

apiRouter.put('/admin/settings', (req: AuthedRequest, res) => {
  const schema = z.object({
    business_name_bn: z.string().min(2),
    logo_text_bn: z.string().min(2),
    logo_url: z
      .string()
      .trim()
      .max(500)
      .refine((v) => !v || (v.startsWith('/') && !v.startsWith('//')) || /^https:\/\//i.test(v), 'লোগো ইউআরএল সঠিক নয়')
      .optional()
      .default('/logo.svg'),
    primary_phone: z.string().min(6),
    whatsapp_number: z.string().min(6),
    email: z.string().email(),
    address_bn: z.string().min(4),
    google_maps_url: httpUrl,
    facebook_url: httpUrl,
    instagram_url: httpUrl,
    business_hours_bn: z.string().min(3),
    footer_text_bn: z.string().min(3),
    seo_title_bn: z.string().min(3),
    seo_description_bn: z.string().min(10),
    sms_enabled: z.boolean(),
    email_enabled: z.boolean(),
    notify_on_booking: z.boolean(),
    notify_on_confirm: z.boolean(),
    notify_on_payment: z.boolean(),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'সেটিংস তথ্য সঠিক নয়' });
    return;
  }
  const d = parsed.data;
  const safeLogoUrl = d.logo_url?.trim() || '/logo.svg';
  db.prepare(
    `UPDATE website_settings SET
      business_name_bn = ?, logo_text_bn = ?, logo_url = ?, primary_phone = ?, whatsapp_number = ?,
      email = ?, address_bn = ?, google_maps_url = ?, facebook_url = ?, instagram_url = ?,
      business_hours_bn = ?, footer_text_bn = ?, seo_title_bn = ?, seo_description_bn = ?,
      sms_enabled = ?, email_enabled = ?, notify_on_booking = ?, notify_on_confirm = ?, notify_on_payment = ?,
      updated_at = datetime('now')
     WHERE id = 'default-settings'`
  ).run(
    d.business_name_bn,
    d.logo_text_bn,
    safeLogoUrl,
    d.primary_phone,
    d.whatsapp_number,
    d.email,
    d.address_bn,
    d.google_maps_url,
    d.facebook_url,
    d.instagram_url,
    d.business_hours_bn,
    d.footer_text_bn,
    d.seo_title_bn,
    d.seo_description_bn,
    d.sms_enabled ? 1 : 0,
    d.email_enabled ? 1 : 0,
    d.notify_on_booking ? 1 : 0,
    d.notify_on_confirm ? 1 : 0,
    d.notify_on_payment ? 1 : 0
  );
  recordAudit(req.admin?.email ?? 'admin', 'ওয়েবসাইট সেটিংস হালনাগাদ', 'website_settings', 'default-settings');
  res.json(getSettingsRow());
});

apiRouter.get('/admin/audit-logs', (_req, res) => {
  res.json(db.prepare('SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT 100').all());
});

apiRouter.get('/admin/contact-messages', (_req, res) => {
  res.json(db.prepare('SELECT * FROM contact_messages ORDER BY created_at DESC LIMIT 50').all());
});
