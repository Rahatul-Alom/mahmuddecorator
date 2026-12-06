import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  MessageCircle,
  Minus,
  PackageCheck,
  Plus,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { CustomerAvailabilityCalendar } from '../../components/booking/CustomerAvailabilityCalendar';
import { apiFetch } from '../../utils/api';
import {
  bookingInputSchema,
  calculateCustomItemsTotal,
  getTodayISO,
  isPastDate,
  shouldShowCustomProductStep,
} from '../../utils/bookingLogic';
import {
  buildWhatsAppUrl,
  countDaysInclusive,
  formatBDT,
  formatBengaliDate,
  formatBengaliDateRange,
  formatBengaliTime12h,
  toBengaliDigits,
} from '../../utils/bengali';
import type { BookingCustomItem, CustomProduct } from '../../types';

type BookingStepId =
  | 'service'
  | 'package'
  | 'custom_products'
  | 'datetime'
  | 'availability'
  | 'event_info'
  | 'customer_info'
  | 'review'
  | 'confirmed';

interface SubmittedBooking {
  id: string;
  booking_code: string;
  status: string;
  customer_name: string;
  customer_phone: string;
  service_title_bn: string;
  category_name_bn: string;
  package_name_bn: string;
  event_date: string;
  end_date?: string;
  start_time: string;
  end_time: string;
  venue: string;
  guest_count: number;
  estimated_total: number;
  custom_items?: BookingCustomItem[];
}

export function BookingPage() {
  const { services, categories, settings, navigate, currentPath } = useApp();

  const queryParams = useMemo(() => new URLSearchParams(currentPath.split('?')[1] || ''), [currentPath]);

  const [currentStepId, setCurrentStepId] = useState<BookingStepId>('service');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('all');
  const [serviceId, setServiceId] = useState<string>(() => queryParams.get('service') || '');
  const [packageId, setPackageId] = useState<string>(() => queryParams.get('package') || '');

  // Custom products state (only active when Custom / Standard package is selected)
  const [customProducts, setCustomProducts] = useState<CustomProduct[]>([]);
  const [loadingProducts, setLoadingProducts] = useState<boolean>(true);
  const [productSearch, setProductSearch] = useState<string>('');
  const [productCategoryFilter, setProductCategoryFilter] = useState<string>('all');
  const [customQuantities, setCustomQuantities] = useState<Record<string, number>>({});
  const [customSaved, setCustomSaved] = useState<boolean>(false);

  const [eventDate, setEventDate] = useState<string>(() => queryParams.get('date') || '');
  const [endDate, setEndDate] = useState<string>(() => queryParams.get('endDate') || queryParams.get('date') || '');
  const [startTime, setStartTime] = useState<string>('17:00');
  const [endTime, setEndTime] = useState<string>('22:00');
  const [availabilityCheck, setAvailabilityCheck] = useState<{
    checked: boolean;
    available: boolean;
    reason_bn: string;
  }>({ checked: false, available: false, reason_bn: '' });
  const [checkingAvail, setCheckingAvail] = useState(false);

  const [eventType, setEventType] = useState('বিয়ে / রিসেপশন');
  const [venue, setVenue] = useState('');
  const [guestCount, setGuestCount] = useState<number>(300);
  const [additionalNotes, setAdditionalNotes] = useState('');

  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerWhatsapp, setCustomerWhatsapp] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');

  const [stepError, setStepError] = useState('');
  const stepCardRef = useRef<HTMLDivElement>(null);
  const firstRender = useRef(true);
  const [submitting, setSubmitting] = useState(false);
  const [submittedBooking, setSubmittedBooking] = useState<SubmittedBooking | null>(null);

  useEffect(() => {
    setLoadingProducts(true);
    apiFetch<CustomProduct[]>('/api/custom-products')
      .then(setCustomProducts)
      .catch(() => setCustomProducts([]))
      .finally(() => setLoadingProducts(false));
  }, []);

  useEffect(() => {
    if (!serviceId && services.length > 0) {
      const qSrv = queryParams.get('service');
      if (qSrv && services.some((s) => s.id === qSrv)) {
        setServiceId(qSrv);
      } else {
        setServiceId(services[0].id);
      }
    }
  }, [services, serviceId, queryParams]);

  const activeService = services.find((s) => s.id === serviceId) ?? null;
  const activePackage = activeService?.packages.find((p) => p.id === packageId) ?? null;
  const isCustomPackage = shouldShowCustomProductStep(packageId);

  const visibleSteps = useMemo(() => {
    const steps: Array<{ id: BookingStepId; label: string }> = [
      { id: 'service', label: 'সার্ভিস নির্বাচন' },
      { id: 'package', label: 'প্যাকেজ নির্বাচন' },
    ];
    if (isCustomPackage) {
      steps.push({ id: 'custom_products', label: 'কাস্টম প্রোডাক্ট' });
    }
    steps.push(
      { id: 'datetime', label: 'তারিখ ও সময়' },
      { id: 'availability', label: 'প্রাপ্যতা যাচাই' },
      { id: 'event_info', label: 'ইভেন্টের তথ্য' },
      { id: 'customer_info', label: 'গ্রাহকের তথ্য' },
      { id: 'review', label: 'পর্যালোচনা' },
      { id: 'confirmed', label: 'নিশ্চিতকরণ' }
    );
    return steps;
  }, [isCustomPackage]);

  const currentStepIndex = Math.max(
    0,
    visibleSteps.findIndex((s) => s.id === currentStepId)
  );

  const selectedCustomPayload = useMemo(
    () =>
      Object.entries(customQuantities)
        .filter(([, qty]) => qty > 0)
        .map(([product_id, quantity]) => ({ product_id, quantity })),
    [customQuantities]
  );

  const customCalculation = useMemo(
    () => calculateCustomItemsTotal(selectedCustomPayload, customProducts),
    [selectedCustomPayload, customProducts]
  );

  const estimatedPrice = activePackage
    ? activePackage.price
    : customCalculation.items.length > 0
    ? customCalculation.total
    : activeService?.starting_price ?? 0;

  const filteredServices =
    selectedCategoryId === 'all' ? services : services.filter((s) => s.category_id === selectedCategoryId);

  const productCategories = useMemo(
    () => Array.from(new Set(customProducts.map((p) => p.category_bn))),
    [customProducts]
  );

  const filteredCustomProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return customProducts.filter((p) => {
      if (productCategoryFilter !== 'all' && p.category_bn !== productCategoryFilter) return false;
      if (q && !`${p.name_bn} ${p.category_bn} ${p.description_bn}`.toLowerCase().includes(q)) return false;
      return true;
    });
  }, [customProducts, productCategoryFilter, productSearch]);

  const effectiveEndDate = endDate && endDate >= eventDate ? endDate : eventDate;

  const updateProductQuantity = (productId: string, rawVal: number) => {
    const clean = Math.max(0, Math.min(10000, Math.floor(Number.isFinite(rawVal) ? rawVal : 0)));
    setCustomSaved(false);
    setCustomQuantities((prev) => {
      if (clean === 0) {
        const next = { ...prev };
        delete next[productId];
        return next;
      }
      return { ...prev, [productId]: clean };
    });
  };

  const runAvailabilityCheck = async () => {
    if (!serviceId || !eventDate) {
      setStepError('অনুগ্রহ করে সার্ভিস এবং শুরুর তারিখ নির্বাচন করুন');
      return false;
    }
    if (isPastDate(eventDate, getTodayISO())) {
      setStepError('অতীতের কোনো তারিখ নির্বাচন করা যাবে না');
      return false;
    }
    if (endDate && endDate < eventDate) {
      setStepError('শেষ তারিখ অবশ্যই শুরুর তারিখের সমান বা তার পরে হতে হবে');
      return false;
    }
    if (startTime >= endTime) {
      setStepError('ইভেন্ট শেষ হওয়ার সময় শুরুর সময়ের চেয়ে পরে হতে হবে');
      return false;
    }
    setCheckingAvail(true);
    setStepError('');
    try {
      const res = await apiFetch<{ available: boolean; reason_bn: string }>('/api/availability/check', {
        method: 'POST',
        body: JSON.stringify({
          service_id: serviceId,
          event_date: eventDate,
          end_date: effectiveEndDate,
          start_time: startTime,
          end_time: endTime,
        }),
      });
      setAvailabilityCheck({ checked: true, available: res.available, reason_bn: res.reason_bn });
      return res.available;
    } catch (err) {
      setAvailabilityCheck({
        checked: true,
        available: false,
        reason_bn: err instanceof Error ? err.message : 'প্রাপ্যতা যাচাই ব্যর্থ হয়েছে',
      });
      return false;
    } finally {
      setCheckingAvail(false);
    }
  };

  const handleNext = async () => {
    setStepError('');
    if (currentStepId === 'service') {
      if (!serviceId) {
        setStepError('অনুগ্রহ করে একটি সার্ভিস নির্বাচন করুন');
        return;
      }
      setCurrentStepId('package');
    } else if (currentStepId === 'package') {
      if (isCustomPackage) {
        setCurrentStepId('custom_products');
      } else {
        setCurrentStepId('datetime');
      }
    } else if (currentStepId === 'custom_products') {
      if (customCalculation.items.length === 0) {
        setStepError('অনুগ্রহ করে কমপক্ষে ১টি প্রোডাক্টের সংখ্যা যোগ করে সেভ করুন');
        return;
      }
      setCustomSaved(true);
      setCurrentStepId('datetime');
    } else if (currentStepId === 'datetime') {
      if (!eventDate) {
        setStepError('অনুগ্রহ করে ক্যালেন্ডার থেকে শুরুর তারিখ নির্বাচন করুন');
        return;
      }
      if (endDate && endDate < eventDate) {
        setStepError('শেষ তারিখ অবশ্যই শুরুর তারিখের সমান বা তার পরে হতে হবে');
        return;
      }
      if (startTime >= endTime) {
        setStepError('শেষ হওয়ার সময় শুরুর সময়ের চেয়ে পরে হতে হবে');
        return;
      }
      setCurrentStepId('availability');
      await runAvailabilityCheck();
    } else if (currentStepId === 'availability') {
      if (!availabilityCheck.checked || !availabilityCheck.available) {
        const ok = await runAvailabilityCheck();
        if (!ok) return;
      }
      setCurrentStepId('event_info');
    } else if (currentStepId === 'event_info') {
      if (eventType.trim().length < 2 || venue.trim().length < 3) {
        setStepError('অনুগ্রহ করে ইভেন্টের ধরন ও ভেন্যু সঠিকভাবে লিখুন');
        return;
      }
      if (!guestCount || guestCount < 10) {
        setStepError('অতিথির সংখ্যা কমপক্ষে ১০ জন হতে হবে');
        return;
      }
      setCurrentStepId('customer_info');
    } else if (currentStepId === 'customer_info') {
      const parsed = bookingInputSchema.safeParse({
        service_id: serviceId,
        package_id: packageId || null,
        event_date: eventDate,
        end_date: effectiveEndDate,
        start_time: startTime,
        end_time: endTime,
        event_type: eventType,
        venue,
        guest_count: guestCount,
        additional_notes: additionalNotes,
        customer_name: customerName,
        customer_phone: customerPhone,
        customer_whatsapp: customerWhatsapp || customerPhone,
        customer_email: customerEmail.trim(),
        custom_items: isCustomPackage ? selectedCustomPayload : [],
      });
      if (!parsed.success) {
        setStepError(parsed.error.issues[0]?.message ?? 'গ্রাহকের তথ্য সঠিকভাবে পূরণ করুন');
        return;
      }
      setCurrentStepId('review');
    }
  };

  // On step change scroll to the form card; otherwise the new step stays below the fold on phones
  useEffect(() => {
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    stepCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, [currentStepId]);

  const handlePrev = () => {
    setStepError('');
    if (currentStepIndex > 0) {
      setCurrentStepId(visibleSteps[currentStepIndex - 1].id);
    }
  };

  const handleFinalSubmit = async () => {
    setSubmitting(true);
    setStepError('');
    try {
      const payload = {
        service_id: serviceId,
        package_id: packageId || null,
        event_date: eventDate,
        end_date: effectiveEndDate,
        start_time: startTime,
        end_time: endTime,
        event_type: eventType,
        venue,
        guest_count: Number(guestCount),
        additional_notes: additionalNotes,
        customer_name: customerName,
        customer_phone: customerPhone,
        customer_whatsapp: customerWhatsapp || customerPhone,
        customer_email: customerEmail.trim(),
        custom_items: isCustomPackage ? selectedCustomPayload : [],
      };
      const res = await apiFetch<{ booking: SubmittedBooking }>('/api/bookings', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setSubmittedBooking(res.booking);
      setCurrentStepId('confirmed');
    } catch (err) {
      setStepError(err instanceof Error ? err.message : 'বুকিং জমা দিতে সমস্যা হয়েছে');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8">
      <div className="space-y-2">
        <p className="text-sm font-bold text-[#7C3AED]">অনলাইন ইভেন্ট বুকিং</p>
        <h1 className="font-heading text-3xl sm:text-4xl font-bold text-[#1F1930]">
          মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস — বুকিং ফর্ম
        </h1>
      </div>

      {/* Dynamic Progress Bar */}
      <nav aria-label="বুকিংয়ের ধাপসমূহ" className="bg-white rounded-xl border border-[#EDE6F5] p-3 sm:p-4">
        {/* Mobile: the 9-step pill list used 4 lines; a one-line progress bar instead */}
        <div className="sm:hidden" aria-hidden="true">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-sm font-bold text-[#7C3AED]">
              ধাপ {toBengaliDigits(currentStepIndex + 1)}/{toBengaliDigits(visibleSteps.length)}
            </span>
            <span className="text-sm font-bold text-[#1F1930] truncate">{visibleSteps[currentStepIndex]?.label}</span>
          </div>
          <div className="mt-2.5 flex gap-1">
            {visibleSteps.map((s, idx) => (
              <span
                key={s.id}
                className={`h-1.5 flex-1 rounded-full transition-colors duration-300 ${
                  idx <= currentStepIndex ? 'bg-[#7C3AED]' : 'bg-[#EDE6F5]'
                }`}
              />
            ))}
          </div>
        </div>
        <ol className="hidden sm:flex flex-wrap items-center gap-1.5 sm:gap-2" data-testid="booking-steps-bar">
          {visibleSteps.map((s, idx) => {
            const active = s.id === currentStepId;
            const done = idx < currentStepIndex || (currentStepId === 'confirmed' && s.id === 'confirmed');
            return (
              <li
                key={s.id}
                data-step-id={s.id}
                className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-semibold whitespace-nowrap transition-colors ${
                  active
                    ? 'bg-[#7C3AED] text-white'
                    : done
                    ? 'bg-[#FFF1F8] text-[#7C3AED]'
                    : 'text-[#6B5E80]'
                }`}
              >
                <span className="font-bold tabular-nums">{toBengaliDigits(idx + 1)}.</span>
                <span>{s.label}</span>
              </li>
            );
          })}
        </ol>
      </nav>

      {/* Main Step Card */}
      <div ref={stepCardRef} key={currentStepId} className="bg-white rounded-2xl border border-[#EDE6F5] p-5 sm:p-8 space-y-6 scroll-mt-24 animate-step-in">
        {stepError && (
          <div role="alert" className="rounded-lg bg-rose-50 border border-rose-200 p-4 text-sm text-rose-800 flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{stepError}</span>
          </div>
        )}

        {/* Step: Select Service */}
        {currentStepId === 'service' && (
          <div className="space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <h2 className="font-heading text-2xl font-bold text-[#1F1930]">ধাপ ১: সার্ভিস নির্বাচন করুন</h2>
              <select
                aria-label="সার্ভিস ক্যাটাগরি ফিল্টার"
                value={selectedCategoryId}
                onChange={(e) => setSelectedCategoryId(e.target.value)}
                className="px-3.5 py-2 rounded-lg border border-[#DDD3EC] text-sm bg-white"
              >
                <option value="all">সকল ক্যাটাগরি</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name_bn}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {filteredServices.map((srv) => {
                const selected = srv.id === serviceId;
                return (
                  <button
                    key={srv.id}
                    type="button"
                    onClick={() => {
                      setServiceId(srv.id);
                      setPackageId('');
                      setCustomQuantities({});
                      setCustomSaved(false);
                      setAvailabilityCheck({ checked: false, available: false, reason_bn: '' });
                    }}
                    className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                      selected
                        ? 'border-[#7C3AED] bg-[#FFF1F8]/60 ring-2 ring-[#FF8FD0]/50'
                        : 'border-[#EDE6F5] hover:border-[#D8B4FE]'
                    }`}
                  >
                    <p className="text-xs text-[#7C3AED] font-bold">{srv.category_name_bn}</p>
                    <h3 className="font-heading text-lg font-bold text-[#1F1930] mt-1">{srv.title_bn}</h3>
                    <p className="text-xs text-[#4B445C] mt-1 line-clamp-2">{srv.short_description_bn}</p>
                    <p className="text-sm font-bold text-[#7C3AED] mt-3 tabular-nums">
                      শুরু: {formatBDT(srv.starting_price)}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* Step: Select Package */}
        {currentStepId === 'package' && activeService && (
          <div className="space-y-5">
            <h2 className="font-heading text-2xl font-bold text-[#1F1930]">
              ধাপ ২: প্যাকেজ নির্বাচন করুন ({activeService.title_bn})
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {activeService.packages.map((pkg) => {
                const selected = packageId === pkg.id;
                return (
                  <button
                    key={pkg.id}
                    type="button"
                    data-testid={`package-option-${pkg.id}`}
                    onClick={() => {
                      setPackageId(pkg.id);
                      setCustomQuantities({});
                      setCustomSaved(false);
                    }}
                    className={`text-left p-5 rounded-xl border transition-all cursor-pointer ${
                      selected
                        ? 'border-[#7C3AED] bg-[#FFF1F8]/60 ring-2 ring-[#FF8FD0]/50'
                        : 'border-[#EDE6F5] hover:border-[#D8B4FE]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <h3 className="font-heading text-lg font-bold text-[#1F1930]">{pkg.name_bn}</h3>
                      <span className="text-base font-bold text-[#7C3AED] tabular-nums">{formatBDT(pkg.price)}</span>
                    </div>
                    <p className="text-xs text-[#4B445C] mt-1">{pkg.description_bn}</p>
                    <ul className="mt-3 space-y-1 text-xs text-[#362E46]">
                      {pkg.features_bn.map((f, i) => (
                        <li key={i}>• {f}</li>
                      ))}
                    </ul>
                  </button>
                );
              })}
              <button
                type="button"
                data-testid="package-option-custom"
                onClick={() => setPackageId('')}
                className={`text-left p-5 rounded-xl border transition-all cursor-pointer ${
                  packageId === ''
                    ? 'border-[#7C3AED] bg-[#FFF1F8]/60 ring-2 ring-[#FF8FD0]/50'
                    : 'border-[#EDE6F5] hover:border-[#D8B4FE]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-heading text-lg font-bold text-[#1F1930]">কাস্টম / স্ট্যান্ডার্ড প্যাকেজ</h3>
                  <span className="text-base font-bold text-[#7C3AED] tabular-nums">
                    {formatBDT(activeService.starting_price)}+
                  </span>
                </div>
                <p className="text-xs text-[#4B445C] mt-1">
                  পরবর্তী ধাপে টেবিল, চেয়ার, স্টেইজ, গেইট, প্লেট, গ্লাস, জগ, পাতিল ইত্যাদি প্রোডাক্টের সংখ্যা ইচ্ছামতো নির্ধারণ করুন।
                </p>
              </button>
            </div>
          </div>
        )}

        {/* Step: Custom Products Selection (ONLY when Custom / Standard Package is selected) */}
        {currentStepId === 'custom_products' && (
          <div className="space-y-5" data-testid="custom-products-step">
            <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
              <div>
                <h2 className="font-heading text-2xl font-bold text-[#1F1930]">
                  ধাপ ৩: কাস্টম প্রোডাক্ট ও সরঞ্জামের সংখ্যা নির্বাচন
                </h2>
                <p className="text-sm text-[#4B445C] mt-1">
                  আপনার ইভেন্টের প্রয়োজন অনুযায়ী টেবিল, চেয়ার, স্টেইজ, গেইট, প্লেট, গ্লাস, জগ, পাতিল ও অন্যান্য সরঞ্জামের সংখ্যা যোগ করে সেভ করুন।
                </p>
              </div>
              {customSaved && (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 px-3 py-1.5 rounded-lg shrink-0">
                  <PackageCheck className="w-4 h-4" aria-hidden="true" />
                  তালিকা সেভ করা আছে
                </span>
              )}
            </div>

            {/* Search & Category Filter */}
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-[#6B5E80] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="text"
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  placeholder="প্রোডাক্ট খুঁজুন (যেমন: টেবিল, চেয়ার, স্টেইজ, গেইট, প্লেট)..."
                  aria-label="কাস্টম প্রোডাক্ট খুঁজুন"
                  className="w-full pl-9 pr-3.5 py-2 rounded-lg border border-[#DDD3EC] text-sm"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => setProductCategoryFilter('all')}
                  className={`px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                    productCategoryFilter === 'all'
                      ? 'bg-[#FF3558] text-white'
                      : 'bg-[#F8F7FA] text-[#4B445C] hover:bg-[#FFF1F8]'
                  }`}
                >
                  সবগুলো
                </button>
                {productCategories.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setProductCategoryFilter(cat)}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
                      productCategoryFilter === cat
                        ? 'bg-[#FF3558] text-white'
                        : 'bg-[#F8F7FA] text-[#4B445C] hover:bg-[#FFF1F8]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Product List */}
            {loadingProducts ? (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div key={idx} className="h-24 rounded-xl bg-[#F8F7FA] border border-[#EDE6F5] animate-pulse" />
                ))}
              </div>
            ) : filteredCustomProducts.length === 0 ? (
              <div className="p-8 text-center rounded-xl border border-[#EDE6F5] bg-[#F8F7FA] text-sm text-[#4B445C]">
                কোনো প্রোডাক্ট খুঁজে পাওয়া যায়নি।
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {filteredCustomProducts.map((prod) => {
                  const qty = customQuantities[prod.id] ?? 0;
                  const lineTotal = qty * prod.unit_price;
                  return (
                    <div
                      key={prod.id}
                      data-testid="custom-product-card"
                      className={`rounded-xl border p-4 flex flex-col justify-between gap-3 transition-colors ${
                        qty > 0
                          ? 'border-[#7C3AED] bg-[#FFF1F8]/40'
                          : 'border-[#EDE6F5] bg-white hover:border-[#D8B4FE]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <span className="text-xs font-bold text-[#7C3AED]">{prod.category_bn}</span>
                          <h3 className="font-heading text-lg font-bold text-[#1F1930]">{prod.name_bn}</h3>
                          {prod.description_bn && (
                            <p className="text-xs text-[#6B5E80] mt-0.5">{prod.description_bn}</p>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <span className="text-base font-bold text-[#7C3AED] tabular-nums block">
                            {formatBDT(prod.unit_price)}
                          </span>
                          <span className="text-xs text-[#6B5E80]">প্রতি {prod.unit_bn}</span>
                        </div>
                      </div>

                      <div className="pt-2 border-t border-[#F3EDF8] flex items-center justify-between gap-3">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            aria-label={`${prod.name_bn} কমান`}
                            onClick={() => updateProductQuantity(prod.id, qty - 1)}
                            className="w-8 h-8 rounded-lg border border-[#DDD3EC] bg-white flex items-center justify-center text-[#1F1930] hover:bg-[#FFF1F8] cursor-pointer"
                          >
                            <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <input
                            type="number"
                            min={0}
                            max={10000}
                            aria-label={`${prod.name_bn} সংখ্যা`}
                            value={qty}
                            onChange={(e) => updateProductQuantity(prod.id, Number(e.target.value))}
                            className="w-20 px-2.5 py-1.5 rounded-lg border border-[#DDD3EC] bg-white text-center text-sm font-semibold tabular-nums"
                          />
                          <button
                            type="button"
                            aria-label={`${prod.name_bn} বাড়ান`}
                            onClick={() => updateProductQuantity(prod.id, qty + 1)}
                            className="w-8 h-8 rounded-lg border border-[#DDD3EC] bg-white flex items-center justify-center text-[#1F1930] hover:bg-[#FFF1F8] cursor-pointer"
                          >
                            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                          <span className="text-xs text-[#6B5E80]">{prod.unit_bn}</span>
                        </div>

                        {qty > 0 && (
                          <span className="text-sm font-bold text-[#1F1930] tabular-nums">
                            {formatBDT(lineTotal)}
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {/* Selected Custom Items Summary Bar */}
            <div className="rounded-xl bg-[#F8F7FA] border border-[#EDE6F5] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-sm text-[#4B445C]">
                নির্বাচিত আইটেম: <strong className="text-[#1F1930] tabular-nums">{toBengaliDigits(customCalculation.items.length)}টি</strong>
                {customCalculation.items.length > 0 && (
                  <span className="block text-xs text-[#6B5E80] mt-0.5">
                    {customCalculation.items
                      .map((i) => `${i.product_name_bn} (${toBengaliDigits(i.quantity)} ${i.unit_bn})`)
                      .join(' · ')}
                  </span>
                )}
              </div>
              <div className="text-left sm:text-right shrink-0">
                <span className="text-xs text-[#6B5E80] block">কাস্টম প্রোডাক্ট মোট</span>
                <strong className="text-xl font-bold text-[#7C3AED] tabular-nums" data-testid="custom-products-total">
                  {formatBDT(customCalculation.total)}
                </strong>
              </div>
            </div>
          </div>
        )}

        {/* Step: Date & Time */}
        {currentStepId === 'datetime' && (
          <div className="space-y-5">
            <h2 className="font-heading text-2xl font-bold text-[#1F1930]">
              ধাপ {toBengaliDigits(currentStepIndex + 1)}: পছন্দসই তারিখ ও সময় নির্বাচন
            </h2>
            {isCustomPackage && customCalculation.items.length > 0 && (
              <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-xs sm:text-sm text-emerald-900 flex flex-wrap items-center justify-between gap-2">
                <span>
                  সেভকৃত কাস্টম প্রোডাক্ট: <strong>{toBengaliDigits(customCalculation.items.length)}টি আইটেম</strong> ({formatBDT(customCalculation.total)})
                </span>
                <button
                  type="button"
                  onClick={() => setCurrentStepId('custom_products')}
                  className="font-bold text-[#7C3AED] hover:underline cursor-pointer"
                >
                  প্রোডাক্ট পরিবর্তন করুন
                </button>
              </div>
            )}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
              <div className="lg:col-span-7">
                <CustomerAvailabilityCalendar
                  serviceId={serviceId || null}
                  selectedDate={eventDate}
                  endDate={effectiveEndDate}
                  onSelectDate={(d) => {
                    setEventDate(d);
                    if (!endDate || endDate < d) {
                      setEndDate(d);
                    }
                    setAvailabilityCheck({ checked: false, available: false, reason_bn: '' });
                  }}
                />
              </div>
              <div className="lg:col-span-5 space-y-4 bg-[#F8F7FA] rounded-xl p-5 border border-[#EDE6F5]">
                <div>
                  <label htmlFor="bk-date-input" className="block text-sm font-bold text-[#1F1930] mb-1">
                    শুরুর তারিখ *
                  </label>
                  <input
                    id="bk-date-input"
                    type="date"
                    min={getTodayISO()}
                    value={eventDate}
                    onChange={(e) => {
                      const val = e.target.value;
                      setEventDate(val);
                      if (!endDate || endDate < val) {
                        setEndDate(val);
                      }
                      setAvailabilityCheck({ checked: false, available: false, reason_bn: '' });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD3EC] bg-white text-sm"
                  />
                  {eventDate && (
                    <p className="text-xs font-semibold text-[#7C3AED] mt-1">{formatBengaliDate(eventDate)}</p>
                  )}
                </div>

                <div>
                  <label htmlFor="bk-end-date-input" className="block text-sm font-bold text-[#1F1930] mb-1">
                    শেষ তারিখ (একাধিক দিনের জন্য ঐচ্ছিক)
                  </label>
                  <input
                    id="bk-end-date-input"
                    type="date"
                    min={eventDate || getTodayISO()}
                    value={effectiveEndDate}
                    onChange={(e) => {
                      setEndDate(e.target.value);
                      setAvailabilityCheck({ checked: false, available: false, reason_bn: '' });
                    }}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD3EC] bg-white text-sm"
                  />
                  {eventDate && (
                    <p className="text-xs font-semibold text-[#7C3AED] mt-1">
                      {effectiveEndDate > eventDate
                        ? `মোট ${toBengaliDigits(countDaysInclusive(eventDate, effectiveEndDate))} দিন (${formatBengaliDate(effectiveEndDate)} পর্যন্ত)`
                        : 'একদিনের বুকিং'}
                    </p>
                  )}
                </div>

                <div>
                  <label htmlFor="bk-start" className="block text-sm font-bold text-[#1F1930] mb-1">
                    শুরুর সময় *
                  </label>
                  <input
                    id="bk-start"
                    type="time"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD3EC] bg-white text-sm"
                  />
                  <p className="text-xs text-[#6B5E80] mt-1">{formatBengaliTime12h(startTime)}</p>
                </div>

                <div>
                  <label htmlFor="bk-end" className="block text-sm font-bold text-[#1F1930] mb-1">
                    শেষ হওয়ার সময় *
                  </label>
                  <input
                    id="bk-end"
                    type="time"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD3EC] bg-white text-sm"
                  />
                  <p className="text-xs text-[#6B5E80] mt-1">{formatBengaliTime12h(endTime)}</p>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Step: Check Availability */}
        {currentStepId === 'availability' && (
          <div className="space-y-5">
            <h2 className="font-heading text-2xl font-bold text-[#1F1930]">
              ধাপ {toBengaliDigits(currentStepIndex + 1)}: সার্ভিস ও ইকুইপমেন্ট প্রাপ্যতা যাচাই
            </h2>
            <div className="p-6 rounded-xl border border-[#EDE6F5] bg-[#F8F7FA] space-y-4">
              <div className="text-sm text-[#4B445C] space-y-1">
                <p>সার্ভিস: <strong className="text-[#1F1930]">{activeService?.title_bn}</strong></p>
                <p>তারিখ: <strong className="text-[#1F1930]">{formatBengaliDateRange(eventDate, effectiveEndDate)}</strong></p>
                <p>সময়: <strong className="text-[#1F1930]">{formatBengaliTime12h(startTime)} – {formatBengaliTime12h(endTime)}</strong></p>
              </div>

              {checkingAvail ? (
                <p className="text-sm font-bold text-[#7C3AED]">প্রাপ্যতা ও ইকুইপমেন্ট স্টক যাচাই করা হচ্ছে...</p>
              ) : availabilityCheck.checked ? (
                <div
                  className={`p-4 rounded-lg border text-sm font-semibold ${
                    availabilityCheck.available
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-rose-50 border-rose-200 text-rose-800'
                  }`}
                >
                  {availabilityCheck.reason_bn}
                </div>
              ) : null}

              <button
                type="button"
                onClick={runAvailabilityCheck}
                disabled={checkingAvail}
                className="px-4 py-2 rounded-lg text-xs font-semibold border border-[#7C3AED] text-[#7C3AED] hover:bg-[#FFF1F8] cursor-pointer"
              >
                পুনরায় প্রাপ্যতা যাচাই করুন
              </button>
            </div>
          </div>
        )}

        {/* Step: Event Information */}
        {currentStepId === 'event_info' && (
          <div className="space-y-5">
            <h2 className="font-heading text-2xl font-bold text-[#1F1930]">
              ধাপ {toBengaliDigits(currentStepIndex + 1)}: ইভেন্টের বিস্তারিত তথ্য
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="bk-event-type" className="block text-sm font-bold text-[#1F1930] mb-1">
                  ইভেন্টের ধরন *
                </label>
                <input
                  id="bk-event-type"
                  type="text"
                  value={eventType}
                  onChange={(e) => setEventType(e.target.value)}
                  placeholder="যেমন: বিয়ে, গায়ে হলুদ, কর্পোরেট সেমিনার"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD3EC] text-sm"
                />
              </div>
              <div>
                <label htmlFor="bk-guests" className="block text-sm font-bold text-[#1F1930] mb-1">
                  অতিথির আনুমানিক সংখ্যা *
                </label>
                <input
                  id="bk-guests"
                  type="number"
                  min={10}
                  max={20000}
                  value={guestCount}
                  onChange={(e) => setGuestCount(Number(e.target.value))}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD3EC] text-sm"
                />
              </div>
            </div>
            <div>
              <label htmlFor="bk-venue" className="block text-sm font-bold text-[#1F1930] mb-1">
                ইভেন্টের স্থান / ভেন্যু *
              </label>
              <input
                id="bk-venue"
                type="text"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                placeholder="যেমন: বসুন্ধরা কনভেনশন হল-২, ঢাকা"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD3EC] text-sm"
              />
            </div>
            <div>
              <label htmlFor="bk-notes" className="block text-sm font-bold text-[#1F1930] mb-1">
                অতিরিক্ত চাহিদা বা নির্দেশনা (ঐচ্ছিক)
              </label>
              <textarea
                id="bk-notes"
                rows={3}
                value={additionalNotes}
                onChange={(e) => setAdditionalNotes(e.target.value)}
                placeholder="বিশেষ থিম কালার, ফুলের পছন্দ বা সাউন্ড রিকোয়ারমেন্ট লিখুন..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD3EC] text-sm"
              />
            </div>
          </div>
        )}

        {/* Step: Customer Information */}
        {currentStepId === 'customer_info' && (
          <div className="space-y-5">
            <h2 className="font-heading text-2xl font-bold text-[#1F1930]">
              ধাপ {toBengaliDigits(currentStepIndex + 1)}: আপনার ব্যক্তিগত ও যোগাযোগের তথ্য
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="bk-cname" className="block text-sm font-bold text-[#1F1930] mb-1">
                  পূর্ণ নাম *
                </label>
                <input
                  id="bk-cname"
                  type="text"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="আপনার পূর্ণ নাম"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD3EC] text-sm"
                />
              </div>
              <div>
                <label htmlFor="bk-cphone" className="block text-sm font-bold text-[#1F1930] mb-1">
                  মোবাইল নম্বর *
                </label>
                <input
                  id="bk-cphone"
                  type="tel"
                  value={customerPhone}
                  onChange={(e) => {
                    setCustomerPhone(e.target.value);
                    if (!customerWhatsapp) setCustomerWhatsapp(e.target.value);
                  }}
                  placeholder="017XXXXXXXX"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD3EC] text-sm"
                />
              </div>
              <div>
                <label htmlFor="bk-cwa" className="block text-sm font-bold text-[#1F1930] mb-1">
                  WhatsApp নম্বর *
                </label>
                <input
                  id="bk-cwa"
                  type="tel"
                  value={customerWhatsapp}
                  onChange={(e) => setCustomerWhatsapp(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD3EC] text-sm"
                />
              </div>
              <div>
                <label htmlFor="bk-cemail" className="block text-sm font-bold text-[#1F1930] mb-1">
                  ইমেইল ঠিকানা (ঐচ্ছিক)
                </label>
                <input
                  id="bk-cemail"
                  type="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="example@email.com (না দিলেও চলবে)"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD3EC] text-sm"
                />
              </div>
            </div>
          </div>
        )}

        {/* Step: Review Summary */}
        {currentStepId === 'review' && (
          <div className="space-y-5">
            <h2 className="font-heading text-2xl font-bold text-[#1F1930]">
              ধাপ {toBengaliDigits(currentStepIndex + 1)}: বুকিং তথ্য পর্যালোচনা করুন
            </h2>
            <div className="rounded-xl bg-[#F8F7FA] border border-[#EDE6F5] p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              <div>
                <span className="text-[#6B5E80] block">সার্ভিস</span>
                <strong className="text-[#1F1930]">{activeService?.title_bn}</strong>
              </div>
              <div>
                <span className="text-[#6B5E80] block">প্যাকেজ ও আনুমানিক মূল্য</span>
                <strong className="text-[#7C3AED] tabular-nums">
                  {activePackage ? activePackage.name_bn : 'কাস্টম / স্ট্যান্ডার্ড প্যাকেজ'} ({formatBDT(estimatedPrice)})
                </strong>
              </div>
              <div>
                <span className="text-[#6B5E80] block">তারিখ ও সময়</span>
                <strong className="text-[#1F1930]">
                  {formatBengaliDateRange(eventDate, effectiveEndDate)} · {formatBengaliTime12h(startTime)} – {formatBengaliTime12h(endTime)}
                </strong>
              </div>
              <div>
                <span className="text-[#6B5E80] block">ভেন্যু ও অতিথি</span>
                <strong className="text-[#1F1930]">
                  {venue} ({toBengaliDigits(guestCount)} জন)
                </strong>
              </div>
              <div>
                <span className="text-[#6B5E80] block">গ্রাহকের নাম</span>
                <strong className="text-[#1F1930]">{customerName}</strong>
              </div>
              <div>
                <span className="text-[#6B5E80] block">মোবাইল ও WhatsApp</span>
                <strong className="text-[#1F1930] tabular-nums">
                  {toBengaliDigits(customerPhone)} / {toBengaliDigits(customerWhatsapp || customerPhone)}
                </strong>
              </div>
              <div>
                <span className="text-[#6B5E80] block">ইমেইল</span>
                <strong className="text-[#1F1930]">{customerEmail.trim() || 'প্রদান করা হয়নি'}</strong>
              </div>
            </div>

            {isCustomPackage && customCalculation.items.length > 0 && (
              <div className="rounded-xl border border-[#EDE6F5] overflow-hidden">
                <div className="bg-[#FFF1F8]/60 px-4 py-2.5 border-b border-[#EDE6F5] text-xs font-bold text-[#1F1930]">
                  নির্বাচিত কাস্টম প্রোডাক্ট তালিকা
                </div>
                <div className="divide-y divide-[#F3EDF8] text-sm">
                  {customCalculation.items.map((item) => (
                    <div key={item.product_id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <span className="text-[#1F1930]">
                        {item.product_name_bn} × {toBengaliDigits(item.quantity)} {item.unit_bn} ({formatBDT(item.unit_price)})
                      </span>
                      <strong className="text-[#7C3AED] tabular-nums">{formatBDT(item.line_total)}</strong>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <p className="text-xs text-[#5E5470]">
              বিঃদ্রঃ: আবেদন জমা দেওয়ার পর বুকিংটির প্রাথমিক অবস্থা <strong>পেন্ডিং (অপেক্ষমাণ)</strong> হিসেবে সংরক্ষিত হবে। আমাদের টিম যাচাই করে আপনাকে কনফার্মেশন জানাবে।
            </p>
          </div>
        )}

        {/* Step: Confirmed Submission */}
        {currentStepId === 'confirmed' && submittedBooking && (
          <div className="space-y-6 text-center sm:text-left" data-testid="booking-confirmed">
            <div className="flex flex-col sm:flex-row items-center gap-4 pb-5 border-b border-[#EDE6F5]">
              <div className="w-14 h-14 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0 animate-pop">
                <CheckCircle2 className="w-8 h-8" />
              </div>
              <div>
                <h2 className="font-heading text-2xl sm:text-3xl font-bold text-[#1F1930]">
                  আপনার বুকিং আবেদন সফলভাবে গৃহীত হয়েছে!
                </h2>
                <p className="text-sm text-[#4B445C] mt-1">
                  মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিসে আপনার বুকিং আইডি: <strong className="text-[#7C3AED]">{submittedBooking.booking_code}</strong> · অবস্থা: <strong className="text-amber-700">পেন্ডিং</strong>
                </p>
              </div>
            </div>

            <div className="rounded-xl bg-[#FFF1F8]/60 border border-[#F7B6DC] p-5 grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm text-left">
              <div>
                <span className="text-[#6B5E80] block">সার্ভিস</span>
                <strong>{submittedBooking.service_title_bn}</strong>
              </div>
              <div>
                <span className="text-[#6B5E80] block">প্যাকেজ ও আনুমানিক বিল</span>
                <strong className="text-[#7C3AED] tabular-nums">
                  {submittedBooking.package_name_bn} ({formatBDT(submittedBooking.estimated_total)})
                </strong>
              </div>
              <div>
                <span className="text-[#6B5E80] block">ইভেন্টের তারিখ ও সময়</span>
                <strong>
                  {formatBengaliDateRange(submittedBooking.event_date, submittedBooking.end_date)} · {formatBengaliTime12h(submittedBooking.start_time)} – {formatBengaliTime12h(submittedBooking.end_time)}
                </strong>
              </div>
              <div>
                <span className="text-[#6B5E80] block">ভেন্যু</span>
                <strong>{submittedBooking.venue}</strong>
              </div>
            </div>

            {submittedBooking.custom_items && submittedBooking.custom_items.length > 0 && (
              <div className="rounded-xl border border-[#EDE6F5] overflow-hidden text-left">
                <div className="bg-[#F8F7FA] px-4 py-2.5 border-b border-[#EDE6F5] text-xs font-bold text-[#1F1930]">
                  সংরক্ষিত কাস্টম প্রোডাক্টসমূহ
                </div>
                <div className="divide-y divide-[#F3EDF8] text-sm">
                  {submittedBooking.custom_items.map((item) => (
                    <div key={item.id} className="px-4 py-2.5 flex items-center justify-between gap-3">
                      <span>
                        {item.product_name_bn} × {toBengaliDigits(item.quantity)} {item.unit_bn}
                      </span>
                      <strong className="text-[#7C3AED] tabular-nums">{formatBDT(item.line_total)}</strong>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-3 pt-2">
              <a
                href={buildWhatsAppUrl(
                  settings?.whatsapp_number || '8801711000000',
                  `আসসালামু আলাইকুম, আমি মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিসে একটি বুকিং আবেদন করেছি।\nবুকিং আইডি: ${submittedBooking.booking_code}\nসার্ভিস: ${submittedBooking.service_title_bn}\nতারিখ: ${formatBengaliDateRange(submittedBooking.event_date, submittedBooking.end_date)}\nভেন্যু: ${submittedBooking.venue}`
                )}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-5 py-3 rounded-lg text-sm font-semibold text-white bg-[#16A34A] hover:bg-[#15803D]"
              >
                <MessageCircle className="w-4 h-4" aria-hidden="true" />
                <span>WhatsApp-এ বুকিং তথ্য পাঠান</span>
              </a>
              <button
                type="button"
                onClick={() => navigate('/booking-status')}
                className="px-5 py-3 rounded-lg text-sm font-semibold border border-[#E2D6F3] text-[#1F1930] hover:bg-[#F8F7FA] cursor-pointer"
              >
                বুকিং স্ট্যাটাস দেখুন
              </button>
              <button
                type="button"
                onClick={() => navigate('/')}
                className="px-5 py-3 rounded-lg text-sm font-semibold text-[#7C3AED] hover:underline cursor-pointer"
              >
                হোমপেজে ফিরে যান
              </button>
            </div>
          </div>
        )}

        {/* Step Navigation Buttons */}
        {currentStepId !== 'confirmed' && (
          <div className="sticky bottom-0 z-30 -mx-5 -mb-5 px-5 pt-3 pb-safe sm:static sm:mx-0 sm:mb-0 sm:p-0 sm:pt-6 bg-white/95 backdrop-blur sm:bg-transparent border-t border-[#EDE6F5] flex items-center justify-between gap-3 rounded-b-2xl">
            <button
              type="button"
              disabled={currentStepIndex === 0}
              onClick={handlePrev}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-3 min-h-12 rounded-lg text-sm font-bold border border-[#E2D6F3] text-[#1F1930] hover:bg-[#F8F7FA] disabled:opacity-40 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
              <span>পূর্ববর্তী ধাপ</span>
            </button>

            {currentStepId !== 'review' ? (
              <button
                type="button"
                data-testid="booking-next-btn"
                onClick={handleNext}
                disabled={checkingAvail}
                className="inline-flex items-center justify-center gap-1.5 px-6 py-3 min-h-12 rounded-lg text-sm font-bold text-white bg-[#FF3558] flex-1 sm:flex-none hover:bg-[#E11D48] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <span>
                  {currentStepId === 'custom_products'
                    ? 'সেভ করে তারিখ ও সময়ে যান'
                    : 'পরবর্তী ধাপ'}
                </span>
                <ChevronRight className="w-4 h-4" aria-hidden="true" />
              </button>
            ) : (
              <button
                type="button"
                data-testid="booking-submit-btn"
                onClick={handleFinalSubmit}
                disabled={submitting}
                className="inline-flex items-center justify-center gap-2 px-6 py-3 min-h-12 rounded-lg text-sm font-bold text-white bg-[#FF3558] flex-1 sm:flex-none hover:bg-[#E11D48] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                <span>{submitting ? 'জমা দেওয়া হচ্ছে...' : 'বুকিং আবেদন নিশ্চিত করুন'}</span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
