import test from 'node:test';
import assert from 'node:assert/strict';
import {
  toBengaliDigits,
  formatBengaliNumber,
  easeOutCubic,
  interpolateCounterValue,
  formatBDT,
  formatBengaliDate,
  formatBengaliDateRange,
  countDaysInclusive,
  formatBengaliTime12h,
  buildWhatsAppUrl,
} from './bengali';
import {
  bookingInputSchema,
  isPastDate,
  timeRangesOverlap,
  expandDateRange,
  dateRangesOverlap,
  calculateInvoiceTotals,
  computeDayAvailabilityStatus,
  checkEquipmentConflicts,
  shouldShowCustomProductStep,
  calculateCustomItemsTotal,
} from './bookingLogic';

test('Bengali numerals, BDT currency, date, and 12h time format correctly', () => {
  assert.equal(toBengaliDigits('2026-12-04'), '২০২৬-১২-০৪');
  assert.equal(formatBDT(25000), '৳ ২৫,০০০');
  assert.equal(formatBengaliDate('2026-12-16'), '১৬ ডিসেম্বর, ২০২৬');
  assert.equal(formatBengaliTime12h('10:30'), 'সকাল ১০:৩০');
  assert.equal(formatBengaliTime12h('19:00'), 'সন্ধ্যা ৭:০০');
  assert.match(buildWhatsAppUrl('01711000000', 'হ্যালো'), /^https:\/\/wa\.me\/8801711000000\?text=/);
});

test('Bengali counter formatting and cubic ease-out interpolation work accurately', () => {
  assert.equal(formatBengaliNumber(40, false), '৪০');
  assert.equal(formatBengaliNumber(1500, true), '১,৫০০');
  assert.equal(formatBengaliNumber(0, true), '০');
  assert.equal(easeOutCubic(0), 0);
  assert.equal(easeOutCubic(1), 1);
  assert.ok(easeOutCubic(0.5) > 0.5);
  assert.equal(interpolateCounterValue(40, 0), 0);
  assert.equal(interpolateCounterValue(40, 1), 40);
  assert.equal(interpolateCounterValue(1500, 1), 1500);
  assert.ok(interpolateCounterValue(1500, 0.5) > 750 && interpolateCounterValue(1500, 0.5) < 1500);
});

test('Booking input validation catches past-invalid times, invalid BD phone, and accepts valid input', () => {
  const invalid = bookingInputSchema.safeParse({
    service_id: 'srv-1',
    event_date: '2026-12-25',
    start_time: '18:00',
    end_time: '16:00',
    event_type: 'বিয়ে',
    venue: 'বসুন্ধরা কনভেনশন হল',
    guest_count: 300,
    customer_name: 'রহিম উদ্দিন',
    customer_phone: '12345',
    customer_whatsapp: '01711223344',
  });
  assert.equal(invalid.success, false);

  const valid = bookingInputSchema.safeParse({
    service_id: 'srv-1',
    package_id: 'pkg-1',
    event_date: '2026-12-25',
    start_time: '16:00',
    end_time: '22:00',
    event_type: 'বিয়ে',
    venue: 'বসুন্ধরা কনভেনশন হল, ঢাকা',
    guest_count: 450,
    customer_name: 'তারেক মাহমুদ',
    customer_phone: '01711223344',
    customer_whatsapp: '01711223344',
    customer_email: 'tarek@example.com',
  });
  assert.equal(valid.success, true);
});

test('Past date and time range overlap detection work accurately', () => {
  assert.equal(isPastDate('2026-12-01', '2026-12-04'), true);
  assert.equal(isPastDate('2026-12-04', '2026-12-04'), false);
  assert.equal(timeRangesOverlap('10:00', '14:00', '13:00', '17:00'), true);
  assert.equal(timeRangesOverlap('10:00', '14:00', '14:00', '18:00'), false);
});

test('Invoice calculation accurately tracks advance, partial, full, discount, and refund states', () => {
  const unpaid = calculateInvoiceTotals({
    servicePrice: 50000,
    additionalCharges: 5000,
    discount: 5000,
    payments: [],
  });
  assert.equal(unpaid.totalAmount, 50000);
  assert.equal(unpaid.paidAmount, 0);
  assert.equal(unpaid.dueAmount, 50000);
  assert.equal(unpaid.paymentStatus, 'unpaid');

  const partial = calculateInvoiceTotals({
    servicePrice: 50000,
    additionalCharges: 5000,
    discount: 5000,
    payments: [{ amount: 20000, payment_type: 'advance' }],
  });
  assert.equal(partial.paidAmount, 20000);
  assert.equal(partial.dueAmount, 30000);
  assert.equal(partial.paymentStatus, 'partially_paid');

  const paid = calculateInvoiceTotals({
    servicePrice: 50000,
    additionalCharges: 0,
    discount: 0,
    payments: [
      { amount: 20000, payment_type: 'advance' },
      { amount: 30000, payment_type: 'final' },
    ],
  });
  assert.equal(paid.dueAmount, 0);
  assert.equal(paid.paymentStatus, 'paid');

  const refunded = calculateInvoiceTotals({
    servicePrice: 50000,
    additionalCharges: 0,
    discount: 0,
    payments: [
      { amount: 20000, payment_type: 'advance' },
      { amount: 20000, payment_type: 'refund' },
    ],
  });
  assert.equal(refunded.paymentStatus, 'refunded');
});

test('Calendar day status and equipment overlap checks prevent overbooking', () => {
  assert.equal(
    computeDayAvailabilityStatus({
      dateStr: '2026-12-01',
      todayStr: '2026-12-04',
      isFullDayBlocked: false,
      dailyCapacity: 2,
      activeBookingsCount: 0,
    }),
    'unavailable'
  );
  assert.equal(
    computeDayAvailabilityStatus({
      dateStr: '2026-12-10',
      todayStr: '2026-12-04',
      isFullDayBlocked: false,
      dailyCapacity: 2,
      activeBookingsCount: 1,
    }),
    'limited'
  );
  assert.equal(
    computeDayAvailabilityStatus({
      dateStr: '2026-12-10',
      todayStr: '2026-12-04',
      isFullDayBlocked: false,
      dailyCapacity: 2,
      activeBookingsCount: 2,
    }),
    'full'
  );

  const conflicts = checkEquipmentConflicts({
    equipmentInventory: [{ id: 'eq-1', name_bn: 'লাইন অ্যারে স্পিকার', total_quantity: 4 }],
    requestedItems: [{ equipment_id: 'eq-1', quantity_required: 3 }],
    existingBookings: [
      {
        start_time: '16:00',
        end_time: '21:00',
        equipment_items: [{ equipment_id: 'eq-1', quantity_required: 2 }],
      },
    ],
    targetStartTime: '18:00',
    targetEndTime: '22:00',
  });
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].available, 2);
  assert.equal(conflicts[0].required, 3);
});

test('Multi-day date range expansion, overlap detection, formatting, and schema validation work correctly', () => {
  assert.deepEqual(expandDateRange('2026-12-29', '2027-01-01'), [
    '2026-12-29',
    '2026-12-30',
    '2026-12-31',
    '2027-01-01',
  ]);
  assert.deepEqual(expandDateRange('2026-12-20'), ['2026-12-20']);

  assert.equal(dateRangesOverlap('2026-12-10', '2026-12-12', '2026-12-12', '2026-12-14'), true);
  assert.equal(dateRangesOverlap('2026-12-10', '2026-12-11', '2026-12-12', '2026-12-14'), false);

  assert.equal(countDaysInclusive('2026-12-10', '2026-12-12'), 3);
  assert.equal(
    formatBengaliDateRange('2026-12-10', '2026-12-12'),
    '১০ ডিসেম্বর, ২০২৬ – ১২ ডিসেম্বর, ২০২৬ (৩ দিন)'
  );
  assert.equal(formatBengaliDateRange('2026-12-10', '2026-12-10'), '১০ ডিসেম্বর, ২০২৬');

  const validMultiDay = bookingInputSchema.safeParse({
    service_id: 'srv-1',
    event_date: '2026-12-25',
    end_date: '2026-12-27',
    start_time: '16:00',
    end_time: '22:00',
    event_type: 'বিয়ে ও বৌভাত',
    venue: 'সেনা মালঞ্চ, ঢাকা',
    guest_count: 350,
    customer_name: 'আরিফুল ইসলাম',
    customer_phone: '01711223344',
    customer_whatsapp: '01711223344',
  });
  assert.equal(validMultiDay.success, true);

  const invalidEndBeforeStart = bookingInputSchema.safeParse({
    service_id: 'srv-1',
    event_date: '2026-12-25',
    end_date: '2026-12-24',
    start_time: '16:00',
    end_time: '22:00',
    event_type: 'বিয়ে',
    venue: 'সেনা মালঞ্চ, ঢাকা',
    guest_count: 350,
    customer_name: 'আরিফুল ইসলাম',
    customer_phone: '01711223344',
    customer_whatsapp: '01711223344',
  });
  assert.equal(invalidEndBeforeStart.success, false);
});

test('Optional customer email accepts empty, whitespace, undefined, and rejects malformed non-empty email', () => {
  const base = {
    service_id: 'srv-1',
    event_date: '2026-12-25',
    start_time: '16:00',
    end_time: '22:00',
    event_type: 'বিয়ে',
    venue: 'বসুন্ধরা কনভেনশন হল',
    guest_count: 200,
    customer_name: 'কামাল হোসেন',
    customer_phone: '01711223344',
    customer_whatsapp: '01711223344',
  };

  assert.equal(bookingInputSchema.safeParse({ ...base, customer_email: '' }).success, true);
  assert.equal(bookingInputSchema.safeParse({ ...base, customer_email: '   ' }).success, true);
  assert.equal(bookingInputSchema.safeParse({ ...base }).success, true);
  assert.equal(bookingInputSchema.safeParse({ ...base, customer_email: 'not-an-email' }).success, false);
});

test('Custom product step gating and custom item pricing calculate accurately', () => {
  assert.equal(shouldShowCustomProductStep(''), true);
  assert.equal(shouldShowCustomProductStep(null), true);
  assert.equal(shouldShowCustomProductStep('pkg-wedding-silver'), false);
  assert.equal(shouldShowCustomProductStep('pkg-wedding-royal'), false);
  assert.equal(shouldShowCustomProductStep('pkg-wedding-platinum'), false);

  const result = calculateCustomItemsTotal(
    [
      { product_id: 'prod-table', quantity: 10 },
      { product_id: 'prod-chair', quantity: 100 },
      { product_id: 'prod-stage', quantity: 1 },
      { product_id: 'prod-plate', quantity: 0 },
    ],
    [
      { id: 'prod-table', name_bn: 'টেবিল', unit_bn: 'টি', unit_price: 150 },
      { id: 'prod-chair', name_bn: 'চেয়ার', unit_bn: 'টি', unit_price: 30 },
      { id: 'prod-stage', name_bn: 'স্টেইজ', unit_bn: 'টি', unit_price: 15000 },
      { id: 'prod-plate', name_bn: 'প্লেট', unit_bn: 'টি', unit_price: 15 },
    ]
  );

  assert.equal(result.items.length, 3);
  assert.equal(result.total, 19500);
});


// ---------------------------------------------------------------------------
// নিরাপত্তা ও SEO ফিক্সের রিগ্রেশন টেস্ট
// ---------------------------------------------------------------------------
import { isValidISODate, getTodayISO, bookingInputSchema as bookingSchemaForFixes } from './bookingLogic';
import { getPageMeta } from './seoMeta';

test('isValidISODate rejects impossible calendar dates but accepts leap days', () => {
  assert.equal(isValidISODate('2030-02-31'), false);
  assert.equal(isValidISODate('2030-13-01'), false);
  assert.equal(isValidISODate('2030-00-10'), false);
  assert.equal(isValidISODate('2030-04-31'), false);
  assert.equal(isValidISODate('2028-02-29'), true);
  assert.equal(isValidISODate('2030-02-29'), false);
  assert.equal(isValidISODate('not-a-date'), false);
});

test('getTodayISO always uses Asia/Dhaka (UTC+6), even when UTC is still the previous day', () => {
  // 2026-12-04 19:30 UTC == 2026-12-05 01:30 in Dhaka
  assert.equal(getTodayISO(new Date('2026-12-04T19:30:00Z')), '2026-12-05');
  // 2026-12-04 17:59 UTC == 2026-12-04 23:59 in Dhaka
  assert.equal(getTodayISO(new Date('2026-12-04T17:59:00Z')), '2026-12-04');
});

test('booking schema rejects impossible times and oversized custom item lists', () => {
  const base = {
    service_id: 'srv-1', event_date: '2030-05-10', start_time: '10:00', end_time: '14:00', event_type: 'বিয়ে',
    venue: 'ঢাকা কমিউনিটি সেন্টার', guest_count: 100, customer_name: 'রহিম', customer_phone: '01712345678',
    customer_whatsapp: '01712345678',
  };
  assert.equal(bookingSchemaForFixes.safeParse(base).success, true);
  assert.equal(bookingSchemaForFixes.safeParse({ ...base, start_time: '99:99', end_time: '99:99' }).success, false);
  assert.equal(bookingSchemaForFixes.safeParse({ ...base, event_date: '2030-02-31' }).success, false);
  const many = Array.from({ length: 101 }, (_, i) => ({ product_id: `p${i}`, quantity: 1 }));
  assert.equal(bookingSchemaForFixes.safeParse({ ...base, custom_items: many }).success, false);
});

test('SEO meta: unique titles per page, noindex for private pages, 404 for unknown paths', () => {
  const settings = { business_name_bn: 'মাহমুদ ডেকোরেটর', seo_title_bn: 'হোম শিরোনাম', seo_description_bn: 'হোম বিবরণ' };
  const services = [{ slug: 'royal-stage', title_bn: 'রয়্যাল স্টেজ', short_description_bn: 'সুন্দর স্টেজ ডেকোরেশন', image_url: '/uploads/a.jpg' }];
  const home = getPageMeta('/', settings, services);
  const svc = getPageMeta('/services/royal-stage', settings, services);
  const gallery = getPageMeta('/gallery', settings, services);
  assert.equal(home.title, 'হোম শিরোনাম');
  assert.notEqual(svc.title, home.title);
  assert.notEqual(gallery.title, svc.title);
  assert.equal(svc.ogImage, '/uploads/a.jpg');
  assert.equal(getPageMeta('/booking-status', settings, services).robots, 'noindex,nofollow');
  assert.equal(getPageMeta('/admin/bookings', settings, services).robots, 'noindex,nofollow');
  assert.equal(getPageMeta('/services/nope', settings, services).status, 404);
  assert.equal(getPageMeta('/services/royal-stage/', settings, services).status, 200);
  assert.ok(getPageMeta('/contact', settings, services).description.length <= 160);
});
