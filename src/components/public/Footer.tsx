import { Phone, Mail, MapPin, Clock, ArrowUpRight } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { toBengaliDigits } from '../../utils/bengali';

export function Footer() {
  const { navigate, settings } = useApp();

  return (
    <footer className="bg-[#1F1930] text-white border-t border-white/10">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-10">
          {/* Brand Column */}
          <div className="space-y-4">
            <h2 className="font-heading text-xl font-bold text-[#FF8FD0]">
              {settings?.business_name_bn || 'মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস'}
            </h2>
            <p className="text-sm text-[#D8CFE8] leading-relaxed">
              বিয়ে, গায়ে হলুদ, কর্পোরেট কনফারেন্স, ক্যাটারিং এবং আধুনিক লাইন অ্যারে সাউন্ড সিস্টেমের বিশ্বস্ত ও অভিজাত সমাধান।
            </p>
            <div className="flex items-center gap-4 pt-1 text-sm">
              {settings?.facebook_url && (
                <a
                  href={settings.facebook_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#F7B6DC] hover:text-white inline-flex items-center gap-1 min-h-11 font-bold transition-colors"
                >
                  ফেসবুক <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              )}
              {settings?.instagram_url && (
                <a
                  href={settings.instagram_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#D8B4FE] hover:text-white inline-flex items-center gap-1 min-h-11 font-bold transition-colors"
                >
                  ইনস্টাগ্রাম <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </a>
              )}
            </div>
          </div>

          {/* Public Links */}
          <div className="space-y-3">
            <h3 className="text-base font-bold text-white">গুরুত্বপূর্ণ লিংক</h3>
            <ul className="space-y-0.5 text-sm text-[#D8CFE8]">
              <li>
                <a
                  href="/services"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/services');
                  }}
                  className="inline-block py-2 font-semibold hover:text-[#FF8FD0] transition-colors"
                >
                  সকল সার্ভিস ও প্যাকেজ
                </a>
              </li>
              <li>
                <a
                  href="/booking"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/booking');
                  }}
                  className="inline-block py-2 font-semibold hover:text-[#FF8FD0] transition-colors"
                >
                  অনলাইন বুকিং করুন
                </a>
              </li>
              <li>
                <a
                  href="/booking-status"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/booking-status');
                  }}
                  className="inline-block py-2 font-semibold hover:text-[#FF8FD0] transition-colors"
                >
                  বুকিং স্ট্যাটাস যাচাই
                </a>
              </li>
              <li>
                <a
                  href="/gallery"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/gallery');
                  }}
                  className="inline-block py-2 font-semibold hover:text-[#FF8FD0] transition-colors"
                >
                  ইভেন্ট গ্যালারি
                </a>
              </li>
              <li>
                <a
                  href="/about"
                  onClick={(e) => {
                    e.preventDefault();
                    navigate('/about');
                  }}
                  className="inline-block py-2 font-semibold hover:text-[#FF8FD0] transition-colors"
                >
                  আমাদের সম্পর্কে
                </a>
              </li>
            </ul>
          </div>

          {/* Categories */}
          <div className="space-y-3">
            <h3 className="text-base font-bold text-white">প্রধান সেবাসমূহ</h3>
            <ul className="space-y-0.5 text-sm text-[#D8CFE8]">
              <li>ওয়েডিং ডেকোরেশন</li>
              <li>কর্পোরেট এন্ড সোশাল ইভেন্টস</li>
              <li>ক্যাটারিং সার্ভিস</li>
              <li>ফ্লোরাল ডেকোরেশন এন্ড লাইটিং</li>
              <li>পাবলিক এড্রেস ও প্রফেশনাল সাউন্ড সিস্টেম</li>
            </ul>
          </div>

          {/* Contact Info */}
          <div className="space-y-3">
            <h3 className="text-base font-bold text-white">যোগাযোগের ঠিকানা</h3>
            <ul className="space-y-3 text-sm text-[#D8CFE8]">
              <li className="flex items-start gap-2.5">
                <Phone className="w-4 h-4 text-[#FF8FD0] shrink-0 mt-0.5" aria-hidden="true" />
                <span className="tabular-nums">{toBengaliDigits(settings?.primary_phone || '+8801711000000')}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-[#FF8FD0] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{settings?.email || 'info@mahmuddecorator.com'}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <MapPin className="w-4 h-4 text-[#FF8FD0] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{settings?.address_bn || 'ধানমন্ডি, ঢাকা-১২০৫, বাংলাদেশ'}</span>
              </li>
              <li className="flex items-start gap-2.5">
                <Clock className="w-4 h-4 text-[#FF8FD0] shrink-0 mt-0.5" aria-hidden="true" />
                <span>{settings?.business_hours_bn || 'প্রতিদিন সকাল ৯:০০ - রাত ১০:০০'}</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#BFB3D4]">
          <p>{settings?.footer_text_bn || '© ২০২৬ মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস — সর্বস্বত্ব সংরক্ষিত।'}</p>
          <div className="flex items-center gap-6">
            <a
              href="/contact"
              onClick={(e) => {
                e.preventDefault();
                navigate('/contact');
              }}
              className="hover:text-white transition-colors"
            >
              সরাসরি যোগাযোগ
            </a>
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                navigate('/admin');
              }}
              className="inline-block py-2 font-semibold hover:text-[#FF8FD0] transition-colors"
            >
              অ্যাডমিন প্যানেল
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
