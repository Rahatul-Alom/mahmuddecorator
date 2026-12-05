import React, { useEffect, useState } from 'react';
import { Check, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../utils/api';
import { formatBDT, toBengaliDigits } from '../../utils/bengali';
import type { CustomProduct } from '../../types';

const PRODUCT_CATEGORIES = [
  'ফার্নিচার ও সিটিং',
  'স্টেজ ও গেট',
  'ক্রোকারিজ ও কিচেন',
  'সাউন্ড ও লাইটিং',
  'ডেকোরেশন ও অন্যান্য',
];

export function AdminProducts() {
  const { adminToken } = useApp();
  const [products, setProducts] = useState<CustomProduct[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  // Add new product form
  const [nameBn, setNameBn] = useState('');
  const [categoryBn, setCategoryBn] = useState(PRODUCT_CATEGORIES[0]);
  const [unitBn, setUnitBn] = useState('টি');
  const [unitPrice, setUnitPrice] = useState<number>(100);
  const [descriptionBn, setDescriptionBn] = useState('');
  const [adding, setAdding] = useState(false);

  // Edit product modal/state
  const [editing, setEditing] = useState<CustomProduct | null>(null);
  const [editName, setEditName] = useState('');
  const [editCategory, setEditCategory] = useState('');
  const [editUnit, setEditUnit] = useState('');
  const [editPrice, setEditPrice] = useState<number>(0);
  const [editDesc, setEditDesc] = useState('');
  const [editActive, setEditActive] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);

  // Inline delete confirmation id
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const loadProducts = () => {
    if (!adminToken) return;
    setLoading(true);
    apiFetch<CustomProduct[]>('/api/admin/products', {}, adminToken)
      .then(setProducts)
      .catch(() => setProducts([]))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadProducts();
  }, [adminToken]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setError('');
    setMsg('');
    setAdding(true);
    try {
      await apiFetch(
        '/api/admin/products',
        {
          method: 'POST',
          body: JSON.stringify({
            name_bn: nameBn,
            category_bn: categoryBn,
            unit_bn: unitBn || 'টি',
            unit_price: Number(unitPrice),
            description_bn: descriptionBn,
            is_active: true,
          }),
        },
        adminToken
      );
      setNameBn('');
      setUnitPrice(100);
      setDescriptionBn('');
      setMsg('নতুন প্রোডাক্ট সফলভাবে যুক্ত হয়েছে।');
      loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'প্রোডাক্ট যোগ করা যায়নি');
    } finally {
      setAdding(false);
    }
  };

  const openEdit = (p: CustomProduct) => {
    setError('');
    setMsg('');
    setEditing(p);
    setEditName(p.name_bn);
    setEditCategory(p.category_bn);
    setEditUnit(p.unit_bn);
    setEditPrice(p.unit_price);
    setEditDesc(p.description_bn || '');
    setEditActive(p.is_active);
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !editing) return;
    setSavingEdit(true);
    setError('');
    setMsg('');
    try {
      await apiFetch(
        `/api/admin/products/${editing.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            name_bn: editName,
            category_bn: editCategory,
            unit_bn: editUnit,
            unit_price: Number(editPrice),
            description_bn: editDesc,
            is_active: editActive,
          }),
        },
        adminToken
      );
      setEditing(null);
      setMsg('প্রোডাক্ট ও প্রাইস সফলভাবে হালনাগাদ হয়েছে।');
      loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'আপডেট ব্যর্থ হয়েছে');
    } finally {
      setSavingEdit(false);
    }
  };

  const toggleActive = async (p: CustomProduct) => {
    if (!adminToken) return;
    setError('');
    setMsg('');
    try {
      await apiFetch(
        `/api/admin/products/${p.id}`,
        { method: 'PATCH', body: JSON.stringify({ is_active: !p.is_active }) },
        adminToken
      );
      loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'স্ট্যাটাস পরিবর্তন করা যায়নি');
    }
  };

  const handleDelete = async (id: string) => {
    if (!adminToken) return;
    setError('');
    setMsg('');
    try {
      await apiFetch(`/api/admin/products/${id}`, { method: 'DELETE' }, adminToken);
      setConfirmDeleteId(null);
      setMsg('প্রোডাক্টটি তালিকা থেকে মুছে ফেলা হয়েছে।');
      loadProducts();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'মুছে ফেলা যায়নি');
    }
  };

  const filtered = search.trim()
    ? products.filter((p) =>
        `${p.name_bn} ${p.category_bn} ${p.description_bn}`.toLowerCase().includes(search.trim().toLowerCase())
      )
    : products;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#1F1930]">
          কাস্টম প্রোডাক্ট ও প্রাইস ব্যবস্থাপনা
        </h1>
        <p className="text-sm text-[#6B5E80]">
          কাস্টম / স্ট্যান্ডার্ড প্যাকেজের প্রোডাক্টসমূহ (টেবিল, চেয়ার, স্টেইজ, গেইট, প্লেট, গ্লাস, জগ, পাতিল ইত্যাদি) এডিট, প্রাইস পরিবর্তন এবং নতুন প্রোডাক্ট যোগ করুন।
        </p>
      </div>

      {msg && <div className="p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">{msg}</div>}
      {error && <div className="p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800">{error}</div>}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Product Table */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-white rounded-xl border border-[#EDE6F5] p-3.5 flex items-center gap-3">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#6B5E80] absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="প্রোডাক্টের নাম বা বিভাগ দিয়ে খুঁজুন..."
                className="w-full pl-9 pr-3 py-2 rounded-lg border border-[#DDD3EC] text-sm"
              />
            </div>
            <span className="text-xs font-semibold text-[#6B5E80] tabular-nums shrink-0">
              মোট {toBengaliDigits(filtered.length)}টি প্রোডাক্ট
            </span>
          </div>

          <div className="bg-white rounded-xl border border-[#EDE6F5] overflow-hidden">
            {loading ? (
              <div className="p-8 text-center text-sm text-[#6B5E80]">প্রোডাক্ট তালিকা লোড হচ্ছে...</div>
            ) : filtered.length === 0 ? (
              <div className="p-8 text-center text-sm text-[#6B5E80]">কোনো প্রোডাক্ট পাওয়া যায়নি।</div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse text-sm">
                  <thead>
                    <tr className="bg-[#F8F7FA] border-b border-[#EDE6F5] text-xs font-semibold text-[#5E5470]">
                      <th className="py-3 px-4">প্রোডাক্টের নাম</th>
                      <th className="py-3 px-4">বিভাগ</th>
                      <th className="py-3 px-4 text-right">একক মূল্য (প্রাইস)</th>
                      <th className="py-3 px-4 text-center">অবস্থা</th>
                      <th className="py-3 px-4 text-right">অ্যাকশন</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F3EDF8]">
                    {filtered.map((p) => (
                      <tr key={p.id} data-testid={`admin-product-row-${p.id}`} className="hover:bg-[#FFF1F8]/25">
                        <td className="py-3 px-4">
                          <p className="font-semibold text-[#1F1930]">{p.name_bn}</p>
                          {p.description_bn && <p className="text-xs text-[#6B5E80]">{p.description_bn}</p>}
                        </td>
                        <td className="py-3 px-4 text-xs text-[#4B445C]">{p.category_bn}</td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <span className="font-bold text-[#7C3AED] tabular-nums">{formatBDT(p.unit_price)}</span>
                          <span className="text-xs text-[#6B5E80] ml-1">/ {p.unit_bn}</span>
                        </td>
                        <td className="py-3 px-4 text-center">
                          <button
                            type="button"
                            onClick={() => toggleActive(p)}
                            className={`px-2.5 py-1 rounded text-xs font-semibold border cursor-pointer ${
                              p.is_active
                                ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
                                : 'bg-slate-100 text-slate-600 border-slate-200'
                            }`}
                          >
                            {p.is_active ? 'সক্রিয়' : 'নিষ্ক্রিয়'}
                          </button>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openEdit(p)}
                              aria-label={`${p.name_bn} এডিট করুন`}
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold border border-[#E2D6F3] text-[#1F1930] hover:bg-[#FFF1F8] cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>এডিট</span>
                            </button>
                            {confirmDeleteId === p.id ? (
                              <>
                                <button
                                  type="button"
                                  onClick={() => handleDelete(p.id)}
                                  className="px-2.5 py-1.5 rounded-lg text-xs font-bold bg-rose-600 text-white hover:bg-rose-700 cursor-pointer"
                                >
                                  নিশ্চিত
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[#DDD3EC] text-[#4B445C] cursor-pointer"
                                >
                                  বাতিল
                                </button>
                              </>
                            ) : (
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(p.id)}
                                aria-label={`${p.name_bn} মুছে ফেলুন`}
                                className="p-1.5 rounded-lg border border-rose-200 text-rose-600 hover:bg-rose-50 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Add New Product Form */}
        <form
          onSubmit={handleAdd}
          data-testid="add-product-form"
          className="lg:col-span-4 bg-white rounded-xl border border-[#EDE6F5] p-5 space-y-4"
        >
          <h2 className="font-heading text-lg font-bold text-[#1F1930] flex items-center gap-2">
            <Plus className="w-4 h-4 text-[#7C3AED]" aria-hidden="true" />
            <span>নতুন প্রোডাক্ট যোগ করুন</span>
          </h2>
          <div>
            <label htmlFor="new-prod-name" className="block text-xs font-medium text-[#1F1930] mb-1">
              প্রোডাক্টের নাম *
            </label>
            <input
              id="new-prod-name"
              required
              value={nameBn}
              onChange={(e) => setNameBn(e.target.value)}
              placeholder="যেমন: ভিআইপি সোফা, সাউন্ড মিক্সার"
              className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm"
            />
          </div>
          <div>
            <label htmlFor="new-prod-cat" className="block text-xs font-medium text-[#1F1930] mb-1">
              বিভাগ *
            </label>
            <select
              id="new-prod-cat"
              value={categoryBn}
              onChange={(e) => setCategoryBn(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm bg-white"
            >
              {PRODUCT_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="new-prod-unit" className="block text-xs font-medium text-[#1F1930] mb-1">
                একক *
              </label>
              <input
                id="new-prod-unit"
                required
                value={unitBn}
                onChange={(e) => setUnitBn(e.target.value)}
                placeholder="টি / সেট / ফিট"
                className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm"
              />
            </div>
            <div>
              <label htmlFor="new-prod-price" className="block text-xs font-medium text-[#1F1930] mb-1">
                মূল্য (৳) *
              </label>
              <input
                id="new-prod-price"
                type="number"
                min={0}
                required
                value={unitPrice}
                onChange={(e) => setUnitPrice(Number(e.target.value))}
                className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm tabular-nums"
              />
            </div>
          </div>
          <div>
            <label htmlFor="new-prod-desc" className="block text-xs font-medium text-[#1F1930] mb-1">
              বিবরণ (ঐচ্ছিক)
            </label>
            <input
              id="new-prod-desc"
              value={descriptionBn}
              onChange={(e) => setDescriptionBn(e.target.value)}
              placeholder="সংক্ষিপ্ত বিবরণ লিখুন"
              className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm"
            />
          </div>
          <button
            type="submit"
            disabled={adding}
            className="w-full py-2.5 rounded-lg text-sm font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] disabled:opacity-60 transition-colors cursor-pointer"
          >
            {adding ? 'যোগ করা হচ্ছে...' : 'প্রোডাক্ট যোগ করুন'}
          </button>
        </form>
      </div>

      {/* Edit Product Modal */}
      {editing && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`${editing.name_bn} এডিট করুন`}
          className="fixed inset-0 z-50 bg-[#1F1930]/70 flex items-center justify-center p-4"
        >
          <form
            onSubmit={handleSaveEdit}
            className="bg-white rounded-2xl max-w-lg w-full p-6 space-y-4 shadow-xl"
          >
            <div className="flex items-center justify-between pb-3 border-b border-[#EDE6F5]">
              <h2 className="font-heading text-xl font-bold text-[#1F1930]">
                প্রোডাক্ট ও প্রাইস এডিট — {editing.name_bn}
              </h2>
              <button
                type="button"
                aria-label="বন্ধ করুন"
                onClick={() => setEditing(null)}
                className="w-8 h-8 rounded-lg border border-[#EDE6F5] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label htmlFor="edit-prod-name" className="block text-xs font-medium text-[#1F1930] mb-1">
                প্রোডাক্টের নাম *
              </label>
              <input
                id="edit-prod-name"
                required
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg border border-[#DDD3EC] text-sm"
              />
            </div>

            <div>
              <label htmlFor="edit-prod-cat" className="block text-xs font-medium text-[#1F1930] mb-1">
                বিভাগ *
              </label>
              <select
                id="edit-prod-cat"
                value={editCategory}
                onChange={(e) => setEditCategory(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg border border-[#DDD3EC] text-sm bg-white"
              >
                {PRODUCT_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                {!PRODUCT_CATEGORIES.includes(editCategory) && (
                  <option value={editCategory}>{editCategory}</option>
                )}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="edit-prod-unit" className="block text-xs font-medium text-[#1F1930] mb-1">
                  একক *
                </label>
                <input
                  id="edit-prod-unit"
                  required
                  value={editUnit}
                  onChange={(e) => setEditUnit(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-lg border border-[#DDD3EC] text-sm"
                />
              </div>
              <div>
                <label htmlFor="edit-prod-price" className="block text-xs font-medium text-[#1F1930] mb-1">
                  একক মূল্য (৳) *
                </label>
                <input
                  id="edit-prod-price"
                  type="number"
                  min={0}
                  required
                  value={editPrice}
                  onChange={(e) => setEditPrice(Number(e.target.value))}
                  className="w-full px-3.5 py-2 rounded-lg border border-[#DDD3EC] text-sm tabular-nums"
                />
              </div>
            </div>

            <div>
              <label htmlFor="edit-prod-desc" className="block text-xs font-medium text-[#1F1930] mb-1">
                বিবরণ
              </label>
              <input
                id="edit-prod-desc"
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                className="w-full px-3.5 py-2 rounded-lg border border-[#DDD3EC] text-sm"
              />
            </div>

            <label className="flex items-center gap-2 text-sm text-[#1F1930] cursor-pointer">
              <input
                type="checkbox"
                checked={editActive}
                onChange={(e) => setEditActive(e.target.checked)}
                className="rounded border-[#DDD3EC]"
              />
              <span>বুকিং ফর্মে সক্রিয় রাখুন</span>
            </label>

            <div className="flex items-center justify-end gap-3 pt-3 border-t border-[#EDE6F5]">
              <button
                type="button"
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-lg text-sm font-semibold border border-[#DDD3EC] text-[#1F1930] cursor-pointer"
              >
                বাতিল
              </button>
              <button
                type="submit"
                disabled={savingEdit}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-lg text-sm font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] disabled:opacity-60 transition-colors cursor-pointer"
              >
                <Check className="w-4 h-4" aria-hidden="true" />
                <span>{savingEdit ? 'সংরক্ষণ হচ্ছে...' : 'সংরক্ষণ করুন'}</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
