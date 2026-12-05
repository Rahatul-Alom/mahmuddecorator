import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import type { Service, ServiceCategory, WebsiteSettings } from '../types';
import { apiFetch } from '../utils/api';
import { DEFAULT_CATEGORIES, DEFAULT_SERVICES } from '../data/defaultCatalog';

interface AdminSession {
  adminId: string;
  email: string;
  fullName: string;
  role: string;
}

interface AppContextValue {
  currentPath: string;
  navigate: (to: string) => void;
  settings: WebsiteSettings | null;
  categories: ServiceCategory[];
  services: Service[];
  loadingPublic: boolean;
  refreshPublicData: () => Promise<void>;
  adminToken: string | null;
  adminUser: AdminSession | null;
  setAdminAuth: (token: string | null, user: AdminSession | null) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

const DEFAULT_SETTINGS: WebsiteSettings = {
  id: 'default-settings',
  business_name_bn: 'মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস',
  business_name_en: 'Mahmud Decorator & Sound Service',
  logo_text_bn: 'মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস',
  primary_phone: '+8801711000000',
  whatsapp_number: '8801711000000',
  email: 'info@mahmuddecorator.com',
  address_bn: 'বাড়ি ২৪, রোড ৭, ধানমন্ডি, ঢাকা-১২০৫, বাংলাদেশ',
  google_maps_url: 'https://maps.google.com/?q=Dhanmondi+Dhaka+Bangladesh',
  facebook_url: 'https://facebook.com/mahmuddecorator',
  instagram_url: 'https://instagram.com/mahmuddecorator',
  business_hours_bn: 'প্রতিদিন সকাল ৯:০০ টা থেকে রাত ১০:০০ টা পর্যন্ত',
  footer_text_bn: '© ২০২৬ মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস — সর্বস্বত্ব সংরক্ষিত।',
  seo_title_bn: 'মাহমুদ ডেকোরেটর এন্ড সাউন্ড সার্ভিস — প্রিমিয়াম ইভেন্ট ডেকোরেশন ও সাউন্ড সিস্টেম',
  seo_description_bn: 'বিয়ে, গায়ে হলুদ, কর্পোরেট ইভেন্ট, ফ্লোরাল ডেকোরেশন, ক্যাটারিং ও প্রফেশনাল সাউন্ড সিস্টেম অনলাইনে বুকিং করুন।',
  sms_enabled: true,
  email_enabled: true,
  notify_on_booking: true,
  notify_on_confirm: true,
  notify_on_payment: true,
  updated_at: '',
};

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [currentPath, setCurrentPath] = useState<string>(() => window.location.pathname + window.location.search);
  const [settings, setSettings] = useState<WebsiteSettings | null>(DEFAULT_SETTINGS);
  const [categories, setCategories] = useState<ServiceCategory[]>([]);
  const [services, setServices] = useState<Service[]>([]);
  const [loadingPublic, setLoadingPublic] = useState(true);

  // Admin auth stored strictly in JS memory (never localStorage)
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [adminUser, setAdminUser] = useState<AdminSession | null>(null);

  const navigate = useCallback((to: string) => {
    if (to === window.location.pathname + window.location.search) return;
    window.history.pushState({}, '', to);
    setCurrentPath(to);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  useEffect(() => {
    const onPop = () => setCurrentPath(window.location.pathname + window.location.search);
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const refreshPublicData = useCallback(async () => {
    setLoadingPublic(true);
    try {
      const [s, cats, srvs] = await Promise.all([
        apiFetch<WebsiteSettings>('/api/settings'),
        apiFetch<ServiceCategory[]>('/api/categories'),
        apiFetch<Service[]>('/api/services'),
      ]);
      setSettings(s);
      setCategories(cats.length > 0 ? cats : DEFAULT_CATEGORIES);
      setServices(srvs.length > 0 ? srvs : DEFAULT_SERVICES);
      if (s.seo_title_bn) {
        document.title = s.seo_title_bn;
      }
    } catch {
      // Keep default fallback catalog and settings if backend API is unavailable
      setCategories((prev) => (prev.length > 0 ? prev : DEFAULT_CATEGORIES));
      setServices((prev) => (prev.length > 0 ? prev : DEFAULT_SERVICES));
    } finally {
      setLoadingPublic(false);
    }
  }, []);

  useEffect(() => {
    void refreshPublicData();
  }, [refreshPublicData]);

  const setAdminAuth = useCallback((token: string | null, user: AdminSession | null) => {
    setAdminToken(token);
    setAdminUser(user);
  }, []);

  return (
    <AppContext.Provider
      value={{
        currentPath,
        navigate,
        settings,
        categories,
        services,
        loadingPublic,
        refreshPublicData,
        adminToken,
        adminUser,
        setAdminAuth,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
