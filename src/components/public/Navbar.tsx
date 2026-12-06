import { useEffect, useState } from 'react';
import { Menu, X } from 'lucide-react';
import { useApp } from '../../context/AppContext';

export function Navbar() {
  const { currentPath, navigate, settings } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const pathOnly = currentPath.split('?')[0];

  // স্ক্রল করলে হেডারে ছায়া — কনটেন্ট থেকে আলাদা বোঝা যায়
  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  // Esc চাপলে মোবাইল মেনু বন্ধ
  useEffect(() => {
    if (!mobileOpen) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setMobileOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mobileOpen]);

  const links = [
    { label: 'হোম', path: '/' },
    { label: 'সার্ভিস', path: '/services' },
    { label: 'গ্যালারি', path: '/gallery' },
    { label: 'রিভিউ', path: '/reviews' },
    { label: 'যোগাযোগ', path: '/contact' },
  ];

  const handleNav = (to: string) => {
    setMobileOpen(false);
    navigate(to);
  };

  return (
    <header
      className={`sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b transition-shadow duration-300 ${
        scrolled ? 'border-transparent shadow-[0_6px_24px_-12px_rgba(31,25,48,0.25)]' : 'border-[#EDE6F5]'
      }`}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 min-h-16 py-2.5 sm:h-[72px] flex items-center justify-between gap-3 lg:gap-8">
        {/* Zone 1: Brand Logo + Bold Brand Wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleNav('/');
          }}
          className="inline-flex items-center gap-2.5 sm:gap-3 font-heading text-base sm:text-xl lg:text-2xl font-bold leading-snug text-[#1F1930] hover:text-[#7C3AED] transition-colors sm:whitespace-nowrap shrink min-w-0"
        >
          <img
            src={settings?.logo_url || '/logo.svg'}
            alt={settings?.logo_text_bn || 'মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস'}
            className="w-8 h-8 sm:w-10 sm:h-10 rounded-lg object-cover shrink-0 border border-[#EDE6F5] bg-[#1F1930]"
          />
          <span className="truncate sm:overflow-visible">
            {settings?.logo_text_bn || 'মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস'}
          </span>
        </a>

        {/* Zone 2: 5 single-line navigation links */}
        <nav className="hidden md:flex items-center gap-6 lg:gap-7 text-sm lg:text-base font-semibold text-[#4B445C]" aria-label="প্রধান নেভিগেশন">
          {links.map((item) => {
            const active = item.path === '/' ? pathOnly === '/' : pathOnly.startsWith(item.path);
            return (
              <a
                key={item.path}
                href={item.path}
                onClick={(e) => {
                  e.preventDefault();
                  handleNav(item.path);
                }}
                className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors ${
                  active
                    ? 'text-[#7C3AED] border-[#FF8FD0] font-semibold'
                    : 'border-transparent hover:text-[#1F1930] hover:border-[#D8B4FE]'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary Action + mobile toggle */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleNav('/booking')}
            className="hidden sm:inline-flex items-center justify-center px-5 py-2.5 rounded-lg text-base font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] shadow-sm transition-colors whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FF3558]"
          >
            বুকিং করুন
          </button>
          <button
            type="button"
            aria-label={mobileOpen ? 'মেনু বন্ধ করুন' : 'নেভিগেশন মেনু খুলুন'}
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen((v) => !v)}
            className="md:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-[#E6DDF0] text-[#1F1930] hover:bg-[#FFF1F8] transition-colors cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-[#EDE6F5] bg-white px-4 py-4 space-y-2 animate-pop-down max-h-[calc(100dvh-4.5rem)] overflow-y-auto">
          {links.map((item) => {
            const active = item.path === '/' ? pathOnly === '/' : pathOnly.startsWith(item.path);
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => handleNav(item.path)}
                className={`w-full text-left px-3 py-3 rounded-lg text-base font-semibold transition-colors ${
                  active ? 'bg-[#FFF1F8] text-[#7C3AED]' : 'text-[#1F1930] hover:bg-[#F8F7FA]'
                }`}
              >
                {item.label}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => handleNav('/about')}
            className="w-full text-left px-3 py-3 rounded-lg text-base font-semibold text-[#1F1930] hover:bg-[#F8F7FA]"
          >
            আমাদের সম্পর্কে
          </button>
          <button
            type="button"
            onClick={() => handleNav('/booking-status')}
            className="w-full text-left px-3 py-3 rounded-lg text-base font-semibold text-[#1F1930] hover:bg-[#F8F7FA]"
          >
            বুকিং স্ট্যাটাস দেখুন
          </button>
          <div className="pt-2 border-t border-[#EDE6F5]">
            <button
              type="button"
              onClick={() => handleNav('/booking')}
              className="w-full py-3 rounded-lg text-base font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] transition-colors cursor-pointer"
            >
              বুকিং করুন
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
