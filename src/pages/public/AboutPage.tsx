import { CheckCircle2 } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { ResilientImage } from '../../components/ui/ResilientImage';
import { toBengaliDigits } from '../../utils/bengali';

export function AboutPage() {
  const { navigate } = useApp();

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12 sm:py-16 space-y-16">
      {/* Intro Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
        <div className="lg:col-span-6 space-y-5">
          <p className="text-base sm:text-lg font-medium text-[#7C3AED]">আমাদের পরিচয়</p>
          <h1 className="font-heading text-3xl sm:text-4xl font-bold text-[#1F1930] leading-tight">
            মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস — আভিজাত্য ও আস্থার ৪০ বছরের ঐতিহ্য
          </h1>
          <p className="text-[17px] sm:text-lg lg:text-[19px] text-[#4B445C] leading-relaxed">
            দীর্ঘদিন ধরে যাত্রা শুরু করে মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস আজ ঢাকা এবং সমগ্র বাংলাদেশের অন্যতম নির্ভরযোগ্য ইভেন্ট ডেকোরেশন, ওয়েডিং ম্যানেজমেন্ট ও প্রফেশনাল সাউন্ড সিস্টেম রেন্টাল প্রতিষ্ঠানে পরিণত হয়েছে।
          </p>
          <p className="text-[17px] sm:text-lg lg:text-[19px] text-[#4B445C] leading-relaxed">
            আমাদের মূল লক্ষ্য হলো প্রতিটি পারিবারিক বা কর্পোরেট আয়োজনকে ঝামেলামুক্ত, সময়নিষ্ঠ এবং নান্দনিক করে তোলা। তাজা ফুলের কারুকাজ থেকে শুরু করে উচ্চক্ষমতার লাইন অ্যারে সাউন্ড সিস্টেম—সবকিছুই আমাদের নিজস্ব দক্ষ টিম দ্বারা পরিচালিত হয়।
          </p>
          <div className="pt-2">
            <button
              type="button"
              onClick={() => navigate('/booking')}
              className="px-6 py-3 rounded-lg text-sm font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] transition-colors cursor-pointer"
            >
              আপনার ইভেন্ট বুকিং করুন
            </button>
          </div>
        </div>
        <div className="lg:col-span-6 rounded-2xl overflow-hidden border border-[#EDE6F5] aspect-[16/11]">
          <ResilientImage
            src="/src/assets/images/service_wedding_decor_1796368423913.jpg"
            alt="মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিসের ইভেন্ট সেটআপ"
            className="w-full h-full object-cover"
          />
        </div>
      </div>

      {/* Mission & Vision */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="bg-white rounded-2xl border border-[#EDE6F5] p-7 space-y-3">
          <h2 className="font-heading text-2xl font-bold text-[#1F1930]">আমাদের লক্ষ্য (মিশন)</h2>
          <p className="text-base sm:text-[17px] lg:text-lg text-[#4B445C] leading-relaxed">
            আধুনিক ডিজাইন, উন্নতমানের সাউন্ড টেকনোলজি এবং স্বচ্ছ বাজেট ব্যবস্থাপনার মাধ্যমে প্রতিটি গ্রাহককে শতভাগ সন্তুষ্ট রাখা এবং ইভেন্টের দিনটিকে স্মরণীয় করে তোলা।
          </p>
        </div>
        <div className="bg-[#FFF1F8]/70 rounded-2xl border border-[#F7B6DC] p-7 space-y-3">
          <h2 className="font-heading text-2xl font-bold text-[#1F1930]">আমাদের ভিশন</h2>
          <p className="text-base sm:text-[17px] lg:text-lg text-[#4B445C] leading-relaxed">
            বাংলাদেশের ইভেন্ট ম্যানেজমেন্ট ও প্রো-অডিও রেন্টাল খাতে ডিজিটাল ও নির্ভরযোগ্য সেবার মানদণ্ড তৈরি করা, যেখানে গ্রাহক ঘরে বসেই প্রাপ্যতা যাচাই ও স্বচ্ছ বুকিং করতে পারবেন।
          </p>
        </div>
      </div>

      {/* Team & Trust */}
      <div className="bg-white rounded-2xl border border-[#EDE6F5] p-7 sm:p-10 space-y-8">
        <div className="max-w-2xl space-y-2">
          <h2 className="font-heading text-2xl sm:text-3xl font-bold text-[#1F1930]">
            দক্ষ পেশাদার টিম ও গ্রাহকদের আস্থার কারণ
          </h2>
          <p className="text-base sm:text-[17px] lg:text-lg text-[#4B445C]">
            আমাদের প্রতিটি বিভাগ আলাদা অভিজ্ঞ টিম লিডারের তত্ত্বাবধানে পরিচালিত হয়।
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[
            { name: 'মাহমুদুল হাসান', role: 'প্রতিষ্ঠাতা ও প্রধান ইভেন্ট পরিচালক', exp: `${toBengaliDigits(12)} বছরের অভিজ্ঞতা` },
            { name: 'কামরুল ইসলাম', role: 'সিনিয়র অডিও ও লাইটিং ইঞ্জিনিয়ার', exp: `${toBengaliDigits(9)} বছরের অভিজ্ঞতা` },
            { name: 'তাসনিম আক্তার', role: 'হেড অব ফ্লোরাল ও স্টেজ ডিজাইন', exp: `${toBengaliDigits(7)} বছরের অভিজ্ঞতা` },
          ].map((member, idx) => (
            <div key={idx} className="p-5 rounded-xl border border-[#EDE6F5] bg-[#F8F7FA] space-y-1.5">
              <h3 className="font-heading text-xl font-black text-[#1F1930]">{member.name}</h3>
              <p className="text-base font-medium text-[#7C3AED]">{member.role}</p>
              <p className="text-sm sm:text-[15px] text-[#5E5470]">{member.exp}</p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-4 border-t border-[#EDE6F5]">
          {[
            'অনুষ্ঠানের নির্ধারিত সময়ের অন্তত ৪ ঘণ্টা আগে সম্পূর্ণ সেটআপ প্রস্তুত।',
            'কোনো গোপন চার্জ নেই—বুকিংয়ের সময়ই পূর্ণাঙ্গ প্যাকেজ মূল্য নির্ধারিত।',
            'ব্যাকআপ জেনারেটর ও স্পেয়ার মাইক্রোফোনসহ টেকনিক্যাল সুরক্ষা।',
            'প্রতিটি ইভেন্টের জন্য লিখিত ইনভয়েস ও পরিষ্কার পেমেন্ট হিসাব।',
          ].map((pt, i) => (
            <div key={i} className="flex items-start gap-2.5 text-sm text-[#362E46]">
              <CheckCircle2 className="w-4 h-4 text-[#7C3AED] shrink-0 mt-0.5" aria-hidden="true" />
              <span>{pt}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
