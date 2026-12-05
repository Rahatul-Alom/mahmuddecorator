import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  Bell,
  Boxes,
  CalendarDays,
  ClipboardList,
  ExternalLink,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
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

const ADMIN_NAV = [
  { path: '/admin/dashboard', label: 'ড্যাশবোর্ড', icon: LayoutDashboard },
  { path: '/admin/bookings', label: 'বুকিং ব্যবস্থাপনা', icon: ClipboardList },
  { path: '/admin/calendar', label: 'বুকিং ক্যালেন্ডার', icon: CalendarDays },
  { path: '/admin/customers', label: 'কাস্টমার ব্যবস্থাপনা', icon: Users },
  { path: '/admin/services', label: 'সার্ভিস ব্যবস্থাপনা', icon: Sparkles },
  { path: '/admin/products', label: 'প্রোডাক্ট ও প্রাইস', icon: Boxes },
  { path: '/admin/equipment', label: 'ইকুইপমেন্ট ব্যবস্থাপনা', icon: Package },
  { path: '/admin/invoices', label: 'ইনভয়েস ও পেমেন্ট', icon: FileText },
  { path: '/admin/reviews', label: 'রিভিউ ও রেটিং', icon: Star },
  { path: '/admin/notifications', label: 'নোটিফিকেশন', icon: Bell },
  { path: '/admin/reports', label: 'রিপোর্ট ও অ্যানালিটিক্স', icon: BarChart3 },
  { path: '/admin/settings', label: 'ওয়েবসাইট সেটিংস', icon: Settings },
];

export function AdminLayout({ children }: { children: React.ReactNode }) {
  const { currentPath, navigate, adminUser, adminToken, setAdminAuth, settings } = useApp();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<AdminNotification[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  const pathOnly = currentPath.split('?')[0];
  const activeNav = ADMIN_NAV.find((n) => pathOnly.startsWith(n.path)) ?? ADMIN_NAV[0];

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
  }, [adminToken, pathOnly]);

  const markAllRead = async () => {
    if (!adminToken) return;
    await apiFetch('/api/admin/notifications/read-all', { method: 'POST' }, adminToken);
    loadNotifications();
  };

  const handleLogout = () => {
    setAdminAuth(null, null);
    navigate('/admin');
  };

  return (
    <div className="min-h-screen bg-[#F8F7FA] flex">
      {/* Mobile Sidebar Overlay */}
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-[#1F1930]/60 lg:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      {/* Sidebar */}
      <aside
        className={`no-print fixed lg:static inset-y-0 left-0 z-50 w-64 bg-[#1F1930] text-white flex flex-col shrink-0 transition-transform duration-200 ${
          sidebarOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        }`}
      >
        <div className="h-16 px-5 border-b border-white/10 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => navigate('/admin/dashboard')}
            className="inline-flex items-center gap-2 text-left font-heading text-sm font-bold text-[#FF8FD0] min-w-0 cursor-pointer"
          >
            <img
              src={settings?.logo_url || '/logo.svg'}
              alt=""
              className="w-7 h-7 rounded-md object-cover shrink-0 border border-white/20"
            />
            <span className="truncate">{settings?.logo_text_bn || 'মাহমুদ ডেকোরেটর এন্ড সাউন্ড'}</span>
          </button>
          <button
            type="button"
            aria-label="সাইডবার বন্ধ করুন"
            onClick={() => setSidebarOpen(false)}
            className="lg:hidden p-1.5 rounded-lg text-white/70 hover:text-white cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-1" aria-label="অ্যাডমিন নেভিগেশন">
          {ADMIN_NAV.map((item) => {
            const Icon = item.icon;
            const active = pathOnly.startsWith(item.path);
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => {
                  setSidebarOpen(false);
                  navigate(item.path);
                }}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#FF3558] text-white font-bold'
                    : 'font-medium text-[#D8CFE8] hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-white' : 'text-[#A78BFA]'}`} aria-hidden="true" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-1.5">
          <button
            type="button"
            onClick={() => navigate('/')}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-lg text-xs font-medium text-[#D8CFE8] hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <ExternalLink className="w-4 h-4 text-[#FF8FD0]" aria-hidden="true" />
            <span>কাস্টমার ওয়েবসাইট দেখুন</span>
          </button>
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center gap-2.5 px-3.5 py-2 rounded-lg text-xs font-medium text-rose-300 hover:bg-rose-500/15 cursor-pointer"
          >
            <LogOut className="w-4 h-4" aria-hidden="true" />
            <span>লগআউট</span>
          </button>
        </div>
      </aside>

      {/* Main Viewport */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="no-print h-16 bg-white border-b border-[#EDE6F5] px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              aria-label="মেনু খুলুন"
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-[#EDE6F5] text-[#1F1930] cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <nav aria-label="ব্রেডক্রাম্ব" className="text-sm flex items-center gap-2 truncate">
              <span className="text-[#6B5E80] hidden sm:inline">অ্যাডমিন</span>
              <span className="text-[#BFB3D4] hidden sm:inline">/</span>
              <span className="font-semibold text-[#1F1930] truncate">{activeNav.label}</span>
            </nav>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {/* Notification Bell */}
            <div className="relative">
              <button
                type="button"
                aria-label="নোটিফিকেশন দেখুন"
                onClick={() => setNotifOpen((v) => !v)}
                className="relative w-10 h-10 rounded-lg border border-[#EDE6F5] flex items-center justify-center text-[#1F1930] hover:bg-[#FFF1F8] cursor-pointer"
              >
                <Bell className="w-4 h-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 px-1.5 min-w-5 h-5 rounded-full bg-[#7C3AED] text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                    {toBengaliDigits(unreadCount)}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 bg-white rounded-xl border border-[#EDE6F5] shadow-xl z-50 overflow-hidden">
                  <div className="px-4 py-3 border-b border-[#EDE6F5] flex items-center justify-between">
                    <span className="text-sm font-bold text-[#1F1930]">সাম্প্রতিক বিজ্ঞপ্তি</span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={markAllRead}
                        className="text-xs font-semibold text-[#7C3AED] hover:underline cursor-pointer"
                      >
                        সব পঠিত চিহ্নিত করুন
                      </button>
                    )}
                  </div>
                  <div className="max-h-72 overflow-y-auto divide-y divide-[#F3EDF8]">
                    {notifications.length === 0 ? (
                      <p className="p-4 text-xs text-[#6B5E80] text-center">কোনো নতুন বিজ্ঞপ্তি নেই</p>
                    ) : (
                      notifications.slice(0, 6).map((n) => (
                        <div key={n.id} className={`p-3.5 text-xs space-y-1 ${n.is_read ? 'bg-white' : 'bg-[#FFF1F8]/50'}`}>
                          <p className="font-semibold text-[#1F1930]">{n.title_bn}</p>
                          <p className="text-[#4B445C]">{n.message_bn}</p>
                          <p className="text-[11px] text-[#6B5E80]">{formatBengaliDateTime(n.created_at)}</p>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            <div className="hidden sm:flex flex-col text-right">
              <span className="text-xs font-bold text-[#1F1930]">{adminUser?.fullName || 'অ্যাডমিন'}</span>
              <span className="text-[11px] text-[#6B5E80]">{adminUser?.email}</span>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1440px] w-full mx-auto">{children}</main>
      </div>
    </div>
  );
}
