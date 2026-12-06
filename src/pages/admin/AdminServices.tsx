import React, { useEffect, useRef, useState } from 'react';
import { Pencil, Plus, Trash2, Upload, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../utils/api';
import { confirmDanger, toastError, toastInfo, toastSuccess } from '../../utils/alerts';
import { ResilientImage } from '../../components/ui/ResilientImage';
import { formatBDT, toBengaliDigits } from '../../utils/bengali';
import type { Service } from '../../types';

interface FormState {
  categoryId: string;
  titleBn: string;
  shortDesc: string;
  fullDesc: string;
  price: string;
  capacity: string;
  featuresText: string;
  imageUrl: string;
}

const EMPTY_FORM: FormState = {
  categoryId: '',
  titleBn: '',
  shortDesc: '',
  fullDesc: '',
  price: '30000',
  capacity: '2',
  featuresText: '',
  imageUrl: '',
};

const DEFAULT_IMAGE = '/src/assets/images/service_wedding_decor_1796368423913.jpg';

const fieldClass =
  'w-full px-3.5 min-h-12 py-2.5 rounded-xl border border-[#DDD3EC] bg-white text-base focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20';
const labelClass = 'block text-sm font-bold text-[#1F1930] mb-1.5';

function serviceToForm(srv: Service): FormState {
  return {
    categoryId: srv.category_id,
    titleBn: srv.title_bn,
    shortDesc: srv.short_description_bn,
    fullDesc: srv.full_description_bn,
    price: String(srv.starting_price),
    capacity: String(srv.daily_capacity),
    featuresText: (srv.features_bn ?? []).join('\n'),
    imageUrl: srv.images[0]?.image_url ?? '',
  };
}

export function AdminServices() {
  const { adminToken, categories, refreshPublicData } = useApp();
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);

  // modal: null = closed, 'create' = new service, Service = editing that service
  const [modal, setModal] = useState<null | 'create' | Service>(null);
  const [form, setForm] = useState<FormState>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [err, setErr] = useState('');
  const firstFieldRef = useRef<HTMLSelectElement>(null);

  const editing = modal && modal !== 'create' ? modal : null;
  const setField = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((f) => ({ ...f, [key]: value }));

  const loadServices = () => {
    if (!adminToken) return;
    setLoading(true);
    apiFetch<Service[]>('/api/admin/services', {}, adminToken)
      .then(setServices)
      .catch((e) => toastError(e instanceof Error ? e.message : 'সার্ভিস তালিকা লোড করা যায়নি'))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadServices();
  }, [adminToken]);

  // মোডাল খোলা থাকলে: Esc দিয়ে বন্ধ, পেছনের পেজ স্ক্রল বন্ধ, প্রথম ফিল্ডে ফোকাস
  useEffect(() => {
    if (!modal) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !saving && setModal(null);
    document.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    firstFieldRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [modal, saving]);

  const openCreate = () => {
    setErr('');
    setForm({ ...EMPTY_FORM, categoryId: categories[0]?.id ?? '' });
    setModal('create');
  };

  const openEdit = (srv: Service) => {
    setErr('');
    setForm(serviceToForm(srv));
    setModal(srv);
  };

  const handleImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !adminToken) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setErr('শুধুমাত্র JPG, PNG বা WebP ছবি আপলোড করুন');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setErr('ছবির আকার ৩ মেগাবাইটের কম হতে হবে');
      return;
    }
    setUploading(true);
    setErr('');
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || '').split(',')[1] || '');
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const uploaded = await apiFetch<{ url: string }>(
        '/api/admin/upload',
        { method: 'POST', body: JSON.stringify({ filename: file.name, mimeType: file.type, dataBase64: base64 }) },
        adminToken
      );
      setField('imageUrl', uploaded.url);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'ছবি আপলোড ব্যর্থ হয়েছে');
    } finally {
      setUploading(false);
    }
  };

  const validate = (): string => {
    if (!form.categoryId) return 'একটি ক্যাটাগরি নির্বাচন করুন';
    if (form.titleBn.trim().length < 3) return 'সার্ভিসের নাম কমপক্ষে ৩ অক্ষরের হতে হবে';
    const price = Number(form.price);
    if (!Number.isFinite(price) || price < 0) return 'শুরুর মূল্য সঠিকভাবে লিখুন';
    const cap = Number(form.capacity);
    if (!Number.isInteger(cap) || cap < 1 || cap > 20) return 'দৈনিক স্লট সংখ্যা ১ থেকে ২০ এর মধ্যে হতে হবে';
    if (form.shortDesc.trim().length < 5) return 'সংক্ষিপ্ত বিবরণ কমপক্ষে ৫ অক্ষরের হতে হবে';
    if (form.fullDesc.trim().length < 10) return 'বিস্তারিত বিবরণ কমপক্ষে ১০ অক্ষরের হতে হবে';
    return '';
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || saving) return;
    const problem = validate();
    if (problem) {
      setErr(problem);
      return;
    }
    setErr('');
    setSaving(true);

    const features = form.featuresText
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);
    const payload: Record<string, unknown> = {
      category_id: form.categoryId,
      title_bn: form.titleBn.trim(),
      short_description_bn: form.shortDesc.trim(),
      full_description_bn: form.fullDesc.trim(),
      features_bn: features,
      starting_price: Number(form.price),
      daily_capacity: Number(form.capacity),
    };

    try {
      if (editing) {
        // ছবি বদলানো হলেই শুধু পাঠানো হয় — নইলে প্রতিবার সেভে একই ছবির ডুপ্লিকেট রো তৈরি হতো
        const originalImage = editing.images[0]?.image_url ?? '';
        if (form.imageUrl.trim() && form.imageUrl.trim() !== originalImage) payload.image_url = form.imageUrl.trim();
        await apiFetch(`/api/admin/services/${editing.id}`, { method: 'PATCH', body: JSON.stringify(payload) }, adminToken);
        setModal(null);
        toastSuccess('সার্ভিস এডিট সম্পন্ন হয়েছে');
      } else {
        await apiFetch(
          '/api/admin/services',
          {
            method: 'POST',
            body: JSON.stringify({
              ...payload,
              is_featured: true,
              is_active: true,
              image_url: form.imageUrl.trim() || DEFAULT_IMAGE,
            }),
          },
          adminToken
        );
        setModal(null);
        toastSuccess('নতুন সার্ভিস সফলভাবে যুক্ত করা হয়েছে');
      }
      loadServices();
      await refreshPublicData();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'সার্ভিস সংরক্ষণ করতে সমস্যা হয়েছে');
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (srv: Service) => {
    if (!adminToken) return;
    try {
      await apiFetch(
        `/api/admin/services/${srv.id}`,
        { method: 'PATCH', body: JSON.stringify({ is_active: !srv.is_active }) },
        adminToken
      );
      toastSuccess(srv.is_active ? 'সার্ভিসটি নিষ্ক্রিয় করা হয়েছে' : 'সার্ভিসটি সক্রিয় করা হয়েছে');
      loadServices();
      await refreshPublicData();
    } catch (error) {
      toastError(error instanceof Error ? error.message : 'অবস্থা পরিবর্তন করা যায়নি');
    }
  };

  const deleteService = async (srv: Service) => {
    if (!adminToken) return;
    const confirmed = await confirmDanger({
      title: 'সার্ভিসটি ডিলিট করবেন?',
      text: `"${srv.title_bn}" ডিলিট করলে এর সব প্যাকেজ ও ছবিও মুছে যাবে এবং এটি আর ফেরানো যাবে না। (এই সার্ভিসে বুকিং থাকলে মুছে না ফেলে শুধু নিষ্ক্রিয় করা হবে।)`,
    });
    if (!confirmed) return;
    try {
      const res = await apiFetch<{ ok: boolean; softDeactivated?: boolean }>(
        `/api/admin/services/${srv.id}`,
        { method: 'DELETE' },
        adminToken
      );
      if (res.softDeactivated) {
        toastInfo('এই সার্ভিসে বুকিং থাকায় মুছে না ফেলে নিষ্ক্রিয় করা হয়েছে');
      } else {
        toastSuccess('সার্ভিসটি সফলভাবে ডিলিট করা হয়েছে');
      }
      loadServices();
      await refreshPublicData();
    } catch (error) {
      toastError(error instanceof Error ? error.message : 'সার্ভিস ডিলিট করা যায়নি');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#1F1930]">সার্ভিস ও প্যাকেজ ব্যবস্থাপনা</h1>
          <p className="text-base text-[#4B445C]">নতুন সার্ভিস যোগ, এডিট, ছবি আপলোড, মূল্য ও সক্রিয় অবস্থা নিয়ন্ত্রণ করুন।</p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center justify-center gap-2 px-5 min-h-12 rounded-xl text-base font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] transition-colors cursor-pointer"
        >
          <Plus className="w-5 h-5" aria-hidden="true" />
          <span>নতুন সার্ভিস যোগ করুন</span>
        </button>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5" aria-busy="true">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="h-80 rounded-2xl skeleton" />
          ))}
        </div>
      ) : services.length === 0 ? (
        <div className="bg-white rounded-2xl border border-[#EDE6F5] p-10 text-center text-base text-[#4B445C]">
          এখনও কোনো সার্ভিস নেই। উপরের বাটনে চেপে প্রথম সার্ভিস যোগ করুন।
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {services.map((srv) => (
            <article key={srv.id} className="card-lift bg-white rounded-2xl border border-[#EDE6F5] overflow-hidden flex flex-col">
              <div className="aspect-[16/10] bg-[#F8F7FA] relative">
                <ResilientImage src={srv.images[0]?.image_url || ''} alt={srv.title_bn} className="w-full h-full object-cover" />
                {!srv.is_active && (
                  <span className="absolute top-3 left-3 px-3 py-1 rounded-lg bg-slate-900/80 text-white text-sm font-bold">নিষ্ক্রিয়</span>
                )}
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-sm">
                    <span className="text-[#7C3AED] font-bold">{srv.category_name_bn}</span>
                    <span className={srv.is_active ? 'text-emerald-700 font-bold' : 'text-slate-600 font-bold'}>
                      {srv.is_active ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                    </span>
                  </div>
                  <h2 className="font-heading text-xl font-bold text-[#1F1930] leading-snug">{srv.title_bn}</h2>
                  <p className="text-base text-[#4B445C] line-clamp-2">{srv.short_description_bn}</p>
                  <p className="text-base font-bold text-[#7C3AED] tabular-nums pt-1">
                    {formatBDT(srv.starting_price)} · {toBengaliDigits(srv.packages.length)}টি প্যাকেজ
                  </p>
                </div>

                <div className="pt-4 border-t border-[#F3EDF8] flex flex-wrap items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => toggleActive(srv)}
                    className="px-3.5 min-h-11 rounded-xl text-sm font-bold border border-[#E2D6F3] hover:bg-[#FFF1F8] cursor-pointer"
                  >
                    {srv.is_active ? 'নিষ্ক্রিয় করুন' : 'সক্রিয় করুন'}
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(srv)}
                      className="inline-flex items-center gap-1.5 px-3.5 min-h-11 rounded-xl text-sm font-bold text-[#7C3AED] bg-[#F3EAFE] hover:bg-[#E9D8FD] cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" aria-hidden="true" />
                      এডিট
                    </button>
                    <button
                      type="button"
                      aria-label={`${srv.title_bn} ডিলিট করুন`}
                      onClick={() => deleteService(srv)}
                      className="inline-flex items-center justify-center w-11 h-11 rounded-xl text-rose-700 bg-rose-50 hover:bg-rose-100 cursor-pointer"
                    >
                      <Trash2 className="w-5 h-5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Create / Edit modal */}
      {modal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="service-modal-title"
          className="fixed inset-0 z-50 bg-[#1F1930]/60 flex items-end sm:items-center justify-center sm:p-4 animate-fade-in"
          onMouseDown={(e) => e.target === e.currentTarget && !saving && setModal(null)}
        >
          <div className="bg-white sm:rounded-2xl rounded-t-3xl w-full sm:max-w-2xl max-h-[94dvh] sm:max-h-[90vh] overflow-y-auto animate-sheet-up">
            <div className="sticky top-0 z-10 bg-white flex items-center justify-between gap-3 px-5 sm:px-6 py-4 border-b border-[#EDE6F5]">
              <h2 id="service-modal-title" className="font-heading text-xl sm:text-2xl font-bold text-[#1F1930]">
                {editing ? 'সার্ভিস এডিট করুন' : 'নতুন সার্ভিস যুক্ত করুন'}
              </h2>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setModal(null)}
                disabled={saving}
                className="w-11 h-11 rounded-xl border border-[#EDE6F5] hover:bg-[#F6F4FA] flex items-center justify-center cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="px-5 sm:px-6 py-5 space-y-4" noValidate>
              {err && (
                <p role="alert" className="text-base font-semibold text-rose-800 bg-rose-50 px-4 py-3 rounded-xl border border-rose-200">
                  {err}
                </p>
              )}

              <div>
                <label htmlFor="sv-cat" className={labelClass}>
                  ক্যাটাগরি *
                </label>
                <select
                  id="sv-cat"
                  ref={firstFieldRef}
                  value={form.categoryId}
                  onChange={(e) => setField('categoryId', e.target.value)}
                  className={fieldClass}
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name_bn}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="sv-title" className={labelClass}>
                  সার্ভিসের নাম (বাংলা) *
                </label>
                <input id="sv-title" value={form.titleBn} onChange={(e) => setField('titleBn', e.target.value)} maxLength={200} className={fieldClass} />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="sv-price" className={labelClass}>
                    শুরুর মূল্য (টাকা) *
                  </label>
                  <input
                    id="sv-price"
                    type="number"
                    inputMode="numeric"
                    min={0}
                    value={form.price}
                    onChange={(e) => setField('price', e.target.value)}
                    className={fieldClass}
                  />
                </div>
                <div>
                  <label htmlFor="sv-cap" className={labelClass}>
                    দৈনিক স্লট সংখ্যা
                  </label>
                  <input
                    id="sv-cap"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={20}
                    value={form.capacity}
                    onChange={(e) => setField('capacity', e.target.value)}
                    className={fieldClass}
                  />
                </div>
              </div>

              <div>
                <label htmlFor="sv-short" className={labelClass}>
                  সংক্ষিপ্ত বিবরণ *
                </label>
                <input id="sv-short" value={form.shortDesc} onChange={(e) => setField('shortDesc', e.target.value)} maxLength={300} className={fieldClass} />
                <p className="mt-1 text-sm text-[#5E5470]">সার্ভিস কার্ড ও গুগল সার্চের বিবরণে এটি দেখানো হয়।</p>
              </div>

              <div>
                <label htmlFor="sv-full" className={labelClass}>
                  বিস্তারিত বিবরণ *
                </label>
                <textarea id="sv-full" rows={4} value={form.fullDesc} onChange={(e) => setField('fullDesc', e.target.value)} maxLength={5000} className={`${fieldClass} resize-y`} />
              </div>

              <div>
                <label htmlFor="sv-feat" className={labelClass}>
                  বৈশিষ্ট্যসমূহ (প্রতি লাইনে একটি)
                </label>
                <textarea
                  id="sv-feat"
                  rows={5}
                  value={form.featuresText}
                  onChange={(e) => setField('featuresText', e.target.value)}
                  placeholder={'তাজা ফুলের স্টেজ সজ্জা\nক্রিস্টাল ঝাড়বাতি\nপ্রফেশনাল লাইটিং'}
                  className={`${fieldClass} resize-y`}
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="sv-img" className={labelClass}>
                  ছবি আপলোড অথবা ইউআরএল
                </label>
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <label className="inline-flex items-center justify-center gap-2 px-4 min-h-12 rounded-xl border border-[#DDD3EC] text-base font-bold cursor-pointer hover:bg-[#FFF1F8] shrink-0">
                    <Upload className="w-4 h-4" aria-hidden="true" />
                    <span>{uploading ? 'আপলোড হচ্ছে...' : 'ছবি আপলোড'}</span>
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleImageFile} className="sr-only" />
                  </label>
                  <input
                    id="sv-img"
                    type="text"
                    value={form.imageUrl}
                    onChange={(e) => setField('imageUrl', e.target.value)}
                    placeholder="অথবা ছবির ইউআরএল দিন"
                    className={fieldClass}
                  />
                </div>
                {form.imageUrl && (
                  <div className="w-32 aspect-[16/10] rounded-lg overflow-hidden border border-[#EDE6F5] bg-[#F8F7FA]">
                    <ResilientImage src={form.imageUrl} alt="নির্বাচিত ছবির প্রিভিউ" className="w-full h-full object-cover" />
                  </div>
                )}
              </div>

              <div className="sticky bottom-0 -mx-5 sm:-mx-6 px-5 sm:px-6 py-4 bg-white/95 backdrop-blur border-t border-[#EDE6F5] flex flex-col-reverse sm:flex-row gap-3 pb-safe">
                <button
                  type="button"
                  onClick={() => setModal(null)}
                  disabled={saving}
                  className="px-6 min-h-12 rounded-xl text-base font-bold border border-[#DDD3EC] hover:bg-[#F6F4FA] cursor-pointer"
                >
                  বাতিল
                </button>
                <button
                  type="submit"
                  disabled={saving || uploading}
                  className="flex-1 min-h-12 rounded-xl text-base font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] disabled:opacity-60 disabled:cursor-not-allowed transition-colors cursor-pointer"
                >
                  {saving ? 'সংরক্ষণ হচ্ছে...' : editing ? 'পরিবর্তন সংরক্ষণ করুন' : 'সার্ভিস সংরক্ষণ করুন'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
