import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Upload, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../utils/api';
import { ResilientImage } from '../../components/ui/ResilientImage';
import { formatBDT, toBengaliDigits } from '../../utils/bengali';
import type { Service } from '../../types';

export function AdminServices() {
  const { adminToken, categories, refreshPublicData } = useApp();
  const [services, setServices] = useState<Service[]>([]);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);

  const [titleBn, setTitleBn] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [shortDesc, setShortDesc] = useState('');
  const [fullDesc, setFullDesc] = useState('');
  const [price, setPrice] = useState(30000);
  const [capacity, setCapacity] = useState(2);
  const [imageUrl, setImageUrl] = useState('');
  const [featuresText, setFeaturesText] = useState('');
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadServices = () => {
    if (!adminToken) return;
    setLoading(true);
    apiFetch<Service[]>('/api/admin/services', {}, adminToken)
      .then(setServices)
      .catch(() => {})
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadServices();
  }, [adminToken]);

  useEffect(() => {
    if (!categoryId && categories.length > 0) setCategoryId(categories[0].id);
  }, [categories, categoryId]);

  const handleImageFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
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
        reader.onload = () => {
          const res = String(reader.result || '');
          resolve(res.split(',')[1] || '');
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });
      const uploaded = await apiFetch<{ url: string }>(
        '/api/admin/upload',
        {
          method: 'POST',
          body: JSON.stringify({ filename: file.name, mimeType: file.type, dataBase64: base64 }),
        },
        adminToken
      );
      setImageUrl(uploaded.url);
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'ছবি আপলোড ব্যর্থ হয়েছে');
    } finally {
      setUploading(false);
    }
  };

  const handleCreateService = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setErr('');
    try {
      await apiFetch(
        '/api/admin/services',
        {
          method: 'POST',
          body: JSON.stringify({
            category_id: categoryId,
            title_bn: titleBn,
            short_description_bn: shortDesc,
            full_description_bn: fullDesc,
            features_bn: featuresText
              .split('\n')
              .map((s) => s.trim())
              .filter(Boolean),
            starting_price: Number(price),
            daily_capacity: Number(capacity),
            is_featured: true,
            is_active: true,
            image_url: imageUrl || '/src/assets/images/service_wedding_decor_1796368423913.jpg',
          }),
        },
        adminToken
      );
      setModalOpen(false);
      setTitleBn('');
      setShortDesc('');
      setFullDesc('');
      setFeaturesText('');
      setImageUrl('');
      setMsg('নতুন সার্ভিস সফলভাবে যুক্ত হয়েছে।');
      loadServices();
      await refreshPublicData();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'সার্ভিস তৈরি করতে সমস্যা হয়েছে');
    }
  };

  const toggleActive = async (srv: Service) => {
    if (!adminToken) return;
    await apiFetch(
      `/api/admin/services/${srv.id}`,
      { method: 'PATCH', body: JSON.stringify({ is_active: !srv.is_active }) },
      adminToken
    );
    loadServices();
    await refreshPublicData();
  };

  const deleteService = async (id: string) => {
    if (!adminToken) return;
    await apiFetch(`/api/admin/services/${id}`, { method: 'DELETE' }, adminToken);
    loadServices();
    await refreshPublicData();
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#1F1930]">সার্ভিস ও প্যাকেজ ব্যবস্থাপনা</h1>
          <p className="text-sm sm:text-base text-[#6B5E80]">নতুন সার্ভিস যোগ, ছবি আপলোড, মূল্য ও সক্রিয় অবস্থা নিয়ন্ত্রণ করুন।</p>
        </div>
        <button
          type="button"
          onClick={() => setModalOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>নতুন সার্ভিস যোগ করুন</span>
        </button>
      </div>

      {msg && <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">{msg}</div>}

      {loading ? (
        <div className="p-8 text-center text-sm text-[#6B5E80]">সার্ভিস তালিকা লোড হচ্ছে...</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {services.map((srv) => (
            <div key={srv.id} className="bg-white rounded-xl border border-[#EDE6F5] overflow-hidden flex flex-col">
              <div className="aspect-[16/10] bg-[#F8F7FA]">
                <ResilientImage
                  src={srv.images[0]?.image_url || ''}
                  alt={srv.title_bn}
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between space-y-4">
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[#7C3AED] font-medium">{srv.category_name_bn}</span>
                    <span className={srv.is_active ? 'text-emerald-700 font-semibold' : 'text-slate-500'}>
                      {srv.is_active ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                    </span>
                  </div>
                  <h2 className="font-heading text-lg font-bold text-[#1F1930]">{srv.title_bn}</h2>
                  <p className="text-sm sm:text-base text-[#4B445C] line-clamp-2">{srv.short_description_bn}</p>
                  <p className="text-base sm:text-lg font-bold text-[#7C3AED] tabular-nums pt-1">
                    {formatBDT(srv.starting_price)} · {toBengaliDigits(srv.packages.length)}টি প্যাকেজ
                  </p>
                </div>

                <div className="pt-3 border-t border-[#F3EDF8] flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => toggleActive(srv)}
                    className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#E2D6F3] hover:bg-[#FFF1F8] cursor-pointer"
                  >
                    {srv.is_active ? 'নিষ্ক্রিয় করুন' : 'সক্রিয় করুন'}
                  </button>
                  <button
                    type="button"
                    aria-label={`${srv.title_bn} মুছুন`}
                    onClick={() => deleteService(srv.id)}
                    className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* New Service Modal */}
      {modalOpen && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-[#1F1930]/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-4">
            <div className="flex items-center justify-between pb-3 border-b border-[#EDE6F5]">
              <h2 className="font-heading text-xl font-bold text-[#1F1930]">নতুন সার্ভিস যুক্ত করুন</h2>
              <button type="button" onClick={() => setModalOpen(false)} className="p-1.5 rounded-lg border border-[#EDE6F5] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>

            {err && <p className="text-xs text-rose-700 bg-rose-50 p-2.5 rounded border border-rose-200">{err}</p>}

            <form onSubmit={handleCreateService} className="space-y-3.5">
              <div>
                <label className="block text-xs font-medium mb-1">ক্যাটাগরি *</label>
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm bg-white"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name_bn}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">সার্ভিসের নাম (বাংলা) *</label>
                <input required value={titleBn} onChange={(e) => setTitleBn(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium mb-1">শুরুর মূল্য (টাকা) *</label>
                  <input type="number" min={0} required value={price} onChange={(e) => setPrice(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-medium mb-1">দৈনিক স্লট সংখ্যা</label>
                  <input type="number" min={1} max={10} required value={capacity} onChange={(e) => setCapacity(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">সংক্ষিপ্ত বিবরণ *</label>
                <input required value={shortDesc} onChange={(e) => setShortDesc(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">বিস্তারিত বিবরণ *</label>
                <textarea required rows={3} value={fullDesc} onChange={(e) => setFullDesc(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">বৈশিষ্ট্যসমূহ (প্রতি লাইনে একটি)</label>
                <textarea rows={2} value={featuresText} onChange={(e) => setFeaturesText(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
              </div>
              <div className="space-y-2">
                <label className="block text-xs font-medium">ছবি আপলোড অথবা ইউআরএল</label>
                <div className="flex items-center gap-2">
                  <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[#DDD3EC] text-xs font-semibold cursor-pointer hover:bg-[#FFF1F8]">
                    <Upload className="w-3.5 h-3.5" />
                    <span>{uploading ? 'আপলোড হচ্ছে...' : 'ছবি আপলোড'}</span>
                    <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleImageFile} className="hidden" />
                  </label>
                  <input
                    type="text"
                    value={imageUrl}
                    onChange={(e) => setImageUrl(e.target.value)}
                    placeholder="অথবা ছবির ইউআরএল দিন"
                    className="flex-1 px-3 py-2 rounded-lg border border-[#DDD3EC] text-xs"
                  />
                </div>
              </div>
              <button
                type="submit"
                className="w-full py-2.5 rounded-lg text-sm font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] transition-colors cursor-pointer"
              >
                সার্ভিস সংরক্ষণ করুন
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
