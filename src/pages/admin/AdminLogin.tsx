import React, { useEffect, useState } from 'react';
import { Lock, ShieldCheck, ArrowLeft } from 'lucide-react';
import { apiFetch } from '../../utils/api';
import { useApp } from '../../context/AppContext';

interface AuthStatus {
  needsSetup: boolean;
  envPasscodeActive: boolean;
}

export function AdminLogin() {
  const { setAdminAuth, navigate } = useApp();
  const [status, setStatus] = useState<AuthStatus | null>(null);
  const [loadingStatus, setLoadingStatus] = useState(true);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [setupKey, setSetupKey] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    apiFetch<AuthStatus>('/api/admin/auth/status')
      .then((s) => setStatus(s))
      .catch(() => setStatus({ needsSetup: false, envPasscodeActive: false }))
      .finally(() => setLoadingStatus(false));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError('');
    try {
      if (status?.needsSetup) {
        const res = await apiFetch<{
          token: string;
          admin: { adminId: string; email: string; fullName: string; role: string };
        }>('/api/admin/auth/setup', {
          method: 'POST',
          body: JSON.stringify({ full_name: fullName, email, password, setup_key: setupKey }),
        });
        setAdminAuth(res.token, res.admin);
      } else {
        const res = await apiFetch<{
          token: string;
          admin: { adminId: string; email: string; fullName: string; role: string };
        }>('/api/admin/auth/login', {
          method: 'POST',
          body: JSON.stringify({ email, password }),
        });
        setAdminAuth(res.token, res.admin);
      }
      navigate('/admin/dashboard');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'প্রবেশ করা সম্ভব হয়নি');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#1F1930] flex flex-col items-center justify-center p-4">
      <div className="w-full max-w-md bg-white rounded-2xl shadow-2xl border border-[#EDE6F5] p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 rounded-xl bg-[#7C3AED] text-white flex items-center justify-center mx-auto">
            {status?.needsSetup ? <ShieldCheck className="w-6 h-6" /> : <Lock className="w-6 h-6" />}
          </div>
          <p className="text-xs font-bold text-[#7C3AED]">মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস</p>
          <h1 className="font-heading text-2xl font-bold text-[#1F1930]">
            {loadingStatus
              ? 'যাচাই করা হচ্ছে...'
              : status?.needsSetup
              ? 'প্রথমবার অ্যাডমিন সেটআপ'
              : 'অ্যাডমিন প্যানেল লগইন'}
          </h1>
          <p className="text-xs text-[#5E5470]">
            {status?.needsSetup
              ? 'নিরাপদ ব্যবস্থাপনার জন্য আপনার প্রথম অ্যাডমিন পাসওয়ার্ড নির্ধারণ করুন।'
              : 'ব্যবসা ও বুকিং ব্যবস্থাপনা ড্যাশবোর্ডে প্রবেশ করতে তথ্য দিন।'}
          </p>
        </div>

        {error && (
          <div role="alert" className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-semibold text-rose-800 animate-fade-in">{error}</div>
        )}

        {!loadingStatus && (
          <form onSubmit={handleSubmit} className="space-y-4">
            {status?.needsSetup && (
              <div>
                <label htmlFor="adm-name" className="block text-sm font-bold text-[#1F1930] mb-1">
                  অ্যাডমিনের পূর্ণ নাম *
                </label>
                <input
                  id="adm-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD3EC] text-sm focus:outline-none focus:border-[#7C3AED]"
                />
              </div>
            )}

            {status?.needsSetup && (
              <div>
                <label htmlFor="adm-setup" className="block text-sm font-bold text-[#1F1930] mb-1">
                  সেটআপ কোড *
                </label>
                <input
                  id="adm-setup"
                  type="text"
                  required
                  autoComplete="off"
                  value={setupKey}
                  onChange={(e) => setSetupKey(e.target.value)}
                  placeholder="সার্ভার লগে দেওয়া কোড"
                  className="w-full px-3.5 py-3 rounded-lg border border-[#DDD3EC] text-base focus:outline-none focus:border-[#7C3AED] focus:ring-2 focus:ring-[#7C3AED]/20"
                />
                <p className="mt-1 text-xs text-[#5E5470]">
                  সার্ভার চালু করলে টার্মিনাল/লগে এই কোড দেখানো হয় (অথবা .env এর ADMIN_SETUP_KEY)।
                </p>
              </div>
            )}

            {!status?.envPasscodeActive && (
              <div>
                <label htmlFor="adm-email" className="block text-sm font-bold text-[#1F1930] mb-1">
                  অ্যাডমিন ইমেইল *
                </label>
                <input
                  id="adm-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD3EC] text-sm focus:outline-none focus:border-[#7C3AED]"
                />
              </div>
            )}

            <div>
              <label htmlFor="adm-pass" className="block text-sm font-bold text-[#1F1930] mb-1">
                {status?.needsSetup ? 'নতুন পাসওয়ার্ড (কমপক্ষে ৬ অক্ষর) *' : 'পাসওয়ার্ড / পাসকোড *'}
              </label>
              <input
                id="adm-pass"
                type="password"
                required
                minLength={status?.needsSetup ? 8 : 1}
                autoComplete={status?.needsSetup ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-lg border border-[#DDD3EC] text-sm focus:outline-none focus:border-[#7C3AED]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-lg text-sm font-bold text-white bg-[#FF3558] hover:bg-[#E11D48] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {submitting
                ? 'অপেক্ষা করুন...'
                : status?.needsSetup
                ? 'অ্যাডমিন অ্যাকাউন্ট তৈরি ও প্রবেশ করুন'
                : 'লগইন করুন'}
            </button>
          </form>
        )}

        <div className="pt-3 border-t border-[#EDE6F5] text-center">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B5E80] hover:text-[#1F1930] cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>মূল ওয়েবসাইটে ফিরে যান</span>
          </button>
        </div>
      </div>
    </div>
  );
}
