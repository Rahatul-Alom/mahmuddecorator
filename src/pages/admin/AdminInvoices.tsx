import React, { useEffect, useState } from 'react';
import { Download, Plus, Printer, Wallet, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../utils/api';
import {
  formatBDT,
  formatBengaliDate,
  formatBengaliDateRange,
  PAYMENT_METHOD_LABELS,
  PAYMENT_STATUS_META,
  PAYMENT_TYPE_LABELS,
  toBengaliDigits,
} from '../../utils/bengali';
import type { Booking, Invoice, Payment, PaymentMethod } from '../../types';

export function AdminInvoices() {
  const { adminToken, settings } = useApp();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [tab, setTab] = useState<'invoices' | 'payments'>('invoices');

  const [createOpen, setCreateOpen] = useState(false);
  const [bookingId, setBookingId] = useState('');
  const [addCharges, setAddCharges] = useState(0);
  const [discount, setDiscount] = useState(0);
  const [invNotes, setInvNotes] = useState('');

  const [payModalInv, setPayModalInv] = useState<Invoice | null>(null);
  const [payAmount, setPayAmount] = useState(0);
  const [payType, setPayType] = useState<'advance' | 'partial' | 'final' | 'refund'>('advance');
  const [payMethod, setPayMethod] = useState<PaymentMethod>('cash');
  const [payRef, setPayRef] = useState('');
  const [payNotes, setPayNotes] = useState('');

  const [printInv, setPrintInv] = useState<Invoice | null>(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const loadAll = () => {
    if (!adminToken) return;
    Promise.all([
      apiFetch<Invoice[]>('/api/admin/invoices', {}, adminToken),
      apiFetch<Payment[]>('/api/admin/payments', {}, adminToken),
      apiFetch<Booking[]>('/api/admin/bookings', {}, adminToken),
    ])
      .then(([invs, pays, bks]) => {
        setInvoices(invs);
        setPayments(pays);
        setBookings(bks);
        if (!bookingId && bks.length > 0) setBookingId(bks[0].id);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadAll();
  }, [adminToken]);

  const handleCreateInvoice = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setErr('');
    try {
      const res = await apiFetch<{ invoice_number: string }>(
        '/api/admin/invoices',
        {
          method: 'POST',
          body: JSON.stringify({
            booking_id: bookingId,
            additional_charges: Number(addCharges),
            discount: Number(discount),
            notes_bn: invNotes,
          }),
        },
        adminToken
      );
      setCreateOpen(false);
      setMsg(`ইনভয়েস (${res.invoice_number}) সফলভাবে সংরক্ষিত হয়েছে।`);
      loadAll();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'ইনভয়েস তৈরি ব্যর্থ হয়েছে');
    }
  };

  const handleAddPayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken || !payModalInv) return;
    setErr('');
    try {
      await apiFetch(
        '/api/admin/payments',
        {
          method: 'POST',
          body: JSON.stringify({
            invoice_id: payModalInv.id,
            amount: Number(payAmount),
            payment_type: payType,
            payment_method: payMethod,
            reference: payRef,
            notes_bn: payNotes,
          }),
        },
        adminToken
      );
      setPayModalInv(null);
      setPayRef('');
      setPayNotes('');
      setMsg('পেমেন্ট সফলভাবে রেকর্ড করা হয়েছে ও বকেয়া স্বয়ংক্রিয়ভাবে হালনাগাদ হয়েছে।');
      loadAll();
    } catch (error) {
      setErr(error instanceof Error ? error.message : 'পেমেন্ট রেকর্ড ব্যর্থ হয়েছে');
    }
  };

  const downloadPdf = async (inv: Invoice) => {
    if (!adminToken) return;
    const res = await fetch(`/api/admin/invoices/${inv.id}/pdf`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (!res.ok) return;
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${inv.invoice_number}.pdf`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="no-print flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#1F1930]">ইনভয়েস ও পেমেন্ট ব্যবস্থাপনা</h1>
          <p className="text-sm text-[#6B5E80]">বুকিং ইনভয়েস তৈরি, পিডিএফ ডাউনলোড এবং অগ্রিম ও বকেয়া পেমেন্ট ট্র্যাক করুন।</p>
        </div>
        <button
          type="button"
          onClick={() => setCreateOpen(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg text-sm font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] transition-colors cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>ইনভয়েস তৈরি / হালনাগাদ</span>
        </button>
      </div>

      {msg && <div className="no-print p-3.5 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">{msg}</div>}
      {err && <div className="no-print p-3.5 rounded-lg bg-rose-50 border border-rose-200 text-sm text-rose-800">{err}</div>}

      {/* Tabs */}
      <div className="no-print flex items-center gap-2 border-b border-[#EDE6F5] pb-3">
        <button
          type="button"
          onClick={() => setTab('invoices')}
          className={`px-4 py-2 rounded-lg text-sm font-bold cursor-pointer ${
            tab === 'invoices' ? 'bg-[#FF3558] text-white' : 'bg-white border border-[#EDE6F5] text-[#4B445C]'
          }`}
        >
          ইনভয়েস তালিকা ({toBengaliDigits(invoices.length)})
        </button>
        <button
          type="button"
          onClick={() => setTab('payments')}
          className={`px-4 py-2 rounded-lg text-sm font-bold cursor-pointer ${
            tab === 'payments' ? 'bg-[#FF3558] text-white' : 'bg-white border border-[#EDE6F5] text-[#4B445C]'
          }`}
        >
          পেমেন্ট হিস্টোরি ({toBengaliDigits(payments.length)})
        </button>
      </div>

      {tab === 'invoices' ? (
        <div className="no-print bg-white rounded-xl border border-[#EDE6F5] overflow-hidden">
          <div className="overflow-x-auto">
            <table data-stack className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F8F7FA] border-b border-[#EDE6F5] text-xs font-semibold text-[#5E5470]">
                  <th className="py-3 px-4">ইনভয়েস নং</th>
                  <th className="py-3 px-4">গ্রাহক ও বুকিং</th>
                  <th className="py-3 px-4 text-right">মোট বিল</th>
                  <th className="py-3 px-4 text-right">পরিশোধিত</th>
                  <th className="py-3 px-4 text-right">বকেয়া</th>
                  <th className="py-3 px-4">অবস্থা</th>
                  <th className="py-3 px-4 text-right">অ্যাকশন</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3EDF8]">
                {invoices.map((inv) => {
                  const st = PAYMENT_STATUS_META[inv.payment_status];
                  return (
                    <tr key={inv.id}>
                      <td className="py-3 px-4 font-bold text-[#7C3AED] tabular-nums">{inv.invoice_number}</td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#1F1930]">{inv.customer_name}</p>
                        <p className="text-xs text-[#6B5E80]">
                          {inv.booking_code} · {formatBengaliDateRange(inv.event_date, inv.end_date)}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums font-semibold">{formatBDT(inv.total_amount)}</td>
                      <td className="py-3 px-4 text-right tabular-nums text-emerald-700 font-semibold">
                        {formatBDT(inv.paid_amount)}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums text-rose-700 font-bold">
                        {formatBDT(inv.due_amount)}
                      </td>
                      <td className="py-3 px-4">
                        <span className={`px-2.5 py-1 rounded border text-xs font-semibold ${st.bg} ${st.text} ${st.border}`}>
                          {st.label}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setPayModalInv(inv);
                              setPayAmount(inv.due_amount > 0 ? inv.due_amount : 5000);
                              setPayType(inv.paid_amount === 0 ? 'advance' : 'final');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold bg-emerald-600 text-white hover:bg-emerald-700 cursor-pointer"
                          >
                            <Wallet className="w-3.5 h-3.5" />
                            <span>পেমেন্ট যোগ</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => downloadPdf(inv)}
                            title="PDF ডাউনলোড"
                            aria-label={`${inv.invoice_number} পিডিএফ ডাউনলোড`}
                            className="p-1.5 rounded-lg border border-[#E2D6F3] text-[#7C3AED] hover:bg-[#FFF1F8] cursor-pointer"
                          >
                            <Download className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setPrintInv(inv)}
                            title="প্রিন্ট প্রিভিউ"
                            aria-label={`${inv.invoice_number} প্রিন্ট করুন`}
                            className="p-1.5 rounded-lg border border-[#E2D6F3] text-[#1F1930] hover:bg-[#F8F7FA] cursor-pointer"
                          >
                            <Printer className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="no-print bg-white rounded-xl border border-[#EDE6F5] overflow-hidden">
          <div className="overflow-x-auto">
            <table data-stack className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#F8F7FA] border-b border-[#EDE6F5] text-xs font-semibold text-[#5E5470]">
                  <th className="py-3 px-4">তারিখ</th>
                  <th className="py-3 px-4">ইনভয়েস ও গ্রাহক</th>
                  <th className="py-3 px-4">ধরন ও মাধ্যম</th>
                  <th className="py-3 px-4">রেফারেন্স</th>
                  <th className="py-3 px-4 text-right">পরিমাণ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#F3EDF8]">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4 text-xs">{formatBengaliDate(p.paid_at)}</td>
                    <td className="py-3 px-4">
                      <p className="font-semibold text-[#1F1930]">{p.customer_name}</p>
                      <p className="text-xs text-[#7C3AED]">{p.invoice_number} · {p.booking_code}</p>
                    </td>
                    <td className="py-3 px-4 text-xs">
                      {PAYMENT_TYPE_LABELS[p.payment_type]} · {PAYMENT_METHOD_LABELS[p.payment_method]}
                    </td>
                    <td className="py-3 px-4 text-xs text-[#6B5E80]">{p.reference || '—'}</td>
                    <td className="py-3 px-4 text-right font-bold tabular-nums text-emerald-700">{formatBDT(p.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Create Invoice Modal */}
      {createOpen && (
        <div role="dialog" aria-modal="true" className="no-print fixed inset-0 z-50 bg-[#1F1930]/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#EDE6F5] pb-3">
              <h2 className="font-heading text-xl font-bold text-[#1F1930]">ইনভয়েস তৈরি / সমন্বয়</h2>
              <button type="button" onClick={() => setCreateOpen(false)} className="p-1.5 rounded-lg border border-[#EDE6F5] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateInvoice} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold mb-1">বুকিং নির্বাচন করুন *</label>
                <select value={bookingId} onChange={(e) => setBookingId(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm bg-white">
                  {bookings.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.booking_code} — {b.customer_name} ({formatBDT(b.estimated_total)})
                    </option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">অতিরিক্ত চার্জ (৳)</label>
                  <input type="number" min={0} value={addCharges} onChange={(e) => setAddCharges(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">বিশেষ ছাড় (৳)</label>
                  <input type="number" min={0} value={discount} onChange={(e) => setDiscount(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">ইনভয়েস নোট</label>
                <input value={invNotes} onChange={(e) => setInvNotes(e.target.value)} className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
              </div>
              <button type="submit" className="w-full py-2.5 rounded-lg text-sm font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] transition-colors cursor-pointer">
                ইনভয়েস সংরক্ষণ করুন
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Record Payment Modal */}
      {payModalInv && (
        <div role="dialog" aria-modal="true" className="no-print fixed inset-0 z-50 bg-[#1F1930]/60 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#EDE6F5] pb-3">
              <div>
                <h2 className="font-heading text-xl font-bold text-[#1F1930]">পেমেন্ট রেকর্ড করুন</h2>
                <p className="text-xs text-[#6B5E80]">
                  {payModalInv.invoice_number} · বকেয়া: {formatBDT(payModalInv.due_amount)}
                </p>
              </div>
              <button type="button" onClick={() => setPayModalInv(null)} className="p-1.5 rounded-lg border border-[#EDE6F5] cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleAddPayment} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold mb-1">টাকার পরিমাণ (৳) *</label>
                <input type="number" min={1} required value={payAmount} onChange={(e) => setPayAmount(Number(e.target.value))} className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold mb-1">পেমেন্টের ধরন</label>
                  <select value={payType} onChange={(e) => setPayType(e.target.value as 'advance' | 'partial' | 'final' | 'refund')} className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm bg-white">
                    <option value="advance">অগ্রিম পেমেন্ট</option>
                    <option value="partial">আংশিক পেমেন্ট</option>
                    <option value="final">চূড়ান্ত পেমেন্ট</option>
                    <option value="refund">রিফান্ড</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-bold mb-1">পেমেন্ট মাধ্যম</label>
                  <select value={payMethod} onChange={(e) => setPayMethod(e.target.value as PaymentMethod)} className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm bg-white">
                    <option value="cash">নগদ (ক্যাশ)</option>
                    <option value="bkash">বিকাশ</option>
                    <option value="nagad">নগদ (এমএফএস)</option>
                    <option value="bank_transfer">ব্যাংক ট্রান্সফার</option>
                    <option value="other">অন্যান্য</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-xs font-bold mb-1">ট্রানজেকশন রেফারেন্স</label>
                <input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="যেমন: TrxID বা রসিদ নম্বর" className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm" />
              </div>
              <button type="submit" className="w-full py-2.5 rounded-lg text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer">
                পেমেন্ট যুক্ত করুন
              </button>
            </form>
          </div>
        </div>
      )}

      {/* Printable Invoice Modal */}
      {printInv && (
        <div role="dialog" aria-modal="true" className="fixed inset-0 z-50 bg-[#1F1930]/70 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-white rounded-2xl max-w-2xl w-full p-8 space-y-6">
            <div className="no-print flex items-center justify-between pb-3 border-b border-[#EDE6F5]">
              <span className="text-sm font-bold text-[#7C3AED]">প্রিন্ট প্রিভিউ</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg text-xs font-bold bg-[#FF3558] hover:bg-[#E11D48] text-white transition-colors cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>প্রিন্ট করুন</span>
                </button>
                <button type="button" onClick={() => setPrintInv(null)} className="p-2 rounded-lg border border-[#EDE6F5] cursor-pointer">
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="bg-[#1F1930] text-white p-6 rounded-xl flex justify-between items-start">
              <div>
                <h2 className="font-heading text-xl font-bold text-[#FF8FD0]">{settings?.business_name_bn}</h2>
                <p className="text-xs text-[#D8CFE8] mt-1">{settings?.address_bn}</p>
                <p className="text-xs text-[#D8CFE8]">{toBengaliDigits(settings?.primary_phone || '')}</p>
              </div>
              <div className="text-right">
                <p className="font-heading text-lg font-bold">ইনভয়েস</p>
                <p className="text-sm text-[#F7B6DC]">{printInv.invoice_number}</p>
                <p className="text-xs text-[#D8CFE8]">{formatBengaliDate(printInv.issued_at)}</p>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-4 text-xs border border-[#EDE6F5] rounded-xl p-4">
              <div>
                <p className="font-bold text-[#7C3AED] mb-1">গ্রাহক</p>
                <p className="font-semibold text-[#1F1930]">{printInv.customer_name}</p>
                <p>{toBengaliDigits(printInv.customer_phone)}</p>
                <p>{printInv.customer_address}</p>
              </div>
              <div>
                <p className="font-bold text-[#7C3AED] mb-1">ইভেন্ট</p>
                <p>বুকিং: {printInv.booking_code}</p>
                <p>তারিখ: {formatBengaliDateRange(printInv.event_date, printInv.end_date)}</p>
                <p>স্থান: {printInv.venue}</p>
              </div>
            </div>

            <div className="space-y-2 text-sm border-t border-[#EDE6F5] pt-4">
              <div className="flex justify-between">
                <span>মূল সার্ভিস ({printInv.service_title_bn})</span>
                <span className="tabular-nums font-semibold">{formatBDT(printInv.service_price)}</span>
              </div>
              <div className="flex justify-between">
                <span>অতিরিক্ত চার্জ</span>
                <span className="tabular-nums">{formatBDT(printInv.additional_charges)}</span>
              </div>
              <div className="flex justify-between">
                <span>ছাড় (ডিসকাউন্ট)</span>
                <span className="tabular-nums">- {formatBDT(printInv.discount)}</span>
              </div>
              <div className="flex justify-between pt-2 border-t border-[#EDE6F5] font-bold text-base">
                <span>সর্বমোট বিল</span>
                <span className="tabular-nums">{formatBDT(printInv.total_amount)}</span>
              </div>
              <div className="flex justify-between text-emerald-700 font-semibold">
                <span>পরিশোধিত</span>
                <span className="tabular-nums">{formatBDT(printInv.paid_amount)}</span>
              </div>
              <div className="flex justify-between text-rose-700 font-bold text-base">
                <span>বকেয়া</span>
                <span className="tabular-nums">{formatBDT(printInv.due_amount)}</span>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
