import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { apiFetch } from '../../utils/api';
import { formatBengaliDateTime, toBengaliDigits } from '../../utils/bengali';
import type { NotificationLog, NotificationTemplate } from '../../types';

const STATUS_BN: Record<string, string> = {
  sent: 'সফলভাবে প্রেরিত',
  queued: 'কিউতে রয়েছে',
  skipped_no_gateway: 'গেটওয়ে অনুপলব্ধ (লগ সংরক্ষিত)',
  failed: 'ব্যর্থ হয়েছে',
};

export function AdminNotifications() {
  const { adminToken } = useApp();
  const [logs, setLogs] = useState<NotificationLog[]>([]);
  const [templates, setTemplates] = useState<NotificationTemplate[]>([]);
  const [tab, setTab] = useState<'logs' | 'templates'>('logs');
  const [msg, setMsg] = useState('');

  const load = () => {
    if (!adminToken) return;
    apiFetch<NotificationLog[]>('/api/admin/notification-logs', {}, adminToken).then(setLogs).catch(() => {});
    apiFetch<NotificationTemplate[]>('/api/admin/notification-templates', {}, adminToken).then(setTemplates).catch(() => {});
  };

  useEffect(() => {
    load();
  }, [adminToken]);

  const handleRetry = async (id: string) => {
    if (!adminToken) return;
    const res = await apiFetch<{ status: string; error: string | null }>(
      `/api/admin/notification-logs/${id}/retry`,
      { method: 'POST' },
      adminToken
    );
    setMsg(`পুনঃচেষ্টা সম্পন্ন — বর্তমান অবস্থা: ${STATUS_BN[res.status] || res.status}`);
    load();
  };

  const handleSaveTemplate = async (tpl: NotificationTemplate) => {
    if (!adminToken) return;
    await apiFetch(
      `/api/admin/notification-templates/${tpl.id}`,
      {
        method: 'PATCH',
        body: JSON.stringify({
          sms_template_bn: tpl.sms_template_bn,
          email_subject_bn: tpl.email_subject_bn,
          email_template_bn: tpl.email_template_bn,
          is_active: tpl.is_active,
        }),
      },
      adminToken
    );
    setMsg(`"${tpl.title_bn}" টেমপ্লেট সংরক্ষিত হয়েছে।`);
    load();
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-heading text-2xl sm:text-3xl font-bold text-[#1F1930]">এসএমএস ও ইমেইল নোটিফিকেশন কেন্দ্র</h1>
        <p className="text-sm text-[#6B5E80]">ডেলিভারি ইতিহাস, পুনঃচেষ্টা এবং বাংলা বার্তা টেমপ্লেট পরিচালনা করুন।</p>
      </div>

      {msg && <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-800">{msg}</div>}

      <div className="flex items-center gap-2 border-b border-[#EDE6F5] pb-3">
        <button
          type="button"
          onClick={() => setTab('logs')}
          className={`px-4 py-2 rounded-lg text-sm font-bold cursor-pointer ${
            tab === 'logs' ? 'bg-[#FF3558] text-white' : 'bg-white border border-[#EDE6F5] text-[#4B445C]'
          }`}
        >
          ডেলিভারি লগ ({toBengaliDigits(logs.length)})
        </button>
        <button
          type="button"
          onClick={() => setTab('templates')}
          className={`px-4 py-2 rounded-lg text-sm font-bold cursor-pointer ${
            tab === 'templates' ? 'bg-[#FF3558] text-white' : 'bg-white border border-[#EDE6F5] text-[#4B445C]'
          }`}
        >
          বার্তা টেমপ্লেট ({toBengaliDigits(templates.length)})
        </button>
      </div>

      {tab === 'logs' ? (
        <div className="bg-white rounded-xl border border-[#EDE6F5] overflow-hidden">
          {logs.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#6B5E80]">এখনো কোনো নোটিফিকেশন লগ তৈরি হয়নি।</div>
          ) : (
            <div className="overflow-x-auto">
              <table data-stack className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#F8F7FA] border-b border-[#EDE6F5] text-xs font-semibold text-[#5E5470]">
                    <th className="py-3 px-4">সময়</th>
                    <th className="py-3 px-4">প্রাপক ও মাধ্যম</th>
                    <th className="py-3 px-4">বার্তা</th>
                    <th className="py-3 px-4">অবস্থা</th>
                    <th className="py-3 px-4 text-right">পুনঃচেষ্টা</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F3EDF8]">
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td className="py-3 px-4 text-xs whitespace-nowrap">{formatBengaliDateTime(l.created_at)}</td>
                      <td className="py-3 px-4">
                        <p className="font-semibold text-[#1F1930]">{l.recipient}</p>
                        <p className="text-xs text-[#7C3AED]">{l.channel === 'sms' ? 'এসএমএস' : 'ইমেইল'}</p>
                      </td>
                      <td className="py-3 px-4 text-xs text-[#4B445C] max-w-md">{l.message_bn}</td>
                      <td className="py-3 px-4 text-xs">
                        <span className="font-semibold text-[#1F1930]">{STATUS_BN[l.status] ?? l.status}</span>
                        {l.error_message && <p className="text-xs text-[#6B5E80] mt-0.5">{l.error_message}</p>}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => handleRetry(l.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-semibold border border-[#E2D6F3] hover:bg-[#FFF1F8] cursor-pointer"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          <span>পুনরায় পাঠান</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {templates.map((tpl) => (
            <div key={tpl.id} className="bg-white rounded-xl border border-[#EDE6F5] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-heading text-lg font-bold text-[#1F1930]">{tpl.title_bn}</h2>
                <label className="flex items-center gap-2 text-xs font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={tpl.is_active}
                    onChange={(e) =>
                      setTemplates((prev) =>
                        prev.map((x) => (x.id === tpl.id ? { ...x, is_active: e.target.checked } : x))
                      )
                    }
                  />
                  <span>সক্রিয়</span>
                </label>
              </div>
              <div>
                <label className="block text-xs font-bold text-[#5E5470] mb-1">এসএমএস টেমপ্লেট</label>
                <textarea
                  rows={2}
                  value={tpl.sms_template_bn}
                  onChange={(e) =>
                    setTemplates((prev) =>
                      prev.map((x) => (x.id === tpl.id ? { ...x, sms_template_bn: e.target.value } : x))
                    )
                  }
                  className="w-full px-3 py-2 rounded-lg border border-[#DDD3EC] text-sm"
                />
              </div>
              <button
                type="button"
                onClick={() => handleSaveTemplate(tpl)}
                className="px-4 py-2 rounded-lg text-xs font-bold bg-[#FF3558] hover:bg-[#E11D48] text-white transition-colors cursor-pointer"
              >
                টেমপ্লেট সংরক্ষণ করুন
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
