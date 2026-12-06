export const UNAUTHORIZED_EVENT = 'mds-unauthorized';

export async function apiFetch<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  // CSRF guard for cookie-authenticated admin requests (see server/auth.ts requireAdmin)
  headers.set('X-Requested-With', 'mds-admin');
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  let res: Response;
  try {
    res = await fetch(url, { credentials: 'same-origin', ...options, headers });
  } catch {
    throw new Error('ইন্টারনেট সংযোগ পাওয়া যাচ্ছে না। সংযোগ পরীক্ষা করে আবার চেষ্টা করুন');
  }
  if (!res.ok) {
    let errMsg = 'সার্ভারের সাথে সংযোগে সমস্যা হয়েছে';
    try {
      const data = await res.json();
      if (data?.error) errMsg = String(data.error);
    } catch {
      // ignore json parse failure
    }
    // মেয়াদোত্তীর্ণ অ্যাডমিন সেশন: লগইন পেজে ফিরিয়ে নিতে অ্যাপকে জানানো হয়
    if (res.status === 401 && token && url.startsWith('/api/admin/') && !url.startsWith('/api/admin/auth/')) {
      window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    }
    throw new Error(errMsg);
  }
  return res.json() as Promise<T>;
}
