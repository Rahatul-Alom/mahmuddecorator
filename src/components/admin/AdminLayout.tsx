import React, { useEffect, useRef, useState } from 'react';
import {
  BarChart3,
  Bell,
  Boxes,
  CalendarDays,
  ChevronDown,
  ClipboardList,
  ExternalLink,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  MoreHorizontal,
  Package,
  Settings,
  Sparkles,
  Star,
  Users,
  X,
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../utils/api';
import { formatBengaliDateTime, toBengaliDigits } from '../../utils/bengali';
import type { AdminNotification } from '../../types';

interface NavItem {
  path: string;
  label: string;
  icon: React.ComponentType<{ className?: string; 'aria-hidden'?: boolean | 'true' | 'false' }>;
}

const NAV_GROUPS: Array<{ title: string; items: NavItem[] }> = [
  {
    title: 'ওভারভিউ',
    items: [{ path: '/admin/dashboard', label: 'ড্যাশবোর্ড', icon: LayoutDashboard }],
  },
  {
    title: 'অপারেশন',
    items: [
      { path: '/admin/bookings', label: 'বুকিং ব্যবস্থাপনা', icon: ClipboardList },
      { path: '/admin/calendar', label: 'বুকিং ক্যালেন্ডার', icon: CalendarDays },
      { path: '/admin/customers', label: 'কাস্টমার', icon: Users },
    ],
  },
  {
    title: 'ক্যাটালগ',
    items: [
      { path: '/admin/services', label: 'সার্ভিস', icon: Sparkles },
      { path: '/admin/products', label: 'প্রোডাক্ট ও প্রাইস', icon: Boxes },
      { path: '/admin/equipment', label: 'ইকুইপমেন্ট', icon: Package },
    ],
  },
  {
    title: 'ফাইন্যান্স',
    items: [
      { path: '/admin/invoices', label: 'ইনভয়েস ও পেমেন্ট', icon: FileText },
      { path: '/admin/reports', label: 'রিপোর্ট ও অ্যানালিটিক্স', icon: BarChart3 },
    ],
  },
  {
    title: 'যোগাযোগ ও সেটিংস',
    items: [
      { path: '/admin/reviews', label: 'রিভিউ ও রেটিং', icon: Star },
      { path: '/admin/notifications', label: 'নোটিফিকেশন', icon: Bell },
      { path: '/admin/settings', label: 'ওয়েবসাইট সেটিংস', icon: Settings },
    ],
  },
];

const ALL_NAV = NAV_GROUPS.flatMap((g) => g.items);

// মোবাইলের বটম ট্যাব বারে সবচেয়ে বেশি ব্যবহৃত ৪টি পেজ
const BOTTOM_TABS: NavItem[] = [
  { path: '/admin/dashboard', label: 'ড্যাশবোর্ড', icon: LayoutDashboard },
  { path: '/admin/bookings', label: 'বুকিং', icon: ClipboardList },
  { path: '/admin/calendar', label: 'ক্যালেন্ডার', icon: CalendarDays },
  { path: '/admin/invoices', label: 'ইনভয়েস', icon: FileText },
];

const ROLE_LABELS: Record<string, string> = {
  super_admin: 'সুপার অ্যাডমিন',
  admin: 'অ্যাডমিন',
  staff: 'স্টাফ',
};

export function AdminLayout({ children }: { children: React.ReactNode }) {
  const { currentPath, navigate, adminUser, adminToken, logoutAdmin, settings } = useApp();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const mainRef = useRef<HTMLElement>(null);
  const popoverRef = useRef<HTMLDivElement>(null);

  const pathOnly = currentPath.split('?')[0].replace(/\/+$/, '');
  const activeNav = ALL_NAV.find((n) => pathOnly.startsWith(n.path)) ?? ALL_NAV[0];
  const moreActive = !BOTTOM_TABS.some((t) => pathOnly.startsWith(t.path));

  const loadNotifications = () => {
    if (!adminToken) return;
    apiFetch<{ unreadCount: number; items: AdminNotification[] }>('/api/admin/notifications', {}, adminToken)
      .then((res) => {
        setUnreadCount(res.unreadCount);
        setNotifications(res.items);
      })
      .catch(() => {});
  };

  useEffect(() => {
    loadNotifications();
    // পেজ বদলালে ড্রয়ার ও পপওভার বন্ধ
    setSidebarOpen(false);
    setNotifOpen(false);
    setUserMenuOpen(false);
  }, [adminToken, pathOnly]);

  // নতুন বুকিং/পেমেন্টের বিজ্ঞপ্তি দেখাতে প্রতি ৬০ সেকেন্ডে হালনাগাদ (ট্যাব দৃশ্যমান থাকলে)
  useEffect(() => {
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible') loadNotifications();
    }, 60_000);
    return () => window.clearInterval(id);
  }, [adminToken]);

  // বাইরে ক্লিক বা Esc চাপলে নোটিফিকেশন/ইউজার মেনু বন্ধ
  useEffect(() => {
    const onPointer = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
        setUserMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setNotifOpen(false);
        setUserMenuOpen(false);
        setSidebarOpen(false);
      }
    };
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  // ড্রয়ার খোলা থাকলে পেছনের পেজ স্ক্রল বন্ধ
  useEffect(() => {
    document.body.style.overflow = sidebarOpen ? 'hidden' : '';
    return () => {
      document.body.style.overflow = '';
    };
  }, [sidebarOpen]);

  // মোবাইলে টেবিল কার্ড হিসেবে দেখানোর জন্য প্রতিটি সেলে কলামের নাম (data-label) বসানো হয়
  useEffect(() => {
    const root = mainRef.current;
    if (!root) return;
    const label = () => {
      root.querySelectorAll<HTMLTableElement>('table[data-stack]').forEach((table) => {
        const heads = Array.from(table.querySelectorAll('thead th')).map((th) => th.textContent?.trim() ?? '');
        table.querySelectorAll('tbody tr').forEach((tr) => {
          Array.from(tr.children).forEach((cell, i) => {
            const td = cell as HTMLTableCellElement;
            if (td.hasAttribute('data-label')) return;
            td.setAttribute('data-label', td.colSpan > 1 ? '' : heads[i] ?? '');
          });
        });
      });
    };
    label();
    const observer = new MutationObserver(label);
    observer.observe(root, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, []);

  const markAllRead = async () => {
    if (!adminToken) return;
    await apiFetch('/api/admin/notifications/read-all', { method: 'POST' }, adminToken);
    loadNotifications();
  };

  const handleLogout = async () => {
    await logoutAdmin();
    navigate('/admin');
  };

  const initial = (adminUser?.fullName || 'অ').trim().charAt(0);
  const roleLabel = ROLE_LABELS[adminUser?.role ?? ''] ?? 'অ্যাডমিন';

  const renderNavButton = (item: NavItem) => {
    const Icon = item.icon;
    const active = pathOnly.startsWith(item.path);
    const showBadge = item.path === '/admin/notifications' && unreadCount > 0;
    return (
      <button
        key={item.path}
        type="button"
        aria-current={active ? 'page' : undefined}
        onClick={() => navigate(item.path)}
        className={`group relative w-full flex items-center gap-3 pl-4 pr-3 py-3 rounded-xl text-sm transition-colors cursor-pointer ${
          active ? 'bg-white/10 text-white font-bold' : 'font-semibold text-[#CFC4E3] hover:bg-white/5 hover:text-white'
        }`}
      >
        <span
          aria-hidden="true"
          className={`absolute left-0 top-1/2 -translate-y-1/2 w-1 rounded-r-full bg-[#FF3558] transition-all duration-200 ${
            active ? 'h-6 opacity-100' : 'h-0 opacity-0'
          }`}
        />
        <Icon
          className={`w-[18px] h-[18px] shrink-0 ${active ? 'text-[#FF8FD0]' : 'text-[#A78BFA] group-hover:text-[#D8B4FE]'}`}
          aria-hidden="true"
        />
        <span className="truncate flex-1 text-left">{item.label}</span>
        {showBadge && (
          <span className="px-1.5 min-w-5 h-5 rounded-full bg-[#FF3558] text-white text-xs font-bold flex items-center justify-center tabular-nums">
            {toBengaliDigits(unreadCount)}
          </span>
        )}
      </button>
    );
  };

  const renderSidebar = (scrollInside: boolean) => (
    <>
      <div className="h-[68px] px-5 border-b border-white/10 flex items-center justify-between gap-2 shrink-0">
        <button
          type="button"
          onClick={() => navigate('/admin/dashboard')}
          className="inline-flex items-center gap-3 text-left min-w-0 cursor-pointer"
        >
          <img
            src={settings?.logo_url || '/logo.svg'}
            alt=""
            className="w-9 h-9 rounded-xl object-cover shrink-0 border border-white/20 bg-[#1F1930]"
          />
          <span className="min-w-0">
            <span className="block font-heading text-sm font-bold text-white truncate leading-tight">
              {settings?.logo_text_bn || 'মাহমুদ ডেকোরেটর'}
            </span>
            <span className="block text-xs font-semibold text-[#A78BFA]">অ্যাডমিন প্যানেল</span>
          </span>
        </button>
        <button
          type="button"
          aria-label="মেনু বন্ধ করুন"
          onClick={() => setSidebarOpen(false)}
          className="lg:hidden w-11 h-11 -mr-2 rounded-xl text-white/70 hover:text-white hover:bg-white/10 flex items-center justify-center cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav
        className={`px-3 py-4 space-y-5 ${scrollInside ? 'flex-1 overflow-y-auto' : ''}`}
        aria-label="অ্যাডমিন নেভিগেশন"
      >
        {NAV_GROUPS.map((group) => (
          <div key={group.title} className="space-y-1">
            <p className="px-4 pb-1 text-xs font-bold tracking-wide text-[#8C7BB0]">{group.title}</p>
            {group.items.map(renderNavButton)}
          </div>
        ))}
      </nav>

      <div className="mt-auto p-3 border-t border-white/10 space-y-1 shrink-0 pb-safe">
        <button
          type="button"
          onClick={() => navigate('/')}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold text-[#CFC4E3] hover:bg-white/5 hover:text-white cursor-pointer"
        >
          <ExternalLink className="w-[18px] h-[18px] text-[#FF8FD0]" aria-hidden="true" />
          <span>কাস্টমার ওয়েবসাইট দেখুন</span>
        </button>
        <button
          type="button"
          onClick={handleLogout}
          className="w-full flex items-center gap-3 px-4 py-3 rounded-xl text-sm font-semibold text-rose-300 hover:bg-rose-500/15 cursor-pointer"
        >
          <LogOut className="w-[18px] h-[18px]" aria-hidden="true" />
          <span>লগআউট</span>
        </button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen bg-[#F6F4FA] flex">
      {/* Desktop sidebar */}
      <aside className="no-print hidden lg:flex w-64 2xl:w-72 bg-gradient-to-b from-[#1F1930] to-[#2A1F45] text-white flex-col shrink-0">
        {renderSidebar(false)}
      </aside>

      {/* Mobile drawer */}
      {sidebarOpen && (
        <div className="lg:hidden fixed inset-0 z-50 no-print" role="dialog" aria-modal="true" aria-label="অ্যাডমিন মেনু">
          <div className="absolute inset-0 bg-[#1F1930]/60 animate-fade-in" onClick={() => setSidebarOpen(false)} />
          <aside className="absolute inset-y-0 left-0 w-[84%] max-w-[320px] bg-gradient-to-b from-[#1F1930] to-[#2A1F45] text-white flex flex-col animate-slide-in-left shadow-2xl">
            {renderSidebar(true)}
          </aside>
        </div>
      )}

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="no-print h-[68px] bg-white/90 backdrop-blur border-b border-[#EDE6F5] px-4 sm:px-6 flex items-center justify-between gap-3 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="মেনু খুলুন"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden w-11 h-11 rounded-xl border border-[#EDE6F5] text-[#1F1930] flex items-center justify-center cursor-pointer hover:bg-[#F6F4FA]"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <p className="hidden sm:block text-xs font-semibold text-[#6B5E80]">অ্যাডমিন প্যানেল</p>
              <p className="font-heading text-lg sm:text-xl font-bold text-[#1F1930] truncate leading-tight">{activeNav.label}</p>
            </div>
          </div>

          <div ref={popoverRef} className="flex items-center gap-2 sm:gap-3 shrink-0">
            {/* Notification bell */}
            <div className="relative">
              <button
                type="button"
                aria-label="নোটিফিকেশন দেখুন"
                aria-expanded={notifOpen}
                onClick={() => {
                  setNotifOpen((v) => !v);
                  setUserMenuOpen(false);
                }}
                className="relative w-11 h-11 rounded-xl border border-[#EDE6F5] flex items-center justify-center text-[#1F1930] hover:bg-[#FFF1F8] cursor-pointer"
              >
                <Bell className="w-[18px] h-[18px]" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1.5 -right-1.5 px-1.5 min-w-5 h-5 rounded-full bg-[#FF3558] text-white text-xs font-bold flex items-center justify-center tabular-nums ring-2 ring-white">
                    {toBengaliDigits(unreadCount)}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="fixed sm:absolute inset-x-3 sm:inset-x-auto top-[76px] sm:top-auto sm:right-0 sm:mt-2 sm:w-[24rem] bg-white rounded-2xl border border-[#EDE6F5] shadow-2xl z-50 overflow-hidden animate-pop-down">
                  <div className="px-4 py-3 border-b border-[#EDE6F5] flex items-center justify-between gap-3">
                    <span className="text-base font-bold text-[#1F1930]">সাম্প্রতিক বিজ্ঞপ্তি</span>
                    {unreadCount > 0 && (
                      <button type="button" onClick={markAllRead} className="text-sm font-bold text-[#7C3AED] hover:underline cursor-pointer">
                        সব পঠিত করুন
                      </button>
                    )}
                  </div>
                  <div className="max-h-[60vh] sm:max-h-80 overflow-y-auto divide-y divide-[#F3EDF8]">
                    {notifications.length === 0 ? (
                      <p className="p-6 text-sm text-[#6B5E80] text-center">কোনো নতুন বিজ্ঞপ্তি নেই</p>
                    ) : (
                      notifications.slice(0, 8).map((n) => (
                        <div key={n.id} className={`p-4 text-sm space-y-1 ${n.is_read ? 'bg-white' : 'bg-[#FFF1F8]/60'}`}>
                          <p className="font-bold text-[#1F1930]">{n.title_bn}</p>
                          <p className="text-[#4B445C]">{n.message_bn}</p>
                          <p className="text-xs text-[#6B5E80]">{formatBengaliDateTime(n.created_at)}</p>
                        </div>
                      ))
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/admin/notifications')}
                    className="w-full py-3 text-sm font-bold text-[#7C3AED] bg-[#FAF7FD] hover:bg-[#F3EDF8] border-t border-[#EDE6F5] cursor-pointer"
                  >
                    সব বিজ্ঞপ্তি ও লগ দেখুন
                  </button>
                </div>
              )}
            </div>

            {/* User menu */}
            <div className="relative">
              <button
                type="button"
                aria-label="অ্যাকাউন্ট মেনু"
                aria-expanded={userMenuOpen}
                onClick={() => {
                  setUserMenuOpen((v) => !v);
                  setNotifOpen(false);
                }}
                className="flex items-center gap-2.5 pl-1 pr-1 sm:pr-3 h-11 rounded-xl border border-[#EDE6F5] hover:bg-[#F6F4FA] cursor-pointer"
              >
                <span className="w-9 h-9 rounded-lg bg-gradient-to-br from-[#7C3AED] to-[#FF3558] text-white font-heading font-bold flex items-center justify-center">
                  {initial}
                </span>
                <span className="hidden sm:flex flex-col text-left leading-tight">
                  <span className="text-sm font-bold text-[#1F1930] max-w-[9rem] truncate">{adminUser?.fullName || 'অ্যাডমিন'}</span>
                  <span className="text-xs font-semibold text-[#6B5E80]">{roleLabel}</span>
                </span>
                <ChevronDown className="hidden sm:block w-4 h-4 text-[#6B5E80]" aria-hidden="true" />
              </button>

              {userMenuOpen && (
                <div className="absolute right-0 mt-2 w-64 bg-white rounded-2xl border border-[#EDE6F5] shadow-2xl z-50 overflow-hidden animate-pop-down">
                  <div className="px-4 py-3 border-b border-[#EDE6F5]">
                    <p className="text-sm font-bold text-[#1F1930] truncate">{adminUser?.fullName}</p>
                    <p className="text-xs text-[#6B5E80] truncate">{adminUser?.email}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => navigate('/')}
                    className="w-full flex items-center gap-3 px-4 py-3 text-sm font-semibold text-[#1F1930] hover:bg-[#F6F4FA] cursor-pointer"
                  >
                    <ExternalLink className="w-4 h-4 text-[#7C3AED]" aria-hidden="true" />
                    কাস্টমার ওয়েবসাইট
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-3 px-4 py-3 text-sm font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" aria-hidden="true" />
                    লগআউট
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main ref={mainRef} className="flex-1 p-4 sm:p-6 lg:p-8 pb-28 lg:pb-8 max-w-[1440px] w-full mx-auto">
          <div key={pathOnly} className="animate-page-in">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile bottom tab bar: thumb-reachable primary navigation */}
      <nav
        aria-label="দ্রুত নেভিগেশন"
        className="no-print lg:hidden fixed bottom-0 inset-x-0 z-40 bg-white/95 backdrop-blur border-t border-[#EDE6F5] grid grid-cols-5 pb-safe pt-1.5 shadow-[0_-8px_24px_-12px_rgba(31,25,48,0.18)]"
      >
        {BOTTOM_TABS.map((tab) => {
          const Icon = tab.icon;
          const active = pathOnly.startsWith(tab.path);
          return (
            <button
              key={tab.path}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => navigate(tab.path)}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-14 rounded-xl text-xs cursor-pointer ${
                active ? 'text-[#7C3AED] font-bold' : 'text-[#6B5E80] font-semibold'
              }`}
            >
              <span className={`px-4 py-1 rounded-full transition-colors ${active ? 'bg-[#F3EAFE]' : ''}`}>
                <Icon className="w-5 h-5" aria-hidden="true" />
              </span>
              <span>{tab.label}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setSidebarOpen(true)}
          className={`flex flex-col items-center justify-center gap-0.5 min-h-14 rounded-xl text-xs cursor-pointer ${
            moreActive ? 'text-[#7C3AED] font-bold' : 'text-[#6B5E80] font-semibold'
          }`}
        >
          <span className={`px-4 py-1 rounded-full transition-colors ${moreActive ? 'bg-[#F3EAFE]' : ''}`}>
            <MoreHorizontal className="w-5 h-5" aria-hidden="true" />
          </span>
          <span>আরও</span>
        </button>
      </nav>
    </div>
  );
}
