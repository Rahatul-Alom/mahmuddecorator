import React, { useEffect, useState } from 'react';
import { RotateCcw, Upload } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../utils/api';
import { formatBengaliDateTime } from '../../utils/bengali';
import type { WebsiteSettings } from '../../types';

export function AdminSettings() {
  const { adminToken, refreshPublicData } = useApp();
  const [form, setForm] = useState<WebsiteSettings | null>(null);
  const [audits, setAudits] = useState<Array<{ id: string; admin_email: string; action_bn: string; entity_type: string; details_bn: string; created_at: string }>>([]);
  const [messages, setMessages] = useState<Array<{ id: string; name: string; phone: string; subject: string; message: string; created_at: string }>>([]);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!adminToken) return;
    apiFetch<WebsiteSettings>('/api/admin/settings', {}, adminToken).then(setForm).catch(() => {});
    apiFetch<typeof audits>('/api/admin/audit-logs', {}, adminToken).then(setAudits).catch(() => {});
    apiFetch<typeof messages>('/api/admin/contact-messages', {}, adminToken).then(setMessages).catch(() => {});
  }, [adminToken]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !form) return;
    setErr('');
    setMsg('');
    try {
      const updated = await apiFetch<WebsiteSettings>(
        '/api/admin/settings',
        { method: 'PUT', body: JSON.stringify(form) },
        adminToken
      );
      setForm(updated);
      await refreshPublicData();
      setMsg('ওয়েবসাইট সেটিংস সফলভাবে হালনাগাদ হয়েছে।');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'সেটিংস সংরক্ষণ করা যায়নি');
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !adminToken || !form) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setErr('শুধুমাত্র JPG, PNG বা WebP লোগো ছবি আপলোড করুন');
      return;
    }
    if (file.size > 3 * 1024 * 1024) {
      setErr('লোগোর আকার ৩ মেগাবাইটের কম হতে হবে');
      return;
    }
    setUploadingLogo(true);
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
        {
          method: 'POST',
          body: JSON.stringify({ filename: file.name, mimeType: file.type, dataBase64: base64 }),
        },
        adminToken
      );
      setForm({ ...form, logo_url: uploaded.url });
      setMsg('লোগো আপলোড হয়েছে। কার্যকর করতে নিচের "সেটিংস সংরক্ষণ করুন" বাটনে ক্লিক করুন।');
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'লোগো আপলোড ব্যর্থ হয়েছে');
    } finally {
      setUploadingLogo(false);
    }
  };

  if (!form) return <div className="p-8 text-sm text-[#6B5E80]">সেটিংস লোড হচ্ছে...</div>;

  return (
    <div className="space-y-8">
      <div>
        <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#1F1930]">ওয়েবসাইট সেটিংস ও অডিট লগ</h1>
        <p className="text-sm text-[#6B5E80]">যোগাযোগের তথ্য, সোশ্যাল লিংক, এসইও ও নোটিফিকেশন পছন্দ নিয়ন্ত্রণ করুন।</p>
      </div>

      {msg && <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">{msg}</div>}
      {err && <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800">{err}</div>}

      <form onSubmit={handleSave} className="bg-white rounded-2xl border border-[#EDE6F5] p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">প্রতিষ্ঠানের নাম (বাংলা)</label>
            <input value={form.business_name_bn} onChange={(e) => setForm({ ...form, business_name_bn: e.target.value })} className="w-full px-3.5 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">লোগো টেক্সট</label>
            <input value={form.logo_text_bn} onChange={(e) => setForm({ ...form, logo_text_bn: e.target.value })} className="w-full px-3.5 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">প্রাথমিক মোবাইল নম্বর</label>
            <input value={form.primary_phone} onChange={(e) => setForm({ ...form, primary_phone: e.target.value })} className="w-full px-3.5 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">WhatsApp নম্বর (দেশের কোডসহ)</label>
            <input value={form.whatsapp_number} onChange={(e) => setForm({ ...form, whatsapp_number: e.target.value })} className="w-full px-3.5 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">অফিসিয়াল ইমেইল</label>
            <input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} className="w-full px-3.5 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">কার্যদিবস ও সময়সূচি</label>
            <input value={form.business_hours_bn} onChange={(e) => setForm({ ...form, business_hours_bn: e.target.value })} className="w-full px-3.5 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
          </div>
        </div>

        {/* Brand Logo Upload & URL */}
        <div className="rounded-xl border border-[#EDE6F5] bg-[#F8F7FA] p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <img
                src={form.logo_url || '/logo.svg'}
                alt="বর্তমান লোগো প্রিভিউ"
                className="w-12 h-12 rounded-lg object-cover border border-[#DDD3EC] bg-[#1F1930]"
              />
              <div>
                <p className="text-sm font-semibold text-[#1F1930]">প্রতিষ্ঠানের লোগো (নেভবার ও ড্যাশবোর্ড)</p>
                <p className="text-xs text-[#6B5E80]">JPG, PNG বা WebP আপলোড করুন অথবা সরাসরি লোগোর ইউআরএল দিন।</p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <label className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[#DDD3EC] bg-white text-xs font-semibold text-[#1F1930] hover:bg-[#FFF1F8] cursor-pointer">
                <Upload className="w-3.5 h-3.5 text-[#7C3AED]" />
                <span>{uploadingLogo ? 'আপলোড হচ্ছে...' : 'লোগো আপলোড'}</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" onChange={handleLogoUpload} className="hidden" />
              </label>
              <button
                type="button"
                onClick={() => setForm({ ...form, logo_url: '/logo.svg' })}
                className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-[#DDD3EC] bg-white text-xs font-medium text-[#5E5470] hover:text-[#1F1930] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>ডিফল্ট</span>
              </button>
            </div>
          </div>
          <div>
            <label htmlFor="adm-logo-url" className="block text-xs font-medium mb-1">লোগো ছবির ইউআরএল</label>
            <input
              id="adm-logo-url"
              type="text"
              value={form.logo_url || '/logo.svg'}
              onChange={(e) => setForm({ ...form, logo_url: e.target.value })}
              placeholder="/logo.svg বা https://..."
              className="w-full px-3.5 py-2 rounded-lg border border-[#DDD3EC] bg-white text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">ব্যবসার ঠিকানা</label>
          <input value={form.address_bn} onChange={(e) => setForm({ ...form, address_bn: e.target.value })} className="w-full px-3.5 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">Google Maps লিংক</label>
            <input value={form.google_maps_url} onChange={(e) => setForm({ ...form, google_maps_url: e.target.value })} className="w-full px-3.5 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Facebook লিংক</label>
            <input value={form.facebook_url} onChange={(e) => setForm({ ...form, facebook_url: e.target.value })} className="w-full px-3.5 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Instagram লিংক</label>
            <input value={form.instagram_url} onChange={(e) => setForm({ ...form, instagram_url: e.target.value })} className="w-full px-3.5 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium mb-1">SEO শিরোনাম</label>
            <input value={form.seo_title_bn} onChange={(e) => setForm({ ...form, seo_title_bn: e.target.value })} className="w-full px-3.5 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">ফুটার টেক্সট</label>
            <input value={form.footer_text_bn} onChange={(e) => setForm({ ...form, footer_text_bn: e.target.value })} className="w-full px-3.5 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1">SEO বিবরণ</label>
          <textarea rows={2} value={form.seo_description_bn} onChange={(e) => setForm({ ...form, seo_description_bn: e.target.value })} className="w-full px-3.5 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
        </div>

        <div className="flex flex-wrap gap-5 pt-2 border-t border-[#EDE6F5] text-xs font-medium">
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={form.sms_enabled} onChange={(e) => setForm({ ...form, sms_enabled: e.target.checked })} />
            <span>এসএমএস নোটিফিকেশন চালু</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={form.email_enabled} onChange={(e) => setForm({ ...form, email_enabled: e.target.checked })} />
            <span>ইমেইল নোটিফিকেশন চালু</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={form.notify_on_booking} onChange={(e) => setForm({ ...form, notify_on_booking: e.target.checked })} />
            <span>নতুন বুকিংয়ে অ্যালার্ট</span>
          </label>
          <label className="flex items-center gap-2 cursor-pointer">
            <input type="checkbox" checked={form.notify_on_confirm} onChange={(e) => setForm({ ...form, notify_on_confirm: e.target.checked })} />
            <span>কনফার্মেশনে কাস্টমার অ্যালার্ট</span>
          </label>
        </div>

        <button type="submit" className="px-6 py-2.5 rounded-lg text-sm font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] transition-colors cursor-pointer">
          সেটিংস সংরক্ষণ করুন
        </button>
      </form>

      {/* Contact Messages & Audit Logs */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white rounded-xl border border-[#EDE6F5] p-5 space-y-3">
          <h2 className="font-heading text-lg font-bold text-[#1F1930]">যোগাযোগ ফর্মের বার্তাসমূহ</h2>
          {messages.length === 0 ? (
            <p className="text-xs text-[#6B5E80]">কোনো নতুন বার্তা নেই।</p>
          ) : (
            <div className="divide-y divide-[#F3EDF8] max-h-72 overflow-y-auto">
              {messages.map((m) => (
                <div key={m.id} className="py-3 text-xs space-y-1">
                  <p className="font-bold text-[#1F1930]">{m.name} · {m.phone}</p>
                  <p className="font-medium text-[#7C3AED]">{m.subject}</p>
                  <p className="text-[#4B445C]">{m.message}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="bg-white rounded-xl border border-[#EDE6F5] p-5 space-y-3">
          <h2 className="font-heading text-lg font-bold text-[#1F1930]">অ্যাডমিন অ্যাক্টিভিটি অডিট লগ</h2>
          <div className="divide-y divide-[#F3EDF8] max-h-72 overflow-y-auto">
            {audits.slice(0, 15).map((a) => (
              <div key={a.id} className="py-2.5 text-xs space-y-0.5">
                <p className="font-semibold text-[#1F1930]">{a.action_bn}</p>
                <p className="text-[#4B445C]">{a.details_bn || a.entity_type}</p>
                <p className="text-[11px] text-[#6B5E80]">{a.admin_email} · {formatBengaliDateTime(a.created_at)}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
