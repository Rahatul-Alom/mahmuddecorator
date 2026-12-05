-- Seed Data for Mahmud Decorator & Sound Service (PostgreSQL / Supabase)

INSERT INTO website_settings (
  business_name_bn, business_name_en, logo_text_bn,
  primary_phone, whatsapp_number, email, address_bn,
  google_maps_url, facebook_url, instagram_url, business_hours_bn,
  footer_text_bn, seo_title_bn, seo_description_bn
) VALUES (
  'মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস',
  'Mahmud Decorator & Sound Service',
  'মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস',
  '+8801711000000',
  '8801711000000',
  'info@mahmuddecorator.com',
  'বাড়ি ২৪, রোড ৭, ধানমন্ডি, ঢাকা-১২০৫, বাংলাদেশ',
  'https://maps.google.com/?q=Dhanmondi+Dhaka+Bangladesh',
  'https://facebook.com/mahmuddecorator',
  'https://instagram.com/mahmuddecorator',
  'প্রতিদিন সকাল ৯:০০ টা থেকে রাত ১০:০০ টা পর্যন্ত',
  '© ২০২৬ মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস — সর্বস্বত্ব সংরক্ষিত।',
  'মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস — প্রিমিয়াম ইভেন্ট ডেকোরেশন ও সাউন্ড সিস্টেম',
  'বিয়ে, গায়ে হলুদ, কর্পোরেট ইভেন্ট, ফ্লোরাল ডেকোরেশন, ক্যাটারিং ও প্রফেশনাল সাউন্ড সিস্টেম অনলাইনে বুকিং করুন।'
) ON CONFLICT DO NOTHING;

INSERT INTO service_categories (slug, name_bn, description_bn, icon, sort_order) VALUES
  ('wedding-decoration', 'ওয়েডিং ডেকোরেশন', 'বিয়ে, বৌভাত ও গায়ে হলুদের রাজকীয় স্টেজ, পালকি এবং মণ্ডপ সাজসজ্জা।', 'crown', 1),
  ('corporate-social-events', 'কর্পোরেট এন্ড সোশাল ইভেন্টস', 'সেমিনার, এজিএম, প্রোডাক্ট লঞ্চ ও গালা ডিনারের সম্পূর্ণ ইভেন্ট ম্যানেজমেন্ট।', 'building', 2),
  ('catering-service', 'ক্যাটারিং সার্ভিস', 'ঐতিহ্যবাহী কাচ্চি বিরিয়ানি থেকে শুরু করে রয়্যাল বুফে ও ডেজার্ট ব্যবস্থাপনা।', 'utensils', 3),
  ('floral-decoration-lighting', 'ফ্লোরাল ডেকোরেশন এন্ড লাইটিং', 'তাজা ফুলের গেট, ফ্লোরাল ওয়াকওয়ে, ঝাড়বাতি ও ফেয়ারি লাইট আলোকসজ্জা।', 'flower', 4),
  ('public-address-system', 'পাবলিক এড্রেস সিস্টেম', 'সভা-সমাবেশ, মাহফিল, কর্পোরেট সম্মেলন ও বড় মাঠের জন্য ক্রিস্টাল ক্লিয়ার পিএ সিস্টেম।', 'mic', 5),
  ('professional-sound-lighting', 'প্রফেশনাল সাউন্ড এন্ড লাইটিং', 'লাইন অ্যারে স্পিকার, ডিজিটাল মিক্সার, ডিজে রিগ এবং মুভিং হেড স্টেজ লাইটিং।', 'volume', 6)
ON CONFLICT (slug) DO NOTHING;
