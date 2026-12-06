import React, { useEffect, useState } from 'react';
import { Search, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../utils/api';
import { BOOKING_STATUS_META, formatBDT, formatBengaliDate, toBengaliDigits } from '../../utils/bengali';
import type { Booking, Customer } from '../../types';

export function AdminCustomers() {
  const { adminToken } = useApp();
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<{ customer: Customer; bookings: Booking[] } | null>(null);

  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editAddress, setEditAddress] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [msg, setMsg] = useState('');

  const loadCustomers = () => {
    if (!adminToken) return;
    setLoading(true);
    const qs = search ? `?q=${encodeURIComponent(search)}` : '';
    apiFetch<Customer[]>(`/api/admin/customers${qs}`, {}, adminToken)
      .then(setCustomers)
      .catch(() => setCustomers([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadCustomers();
  }, [adminToken]);

  const openCustomer = async (id: string) => {
    if (!adminToken) return;
    setMsg('');
    const res = await apiFetch<{ customer: Customer; bookings: Booking[] }>(`/api/admin/customers/${id}`, {}, adminToken);
    setDetail(res);
    setEditName(res.customer.full_name);
    setEditPhone(res.customer.phone);
    setEditAddress(res.customer.address || '');
    setEditNotes(res.customer.internal_notes || '');
  };

  const saveCustomer = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !detail) return;
    await apiFetch(
      `/api/admin/customers/${detail.customer.id}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          full_name: editName,
          phone: editPhone,
          whatsapp: detail.customer.whatsapp || editPhone,
          email: detail.customer.email || '',
          address: editAddress,
          internal_notes: editNotes,
        }),
      },
      adminToken
    );
    setMsg('কাস্টমারের তথ্য সংরক্ষিত হয়েছে।');
    loadCustomers();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#1F1930]">কাস্টমার ব্যবস্থাপনা</h1>
        <p className="text-sm text-[#6B5E80]">সকল গ্রাহকের তালিকা, যোগাযোগের তথ্য এবং বুকিং ইতিহাস।</p>
      </div>

      <div className="bg-white rounded-xl border border-[#EDE6F5] p-4 flex gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#6B5E80] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && loadCustomers()}
            placeholder="নাম, মোবাইল বা ঠিকানা দিয়ে খুঁজুন..."
            className="w-full pl-9 pr-3.5 py-2 rounded-lg border border-[#DDD3EC] text-sm"
          />
        </div>
        <button
          type="button"
          onClick={loadCustomers}
          className="px-4 py-2 rounded-lg text-sm font-bold bg-[#FF3558] hover:bg-[#E11D48] text-white transition-colors cursor-pointer"
        >
          খুঁজুন
        </button>
      </div>

      <div className="bg-white rounded-xl border border-[#EDE6F5] overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-sm text-[#6B5E80]">লোড হচ্ছে...</div>
        ) : (
          <div className="overflow-x-auto">
            <table data-stack className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F8F7FA] border-b border-[#EDE6F5] text-xs font-semibold text-[#5E5470]">
                  <th className="py-3 px-4">গ্রাহকের নাম</th>
                  <th className="py-3 px-4">মোবাইল</th>
                  <th className="py-3 px-4">ঠিকানা</th>
                  <th className="py-3 px-4 text-right">মোট বুকিং</th>
                  <th className="py-3 px-4 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3EDF8]">
                {customers.map((c) => (
                  <tr key={c.id} className="hover:bg-[#FFF1F8]/30">
                    <td className="py-3 px-4 font-semibold text-[#1F1930]">{c.full_name}</td>
                    <td className="py-3 px-4 tabular-nums">{toBengaliDigits(c.phone)}</td>
                    <td className="py-3 px-4 text-[#4B445C]">{c.address || '—'}</td>
                    <td className="py-3 px-4 text-right font-bold tabular-nums text-[#7C3AED]">
                      {toBengaliDigits(c.total_bookings ?? 0)}
                    </td>
                    <td className="py-3 px-4 text-right">
                      <button
                        type="button"
                        onClick={() => openCustomer(c.id)}
                        className="px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#E2D6F3] hover:bg-[#FFF1F8] cursor-pointer"
                      >
                        বিস্তারিত ও ইতিহাস
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {detail && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-[#1F1930]/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-2xl w-full max-h-[90vh] overflow-y-auto p-6 space-y-5">
            <div className="flex items-center justify-between pb-3 border-b border-[#EDE6F5]">
              <h2 className="font-heading text-xl font-bold text-[#1F1930]">{detail.customer.full_name}</h2>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setDetail(null)}
                className="p-1.5 rounded-lg border border-[#EDE6F5] cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {msg && <p className="text-xs text-emerald-800 bg-emerald-50 border border-emerald-200 p-2.5 rounded">{msg}</p>}

            <form onSubmit={saveCustomer} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">নাম</label>
                  <input value={editName} onChange={(e) => setEditName(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">মোবাইল</label>
                  <input value={editPhone} onChange={(e) => setEditPhone(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">ঠিকানা</label>
                <input value={editAddress} onChange={(e) => setEditAddress(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">অভ্যন্তরীণ নোট</label>
                <textarea rows={2} value={editNotes} onChange={(e) => setEditNotes(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
              </div>
              <button type="submit" className="px-4 py-2 rounded-lg text-xs font-bold bg-[#FF3558] hover:bg-[#E11D48] text-white transition-colors cursor-pointer">
                তথ্য হালনাগাদ করুন
              </button>
            </form>

            <div className="pt-3 border-t border-[#EDE6F5] space-y-2">
              <h3 className="text-sm font-bold text-[#1F1930]">বুকিং ইতিহাস ({toBengaliDigits(detail.bookings.length)})</h3>
              <div className="divide-y divide-[#F3EDF8]">
                {detail.bookings.map((b) => (
                  <div key={b.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <p className="font-semibold text-[#1F1930]">{b.booking_code} · {b.service_title_bn}</p>
                      <p className="text-[#6B5E80]">{formatBengaliDate(b.event_date)} · {b.venue}</p>
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-[#7C3AED] tabular-nums">{formatBDT(b.estimated_total)}</p>
                      <p>{BOOKING_STATUS_META[b.status].label}</p>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
