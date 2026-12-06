import { useApp } from '../../context/AppContext';
import { buildWhatsAppUrl } from '../../utils/bengali';

export function FloatingWhatsApp() {
  const { settings, currentPath } = useApp();
  // বুকিং ফর্মে নিচে ফিক্সড অ্যাকশন বার থাকে (মোবাইলে) — বাটনটি তার ওপরে রাখা হয় যাতে ঢেকে না যায়
  const onBooking = currentPath.split('?')[0] === '/booking';
  const waUrl = buildWhatsAppUrl(
    settings?.whatsapp_number || '8801711000000',
    'আসসালামু আলাইকুম, আমি মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিসের ইভেন্ট সার্ভিস ও বুকিং সম্পর্কে জানতে চাই।'
  );

  return (
    <a
      href={waUrl}
      target="_blank"
      rel="noopener noreferrer"
      aria-label="WhatsApp-এ সরাসরি যোগাযোগ করুন"
      title="WhatsApp-এ যোগাযোগ করুন"
      data-testid="floating-whatsapp"
      className={`no-print fixed right-4 sm:right-5 z-40 w-14 h-14 rounded-full bg-[#25D366] hover:bg-[#1EBE5D] text-white shadow-lg flex items-center justify-center hover:scale-105 transition-transform duration-200 animate-soft-ring focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#25D366] ${
        onBooking ? 'bottom-24 sm:bottom-5' : 'bottom-5'
      }`}
    >
      <svg
        viewBox="0 0 32 32"
        className="w-7 h-7 fill-current"
        aria-hidden="true"
      >
        <path d="M16.01 3.2C8.95 3.2 3.2 8.94 3.2 15.99c0 2.52.73 4.96 2.11 7.06L3.6 28.8l5.95-1.56c2.01 1.1 4.24 1.67 6.46 1.67 7.06 0 12.81-5.74 12.81-12.8 0-7.05-5.75-12.91-12.81-12.91zm0 23.43c-2.01 0-3.99-.54-5.72-1.57l-.41-.24-3.53.92.94-3.44-.27-.44a10.42 10.42 0 0 1-1.6-5.58c0-5.78 4.71-10.49 10.59-10.49 5.83 0 10.56 4.71 10.56 10.49 0 5.79-4.73 10.35-10.56 10.35zm5.79-7.82c-.32-.16-1.88-.93-2.17-1.03-.29-.11-.5-.16-.71.16-.21.32-.82 1.03-1 1.24-.19.21-.37.24-.69.08-.32-.16-1.34-.49-2.55-1.57-.94-.84-1.58-1.87-1.76-2.19-.19-.32-.02-.49.14-.65.14-.14.32-.37.48-.56.16-.19.21-.32.32-.53.11-.21.05-.4-.03-.56-.08-.16-.71-1.71-.97-2.34-.26-.62-.52-.53-.71-.54h-.61c-.21 0-.56.08-.85.4-.29.32-1.11 1.09-1.11 2.65 0 1.56 1.14 3.07 1.3 3.28.16.21 2.24 3.42 5.43 4.79.76.33 1.35.52 1.81.67.76.24 1.45.21 2 .13.61-.09 1.88-.77 2.15-1.51.26-.74.26-1.38.18-1.51-.08-.13-.29-.21-.61-.37z" />
      </svg>
    </a>
  );
}
