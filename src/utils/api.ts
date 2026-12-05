export async function apiFetch<T>(
  url: string,
  options: RequestInit = {},
  token?: string | null
): Promise<T> {
  const headers = new Headers(options.headers);
  if (!headers.has('Content-Type') && options.body && !(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    let errMsg = 'সার্ভারের সাথে সংযোগে সমস্যা হয়েছে';
    try {
      const data = await res.json();
      if (data?.error) errMsg = String(data.error);
    } catch {
      // ignore json parse failure
    }
    throw new Error(errMsg);
  }
  const contentType = res.headers.get('content-type') || '';
  if (!contentType.includes('application/json')) {
    throw new Error('সার্ভার থেকে সঠিক JSON তথ্য পাওয়া যায়নি');
  }
  return res.json() as Promise<T>;
}
