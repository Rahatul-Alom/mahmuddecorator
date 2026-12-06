#!/usr/bin/env node
/**
 * এন্ড-টু-এন্ড ফাংশনাল টেস্ট (সব মূল ফাংশন)
 * ব্যবহার: ADMIN_SETUP_KEY=TESTSETUP123 PORT=3111 npx tsx server.ts  (ফাঁকা data/ ফোল্ডারে)
 *          BASE=http://localhost:3111 SETUP_KEY=TESTSETUP123 node scripts/e2e-api.mjs
 */
const BASE = process.env.BASE || 'http://localhost:3000';
const SETUP_KEY = process.env.SETUP_KEY || 'TESTSETUP123';
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { cond ? pass++ : fail++; console.log(`${cond ? 'PASS' : 'FAIL'}  ${name}${!cond && extra ? '  → ' + extra : ''}`); };

async function call(method, path, { body, token, cookie, headers = {} } = {}) {
  const h = { ...headers };
  if (body !== undefined) h['Content-Type'] = 'application/json';
  if (token) h.Authorization = 'Bearer ' + token;
  if (cookie) h.Cookie = cookie;
  const res = await fetch(BASE + path, { method, headers: h, body: body !== undefined ? JSON.stringify(body) : undefined, redirect: 'manual' });
  const text = await res.text();
  let json = null; try { json = JSON.parse(text); } catch {}
  return { status: res.status, json, text, headers: res.headers };
}
const jar = (res) => (res.headers.getSetCookie?.() || []).map((c) => c.split(';')[0]).join('; ');

const PW = 'Strong9Pass';
const dates = { a: '2030-03-10', b: '2030-03-11', past: '2020-01-01' };

// ---------- সেটআপ ও লগইন ----------
let r = await call('POST', '/api/admin/auth/setup', { body: { email: 'owner@test.bd', full_name: 'মালিক', password: PW, setup_key: 'WRONGKEY' } });
ok('ভুল সেটআপ কোড প্রত্যাখ্যাত', r.status === 400);
r = await call('POST', '/api/admin/auth/setup', { body: { email: 'owner@test.bd', full_name: 'মালিক', password: 'abcdefgh', setup_key: SETUP_KEY } });
ok('সংখ্যাহীন দুর্বল পাসওয়ার্ড প্রত্যাখ্যাত', r.status === 400);
r = await call('POST', '/api/admin/auth/setup', { body: { email: 'owner@test.bd', full_name: 'মালিক', password: PW, setup_key: SETUP_KEY } });
ok('সঠিক সেটআপ কোডে অ্যাডমিন তৈরি (201)', r.status === 201 && !!r.json?.token, r.text.slice(0, 100));
const setupCookie = jar(r);
ok('সেটআপে HttpOnly + SameSite=Strict কুকি সেট', /mds_admin=/.test(setupCookie) && /HttpOnly/i.test(r.headers.get('set-cookie') || '') && /SameSite=Strict/i.test(r.headers.get('set-cookie') || ''));
r = await call('POST', '/api/admin/auth/setup', { body: { email: 'x@test.bd', full_name: 'আক্রমণকারী', password: PW, setup_key: SETUP_KEY } });
ok('দ্বিতীয়বার সেটআপ বন্ধ', r.status === 400);

r = await call('POST', '/api/admin/auth/login', { body: { email: 'owner@test.bd', password: 'wrong' } });
ok('ভুল পাসওয়ার্ডে লগইন 401', r.status === 401);
r = await call('POST', '/api/admin/auth/login', { body: { email: 'owner@test.bd', password: PW } });
ok('সঠিক পাসওয়ার্ডে লগইন সফল', r.status === 200 && !!r.json?.token);
const token = r.json.token; const cookie = jar(r);

r = await call('GET', '/api/admin/auth/session', { cookie });
ok('কুকি থেকে সেশন পুনরুদ্ধার (রিফ্রেশের পরেও লগইন)', r.status === 200 && !!r.json?.token);
r = await call('GET', '/api/admin/dashboard', { cookie });
ok('কুকি দিয়ে GET চলে', r.status === 200);
r = await call('PUT', '/api/admin/settings', { cookie, body: {} });
ok('CSRF: শুধু কুকি দিয়ে (হেডার ছাড়া) লেখার অনুরোধ 403', r.status === 403, String(r.status));

// ---------- পাবলিক ডাটা ----------
r = await call('GET', '/api/services');
const services = r.json;
ok('সার্ভিস তালিকা লোড হয়', Array.isArray(services) && services.length > 0);
const svc = services[0];
const pkg = svc.packages?.[0];
r = await call('GET', '/api/custom-products');
ok('কাস্টম প্রোডাক্ট তালিকা', Array.isArray(r.json) && r.json.length > 0);
r = await call('GET', `/api/availability?month=2030-03&serviceId=${svc.id}`);
ok('মাসের প্রাপ্যতা ক্যালেন্ডার (৩১ দিন)', r.status === 200 && r.json.days.length === 31);
r = await call('GET', `/api/availability?month=2020-03`);
ok('অতীত মাসের সব দিন unavailable', r.json.days.every((d) => d.status === 'unavailable'));

// ---------- বুকিং ----------
const baseBooking = {
  service_id: svc.id, package_id: pkg?.id ?? null, event_date: dates.a, start_time: '10:00', end_time: '14:00',
  event_type: 'বিয়ে', venue: 'ঢাকা কমিউনিটি সেন্টার', guest_count: 200, customer_name: 'রহিম উদ্দিন',
  customer_phone: '01712345600', customer_whatsapp: '01712345600', customer_email: 'rahim@test.bd',
};
r = await call('POST', '/api/bookings', { body: { ...baseBooking, event_date: dates.past } });
ok('অতীত তারিখে বুকিং প্রত্যাখ্যাত', r.status === 409 || r.status === 400, String(r.status));
r = await call('POST', '/api/bookings', { body: { ...baseBooking, customer_phone: '123' } });
ok('ভুল মোবাইল নম্বর প্রত্যাখ্যাত', r.status === 400);
r = await call('POST', '/api/bookings', { body: { ...baseBooking, start_time: '15:00', end_time: '10:00' } });
ok('শেষ সময় শুরুর আগে হলে প্রত্যাখ্যাত', r.status === 400);

r = await call('POST', '/api/bookings', { body: baseBooking });
ok('বৈধ বুকিং সফল (201)', r.status === 201 && /^MDS-\d{4}-\d{6}$/.test(r.json?.booking?.booking_code || ''), r.text.slice(0, 150));
const bk = r.json.booking;
ok('সার্ভার-সাইড মূল্য নির্ধারণ (ক্লায়েন্টের দাম বিশ্বাস করে না)', bk.estimated_total === (pkg?.price ?? svc.starting_price));

// ক্যাপাসিটি পূর্ণ করা
const cap = svc.daily_capacity;
let filled = 1, lastStatus = 201;
for (let i = 0; i < cap + 1; i++) {
  const rr = await call('POST', '/api/bookings', { body: { ...baseBooking, customer_phone: `0171234570${i}`, customer_whatsapp: `0171234570${i}` } });
  lastStatus = rr.status; if (rr.status === 201) filled++; else break;
}
ok(`ডাবল-বুকিং প্রতিরোধ: ক্যাপাসিটি (${cap}) পূর্ণ হলে ৪০৯`, lastStatus === 409 && filled === cap, `filled=${filled}, last=${lastStatus}`);
r = await call('POST', '/api/availability/check', { body: { service_id: svc.id, event_date: dates.a, start_time: '10:00', end_time: '14:00' } });
ok('availability/check পূর্ণ স্লট অনুপলব্ধ বলে', r.json?.available === false);
r = await call('POST', '/api/availability/check', { body: { service_id: svc.id, event_date: dates.b, start_time: '10:00', end_time: '14:00' } });
ok('availability/check খালি তারিখ উপলব্ধ বলে', r.json?.available === true);

// কাস্টম আইটেম বুকিং
const prod = (await call('GET', '/api/custom-products')).json[0];
r = await call('POST', '/api/bookings', { body: { ...baseBooking, package_id: null, event_date: dates.b, customer_phone: '01899887766', customer_whatsapp: '01899887766', custom_items: [{ product_id: prod.id, quantity: 10 }] } });
ok('কাস্টম আইটেম বুকিং: মোট = দাম × পরিমাণ (সার্ভার হিসাব)', r.status === 201 && r.json.booking.estimated_total === prod.unit_price * 10, r.text.slice(0, 150));

// ---------- লুকআপ ----------
r = await call('GET', `/api/bookings/lookup?bookingCode=${bk.booking_code}&phone=01712345600`);
ok('সঠিক কোড+ফোনে স্ট্যাটাস দেখা যায়', r.status === 200 && r.json.status === 'pending');
r = await call('GET', `/api/bookings/lookup?bookingCode=${bk.booking_code}&phone=01999999999`);
ok('ভুল ফোনে লুকআপ 404 (তথ্য ফাঁস নয়)', r.status === 404);
r = await call('GET', `/api/bookings/lookup?bookingCode=${bk.booking_code.toLowerCase()}&phone=%2B8801712345600`);
ok('ছোট হাতের কোড ও +৮৮ ফোন নর্মালাইজ হয়', r.status === 200);

// ---------- অ্যাডমিন বুকিং ----------
r = await call('GET', '/api/admin/bookings', { token });
ok('অ্যাডমিন বুকিং তালিকা', r.status === 200 && r.json.length >= 2);
r = await call('GET', '/api/admin/bookings?q=' + encodeURIComponent('রহিম'), { token });
ok('অ্যাডমিন বুকিং সার্চ কাজ করে', r.json.length >= 1);
r = await call('PATCH', `/api/admin/bookings/${bk.id}`, { token, body: { status: 'confirmed', status_note_bn: 'কনফার্ম' } });
ok('বুকিং কনফার্ম (200)', r.status === 200, r.text);
r = await call('GET', `/api/admin/bookings/${bk.id}`, { token });
ok('কনফার্মের পর হিস্ট্রিতে এন্ট্রি আছে', r.json.history.length >= 2 && r.json.booking.status === 'confirmed');
r = await call('PATCH', `/api/admin/bookings/${bk.id}`, { token, body: { internal_notes: 'ভিআইপি গ্রাহক' } });
ok('কনফার্মড বুকিংয়ে শুধু নোট বদলানো যায়', r.status === 200, r.text);
r = await call('PATCH', `/api/admin/bookings/${bk.id}`, { token, body: { event_date: '2031-02-31' } });
ok('অবৈধ তারিখে রিশিডিউল প্রত্যাখ্যাত', r.status === 400);
r = await call('PATCH', `/api/admin/bookings/${bk.id}`, { token, body: { event_date: dates.past } });
ok('অতীত তারিখে রিশিডিউল প্রত্যাখ্যাত', r.status === 409, String(r.status));

// ---------- ইনভয়েস ও পেমেন্ট ----------
r = await call('POST', '/api/admin/invoices', { token, body: { booking_id: bk.id, additional_charges: 1000, discount: 500 } });
ok('ইনভয়েস তৈরি', r.status === 201 && /^INV-\d{4}-\d{6}$/.test(r.json?.invoice_number || ''), r.text);
const inv = r.json;
r = await call('GET', '/api/admin/invoices', { token });
const invRow = r.json.find((i) => i.id === inv.id);
ok('ইনভয়েস মোট = সার্ভিস + অতিরিক্ত − ছাড়', invRow.total_amount === bk.estimated_total + 500, `${invRow.total_amount}`);
r = await call('POST', '/api/admin/payments', { token, body: { invoice_id: inv.id, amount: invRow.total_amount + 1, payment_type: 'final', payment_method: 'cash' } });
ok('বকেয়ার বেশি পেমেন্ট প্রত্যাখ্যাত (ওভারপেমেন্ট)', r.status === 400, r.text);
r = await call('POST', '/api/admin/payments', { token, body: { invoice_id: inv.id, amount: 1000, payment_type: 'advance', payment_method: 'bkash', reference: 'TX123' } });
ok('অগ্রিম পেমেন্ট রেকর্ড', r.status === 201 && r.json.totals.paymentStatus === 'partially_paid', r.text);
r = await call('POST', '/api/admin/payments', { token, body: { invoice_id: inv.id, amount: 5000, payment_type: 'refund', payment_method: 'cash' } });
ok('গৃহীত পেমেন্টের বেশি ফেরত প্রত্যাখ্যাত', r.status === 400, r.text);
r = await call('POST', '/api/admin/payments', { token, body: { invoice_id: inv.id, amount: invRow.total_amount - 1000, payment_type: 'final', payment_method: 'nagad' } });
ok('বাকি টাকা পরিশোধে স্ট্যাটাস paid', r.status === 201 && r.json.totals.paymentStatus === 'paid' && r.json.totals.dueAmount === 0, r.text);
r = await call('GET', `/api/admin/invoices/${inv.id}/pdf`, { token });
ok('বাংলা পিডিএফ ইনভয়েস তৈরি', r.status === 200 && r.headers.get('content-type') === 'application/pdf' && r.text.startsWith('%PDF'));

// ---------- কাস্টমার, সার্ভিস, আপলোড, সেটিংস ----------
const custs = (await call('GET', '/api/admin/customers', { token })).json;
r = await call('PATCH', `/api/admin/customers/${custs[0].id}`, { token, body: { full_name: 'নতুন নাম', phone: custs[1].phone, whatsapp: custs[1].phone, email: '', address: '', internal_notes: '' } });
ok('অন্য কাস্টমারের ফোন নম্বরে আপডেট ৪০৯ (৫০০ নয়)', r.status === 409, String(r.status));
r = await call('POST', '/api/admin/upload', { token, body: { filename: 'a.png', mimeType: 'image/png', dataBase64: Buffer.from('<script>alert(1)</script>fake-not-image').toString('base64') } });
ok('ছবি নয় এমন ফাইল আপলোড প্রত্যাখ্যাত (magic byte)', r.status === 400);
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
r = await call('POST', '/api/admin/upload', { token, body: { filename: '../../evil.png', mimeType: 'image/png', dataBase64: png.toString('base64') } });
ok('বৈধ ছবি আপলোড, ফাইলনেম ট্র্যাভার্সাল কাজ করে না', r.status === 201 && /^\/uploads\/srv-[\w-]+\.png$/.test(r.json?.url || ''), r.text);
const up = await fetch(BASE + r.json.url);
ok('আপলোড করা ছবি সার্ভ হয় (nosniff + CSP)', up.status === 200 && up.headers.get('x-content-type-options') === 'nosniff' && !!up.headers.get('content-security-policy'));
const settings = (await call('GET', '/api/admin/settings', { token })).json;
const putSettings = (patch) => call('PUT', '/api/admin/settings', { token, body: { ...settings, ...patch } });
r = await putSettings({ facebook_url: 'javascript:alert(document.cookie)' });
ok('সেটিংসে javascript: লিংক প্রত্যাখ্যাত (stored XSS)', r.status === 400, r.text.slice(0, 100));
r = await putSettings({ logo_url: '//evil.example/x.svg' });
ok('সেটিংসে protocol-relative লোগো URL প্রত্যাখ্যাত', r.status === 400);
r = await putSettings({ seo_title_bn: 'নতুন SEO শিরোনাম পরীক্ষা' });
ok('বৈধ সেটিংস সংরক্ষণ', r.status === 200);
r = await call('POST', `/api/admin/services`, { token, body: { category_id: svc.category_id, title_bn: 'টেস্ট সার্ভিস', short_description_bn: 'ছোট বিবরণ', full_description_bn: 'বিস্তারিত বিবরণ এখানে', starting_price: 5000, image_url: 'javascript:alert(1)' } });
ok('সার্ভিসে javascript: ছবির লিংক প্রত্যাখ্যাত', r.status === 400);

// ---------- সার্ভিস এডিট / ডিলিট ----------
const cats = (await call('GET', '/api/categories')).json;
const newSvc = await call('POST', '/api/admin/services', { token, body: { category_id: svc.category_id, title_bn: 'এডিট টেস্ট সার্ভিস', short_description_bn: 'ছোট বিবরণ', full_description_bn: 'বিস্তারিত বিবরণ এখানে লেখা', features_bn: ['ক', 'খ'], starting_price: 1000 } });
ok('নতুন সার্ভিস তৈরি', newSvc.status === 201, newSvc.text);
const sid = newSvc.json.id;
r = await call('PATCH', `/api/admin/services/${sid}`, { token, body: { title_bn: 'ab' } });
ok('এডিটে খুব ছোট নাম প্রত্যাখ্যাত (বাংলা বার্তাসহ)', r.status === 400 && /ক্ষর/.test(r.json?.error || ''), r.text);
r = await call('PATCH', `/api/admin/services/${sid}`, { token, body: { category_id: 'no-such-category' } });
ok('এডিটে অস্তিত্বহীন ক্যাটাগরি প্রত্যাখ্যাত', r.status === 400, r.text);
r = await call('PATCH', `/api/admin/services/${sid}`, { token, body: { daily_capacity: 999 } });
ok('এডিটে অসম্ভব দৈনিক স্লট প্রত্যাখ্যাত', r.status === 400);
const otherCat = (cats.find((c) => c.id !== svc.category_id) || cats[0]).id;
r = await call('PATCH', `/api/admin/services/${sid}`, { token, body: { category_id: otherCat, title_bn: 'সম্পাদিত নাম', starting_price: 7777, full_description_bn: 'নতুন বিস্তারিত বিবরণ লেখা হলো', features_bn: ['১', '২', '৩'] } });
ok('সার্ভিসের সব ফিল্ড এডিট', r.status === 200);
const edited = (await call('GET', '/api/admin/services', { token })).json.find((x) => x.id === sid);
ok('এডিটের পর ডাটাবেসে নতুন মান', edited.title_bn === 'সম্পাদিত নাম' && edited.starting_price === 7777 && edited.category_id === otherCat && edited.features_bn.length === 3);
r = await call('DELETE', `/api/admin/services/${sid}`, { token });
ok('বুকিংহীন সার্ভিস ডিলিট হয়', r.status === 200 && !r.json.softDeactivated);
r = await call('DELETE', `/api/admin/services/${sid}`, { token });
ok('ইতিমধ্যে ডিলিট হওয়া সার্ভিস আবার ডিলিটে ৪০৪ (ডাবল-ক্লিক নিরাপদ)', r.status === 404);
r = await call('DELETE', `/api/admin/services/${svc.id}`, { token });
ok('বুকিং আছে এমন সার্ভিস মুছে না গিয়ে নিষ্ক্রিয় হয়', r.status === 200 && r.json.softDeactivated === true);
await call('PATCH', `/api/admin/services/${svc.id}`, { token, body: { is_active: true } });

// ---------- রিভিউ ও যোগাযোগ ----------
r = await call('POST', '/api/reviews', { body: { customer_name: 'সাকিব', event_category_bn: 'বিয়ে', rating: 5, comment_bn: '<img src=x onerror=alert(1)> দারুণ কাজ' } });
ok('রিভিউ জমা (অনুমোদনের অপেক্ষায়)', r.status === 201);
const pubRev = (await call('GET', '/api/reviews')).json;
ok('অনুমোদনের আগে রিভিউ পাবলিকে দেখা যায় না', !pubRev.some((x) => x.customer_name === 'সাকিব'));
const adminRevs = (await call('GET', '/api/admin/reviews', { token })).json;
const revId = adminRevs.find((x) => x.customer_name === 'সাকিব').id;
r = await call('PATCH', `/api/admin/reviews/${revId}`, { token, body: { is_approved: true } });
ok('অ্যাডমিন রিভিউ অনুমোদন', r.status === 200);
ok('অনুমোদনের পর রিভিউ পাবলিকে আসে', (await call('GET', '/api/reviews')).json.some((x) => x.customer_name === 'সাকিব'));
r = await call('POST', '/api/contact', { body: { name: 'করিম', phone: '01712345611', subject: 'জিজ্ঞাসা', message: 'আমি একটি অনুষ্ঠানের জন্য মূল্য জানতে চাই' } });
ok('যোগাযোগ ফর্ম', r.status === 201);
r = await call('GET', '/api/admin/contact-messages', { token });
ok('অ্যাডমিনে যোগাযোগ বার্তা দেখা যায়', r.json.some((m) => m.name === 'করিম'));

// ---------- ড্যাশবোর্ড/রিপোর্ট/নোটিফিকেশন ----------
for (const range of ['today', '7d', '30d', 'this_month', 'last_month', 'custom']) {
  r = await call('GET', `/api/admin/dashboard?range=${range}&from=2030-01-01&to=2030-12-31`, { token });
  if (r.status !== 200) ok(`ড্যাশবোর্ড range=${range}`, false, String(r.status));
}
r = await call('GET', '/api/admin/dashboard?range=30d', { token });
ok('ড্যাশবোর্ড KPI ও চার্ট ডাটা', r.status === 200 && r.json.kpis.total_bookings >= 0 && Array.isArray(r.json.charts.monthlyTrends));
ok('ড্যাশবোর্ড রাজস্ব = রেকর্ডকৃত পেমেন্ট', r.json.kpis.total_revenue === invRow.total_amount, `${r.json.kpis.total_revenue}`);
r = await call('GET', '/api/admin/reports?from=2030-01-01&to=2030-12-31', { token });
ok('রিপোর্ট এন্ডপয়েন্ট', r.status === 200 && r.json.bookings.length >= 1);
r = await call('GET', '/api/admin/reports?from=drop table&to=x', { token });
ok('রিপোর্টে অবৈধ তারিখ প্যারামিটার নিরাপদে উপেক্ষিত', r.status === 200);
r = await call('GET', '/api/admin/notification-logs', { token });
ok('নোটিফিকেশন লগ (গেটওয়ে না থাকলেও বুকিং সফল)', r.status === 200 && r.json.length > 0);

// ---------- SEO ----------
const html = async (path) => { const x = await fetch(BASE + path); return { status: x.status, text: await x.text() }; };
let h = await html('/');
ok('হোমপেজে সার্ভার-রেন্ডার title/description/canonical/OG + LocalBusiness JSON-LD', h.status === 200 && /<title>/.test(h.text) && /rel="canonical"/.test(h.text) && /og:image/.test(h.text) && /"@type":"LocalBusiness"/.test(h.text));
h = await html('/services/' + svc.slug);
ok('সার্ভিস পেজে নিজস্ব title + Service/Breadcrumb JSON-LD + canonical', h.status === 200 && h.text.includes(svc.title_bn) && /"@type":"Service"/.test(h.text) && h.text.includes('/services/' + svc.slug));
h = await html('/services/does-not-exist');
ok('অস্তিত্বহীন সার্ভিস পেজ HTTP 404 (soft-404 নয়) + noindex', h.status === 404 && /noindex/.test(h.text));
h = await html('/random-page');
ok('অজানা URL HTTP 404', h.status === 404);
h = await html('/admin');
ok('/admin noindex', h.status === 200 && /noindex/.test(h.text));
h = await html('/booking-status');
ok('/booking-status noindex', /noindex/.test(h.text));
h = await html('/services/%3Cscript%3E');
ok('URL এ স্ক্রিপ্ট ইনজেকশন HTML এ এস্কেপ হয়', !/<script>alert/.test(h.text) && h.status === 404);
r = await call('GET', '/sitemap.xml');
ok('sitemap.xml এ সব সার্ভিস URL আছে, ব্যক্তিগত পেজ নেই', r.text.includes('/services/' + svc.slug) && !r.text.includes('booking-status') && !r.text.includes('/admin'));
r = await call('GET', '/robots.txt');
ok('robots.txt এ sitemap লিংক আছে', /Sitemap: https?:\/\//.test(r.text));
const og = await fetch(BASE + '/og-image.jpg');
ok('og-image.jpg পাওয়া যায়', og.status === 200 && og.headers.get('content-type')?.includes('image/jpeg'));
const missing = await fetch(BASE + '/missing-file.png');
ok('অনুপস্থিত ফাইল 404 (HTML নয়)', missing.status === 404);

// ---------- লগআউট ও নিষ্ক্রিয় অ্যাডমিন ----------
r = await call('POST', '/api/admin/auth/logout', { headers: { 'X-Requested-With': 'mds-admin' } });
ok('লগআউটে কুকি মুছে যায়', /Max-Age=0/i.test(r.headers.get('set-cookie') || ''));
r = await call('GET', '/api/admin/dashboard');
ok('টোকেন/কুকি ছাড়া ড্যাশবোর্ড 401', r.status === 401);

console.log(`\n==== E2E ফলাফল: ${pass} পাস, ${fail} ফেইল ====`);
process.exit(fail ? 1 : 0);
