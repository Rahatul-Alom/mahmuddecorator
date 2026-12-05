import React, { useState } from 'react';
import { CheckCircle2, Clock, Mail, MapPin, MessageCircle, Phone } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../utils/api';
import { buildWhatsAppUrl, toBengaliDigits } from '../../utils/bengali';

export function ContactPage() {
  const { settings } = useApp();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const waUrl = buildWhatsAppUrl(
    settings?.whatsapp_number || '8801711000000',
    'আসসালামু আলাইকুম, আমি মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিসের সাথে যোগাযোগ করতে চাই।'
  );

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setSuccessMsg('');
    setErrorMsg('');
    try {
      const res = await apiFetch<{ message_bn: string }>('/api/contact', {
        method: 'POST',
        body: JSON.stringify({ name, phone, subject, message }),
      });
      setSuccessMsg(res.message_bn);
      setName('');
      setPhone('');
      setSubject('');
      setMessage('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'বার্তা পাঠাতে সমস্যা হয়েছে');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16">
      <div className="max-w-3xl space-y-3 mb-10">
        <p className="text-base sm:text-lg font-medium text-[#7C3AED]">যোগাযোগ</p>
        <h1 className="font-heading text-3xl sm:text-4xl font-bold text-[#1F1930]">
          আমাদের সাথে যোগাযোগ করুন
        </h1>
        <p className="text-[17px] sm:text-lg lg:text-xl text-[#4B445C] leading-relaxed">
          ইভেন্ট সংক্রান্ত যেকোনো প্রশ্ন, কাস্টম কোটেশন বা সরাসরি পরামর্শের জন্য নিচের তথ্য ও ফর্ম ব্যবহার করুন।
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Dynamic Contact Info */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white rounded-2xl border border-[#EDE6F5] p-6 space-y-5">
            <div className="flex items-start gap-3.5">
              <Phone className="w-5 h-5 text-[#7C3AED] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-sm sm:text-[15px] text-[#6B5E80]">মোবাইল নম্বর</p>
                <p className="text-base sm:text-lg font-semibold text-[#1F1930] tabular-nums">
                  {toBengaliDigits(settings?.primary_phone || '+8801711000000')}
                </p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <MessageCircle className="w-5 h-5 text-[#16A34A] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-sm sm:text-[15px] text-[#6B5E80]">WhatsApp নম্বর</p>
                <a
                  href={waUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-base sm:text-lg font-semibold text-[#15803D] hover:underline tabular-nums"
                >
                  {toBengaliDigits(settings?.whatsapp_number || '8801711000000')} (চ্যাট করুন)
                </a>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <Mail className="w-5 h-5 text-[#7C3AED] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-sm sm:text-[15px] text-[#6B5E80]">ইমেইল</p>
                <p className="text-base sm:text-lg font-medium text-[#1F1930]">{settings?.email || 'info@mahmuddecorator.com'}</p>
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <MapPin className="w-5 h-5 text-[#7C3AED] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-sm sm:text-[15px] text-[#6B5E80]">অফিসের ঠিকানা</p>
                <p className="text-base sm:text-[17px] text-[#1F1930] mt-0.5 leading-relaxed">{settings?.address_bn}</p>
                {settings?.google_maps_url && (
                  <a
                    href={settings.google_maps_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-block text-sm font-semibold text-[#7C3AED] hover:underline mt-1"
                  >
                    গুগল ম্যাপে অবস্থান দেখুন →
                  </a>
                )}
              </div>
            </div>

            <div className="flex items-start gap-3.5">
              <Clock className="w-5 h-5 text-[#7C3AED] shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <p className="text-sm sm:text-[15px] text-[#6B5E80]">কার্যদিবস ও সময়সূচি</p>
                <p className="text-base sm:text-[17px] text-[#1F1930] mt-0.5 leading-relaxed">{settings?.business_hours_bn}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Contact Form */}
        <div className="lg:col-span-7 bg-white rounded-2xl border border-[#EDE6F5] p-6 sm:p-8 space-y-5">
          <h2 className="font-heading text-2xl font-bold text-[#1F1930]">সরাসরি বার্তা পাঠান</h2>

          {successMsg && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-4 text-sm text-emerald-800 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{successMsg}</span>
            </div>
          )}
          {errorMsg && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 p-4 text-sm text-rose-800">{errorMsg}</div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="c-name" className="block text-sm font-medium text-[#1F1930] mb-1">
                  আপনার নাম *
                </label>
                <input
                  id="c-name"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="আপনার পূর্ণ নাম"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD3EC] text-sm focus:outline-none focus:border-[#7C3AED]"
                />
              </div>
              <div>
                <label htmlFor="c-phone" className="block text-sm font-medium text-[#1F1930] mb-1">
                  মোবাইল নম্বর *
                </label>
                <input
                  id="c-phone"
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="017XXXXXXXX"
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD3EC] text-sm focus:outline-none focus:border-[#7C3AED]"
                />
              </div>
            </div>

            <div>
              <label htmlFor="c-subj" className="block text-sm font-medium text-[#1F1930] mb-1">
                বিষয় *
              </label>
              <input
                id="c-subj"
                type="text"
                required
                value={subject}
                onChange={(e) => setSubject(e.target.value)}
                placeholder="যেমন: বিয়ের স্টেজ ও সাউন্ড প্যাকেজ সম্পর্কে"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD3EC] text-sm focus:outline-none focus:border-[#7C3AED]"
              />
            </div>

            <div>
              <label htmlFor="c-msg" className="block text-sm font-medium text-[#1F1930] mb-1">
                বিস্তারিত বার্তা *
              </label>
              <textarea
                id="c-msg"
                required
                rows={5}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder="আপনার ইভেন্টের তারিখ, ভেন্যু ও চাহিদা বিস্তারিত লিখুন..."
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD3EC] text-sm focus:outline-none focus:border-[#7C3AED]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-3 rounded-lg text-sm font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting ? 'পাঠানো হচ্ছে...' : 'বার্তা পাঠান'}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
