import React, { useEffect, useState } from 'react';
import { Plus } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../utils/api';
import { formatBDT, formatBengaliDate, toBengaliDigits } from '../../utils/bengali';
import type { Equipment } from '../../types';

interface EquipmentReservation {
  id: string;
  equipment_id: string;
  booking_code: string;
  quantity_reserved: number;
  event_date: string;
}

export function AdminEquipment() {
  const { adminToken } = useApp();
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [reservations, setReservations] = useState<EquipmentReservation[]>([]);
  const [nameBn, setNameBn] = useState('');
  const [categoryBn, setCategoryBn] = useState('সাউন্ড সিস্টেম');
  const [qty, setQty] = useState(4);
  const [price, setPrice] = useState(2500);
  const [desc, setDesc] = useState('');
  const [msg, setMsg] = useState('');

  const loadData = () => {
    if (!adminToken) return;
    apiFetch<{ equipment: Equipment[]; reservations: EquipmentReservation[] }>('/api/admin/equipment', {}, adminToken)
      .then((res) => {
        setEquipment(res.equipment);
        setReservations(res.reservations);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadData();
  }, [adminToken]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    await apiFetch(
      '/api/admin/equipment',
      {
        method: 'POST',
        body: JSON.stringify({
          name_bn: nameBn,
          category_bn: categoryBn,
          total_quantity: Number(qty),
          unit_price: Number(price),
          description_bn: desc,
        }),
      },
      adminToken
    );
    setNameBn('');
    setDesc('');
    setMsg('নতুন ইকুইপমেন্ট ইনভেন্টরিতে যুক্ত হয়েছে।');
    loadData();
  };

  const adjustQty = async (eq: Equipment, delta: number) => {
    if (!adminToken) return;
    const nextQty = Math.max(0, eq.total_quantity + delta);
    await apiFetch(
      `/api/admin/equipment/${eq.id}`,
      { method: 'PATCH', body: JSON.stringify({ total_quantity: nextQty }) },
      adminToken
    );
    loadData();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#1F1930]">ইকুইপমেন্ট ও সাউন্ড ইনভেন্টরি</h1>
        <p className="text-sm text-[#6B5E80]">স্পিকার, মাইক্রোফোন, লাইটিং ও স্টেজ উপকরণের স্টক এবং বুকিং রিজার্ভেশন নিয়ন্ত্রণ করুন।</p>
      </div>

      {msg && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">{msg}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-8 bg-white rounded-xl border border-[#EDE6F5] overflow-hidden">
          <div className="overflow-x-auto">
            <table data-stack className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F8F7FA] border-b border-[#EDE6F5] text-xs font-semibold text-[#5E5470]">
                  <th className="py-3 px-4">ইকুইপমেন্টের নাম</th>
                  <th className="py-3 px-4">বিভাগ</th>
                  <th className="py-3 px-4 text-right">দৈনিক ভাড়া</th>
                  <th className="py-3 px-4 text-center">মোট স্টক</th>
                  <th className="py-3 px-4">আসন্ন রিজার্ভেশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3EDF8]">
                {equipment.map((eq) => {
                  const resList = reservations.filter((r) => r.equipment_id === eq.id);
                  return (
                    <tr key={eq.id}>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#1F1930]">{eq.name_bn}</p>
                        <p className="text-xs text-[#6B5E80]">{eq.description_bn}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#4B445C]">{eq.category_bn}</td>
                      <td className="py-3 px-4 text-right tabular-nums font-semibold">{formatBDT(eq.unit_price)}</td>
                      <td className="py-3 px-4">
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            onClick={() => adjustQty(eq, -1)}
                            className="w-7 h-7 rounded border border-[#DDD3EC] text-xs font-bold hover:bg-[#FFF1F8] cursor-pointer"
                          >
                            -
                          </button>
                          <span className="font-bold tabular-nums w-8 text-center">{toBengaliDigits(eq.total_quantity)}</span>
                          <button
                            type="button"
                            onClick={() => adjustQty(eq, 1)}
                            className="w-7 h-7 rounded border border-[#DDD3EC] text-xs font-bold hover:bg-[#FFF1F8] cursor-pointer"
                          >
                            +
                          </button>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#4B445C]">
                        {resList.length === 0 ? (
                          <span className="text-emerald-700">সম্পূর্ণ খালি</span>
                        ) : (
                          resList.map((r) => (
                            <div key={r.id}>
                              {r.booking_code}: {toBengaliDigits(r.quantity_reserved)}টি ({formatBengaliDate(r.event_date)})
                            </div>
                          ))
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        <form onSubmit={handleAdd} className="lg:col-span-4 bg-white rounded-xl border border-[#EDE6F5] p-5 space-y-4">
          <h2 className="font-heading text-lg font-bold text-[#1F1930] flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#7C3AED]" />
            <span>নতুন ইকুইপমেন্ট যোগ</span>
          </h2>
          <div>
            <label className="block text-xs font-bold mb-1">নাম *</label>
            <input required value={nameBn} onChange={(e) => setNameBn(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">বিভাগ *</label>
            <select value={categoryBn} onChange={(e) => setCategoryBn(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm bg-white">
              <option value="সাউন্ড সিস্টেম">সাউন্ড সিস্টেম</option>
              <option value="মাইক্রোফোন">মাইক্রোফোন</option>
              <option value="লাইটিং">লাইটিং</option>
              <option value="ডেকোরেশন">ডেকোরেশন</option>
              <option value="ক্যাটারিং">ক্যাটারিং</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1">মোট সংখ্যা *</label>
              <input type="number" min={1} required value={qty} onChange={(e) => setQty(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
            </div>
            <div>
              <label className="block text-xs font-bold mb-1">ইউনিট ভাড়া (৳)</label>
              <input type="number" min={0} required value={price} onChange={(e) => setPrice(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
            </div>
          </div>
          <div>
            <label className="block text-xs font-bold mb-1">বিবরণ</label>
            <input value={desc} onChange={(e) => setDesc(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
          </div>
          <button type="submit" className="w-full py-2.5 rounded-lg text-sm font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] transition-colors cursor-pointer">
            ইনভেন্টরিতে যোগ করুন
          </button>
        </form>
      </div>
    </div>
  );
}
