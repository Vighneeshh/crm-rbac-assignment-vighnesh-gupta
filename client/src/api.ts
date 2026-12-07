// sessionStorage (not localStorage) so each browser tab can be logged in as a different user,
// e.g. the owner in one tab and a junior caller in another.
const TOKEN_KEY = 'crm_token';

export const tokenStore = {
  get: () => sessionStorage.getItem(TOKEN_KEY),
  set: (t: string) => sessionStorage.setItem(TOKEN_KEY, t),
  clear: () => sessionStorage.removeItem(TOKEN_KEY),
};

export class ApiError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

type Listener = (err: ApiError) => void;
const listeners = new Set<Listener>();
/** Lets the app react globally to 401 (log out) and 403 (refresh permissions). */
export function onApiError(fn: Listener) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = {};
  const token = tokenStore.get();
  if (token) headers.Authorization = `Bearer ${token}`;
  if (body !== undefined) headers['Content-Type'] = 'application/json';

  const res = await fetch(`/api${path}`, {
    method,
    headers,
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const data = await res.json();
      message = data.error ?? message;
      if (data.details?.length) message += `: ${data.details.map((d: { message: string }) => d.message).join(', ')}`;
    } catch {
      /* not JSON */
    }
    const err = new ApiError(res.status, message);
    listeners.forEach((l) => l(err));
    throw err;
  }
  if (res.status === 204) return undefined as T;
  return res.json() as Promise<T>;
}

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  put: <T>(path: string, body: unknown) => request<T>('PUT', path, body),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  delete: (path: string) => request<void>('DELETE', path),

  /** CSV download goes through fetch so the auth header is sent. */
  async download(path: string, fallbackName: string) {
    const res = await fetch(`/api${path}`, { headers: { Authorization: `Bearer ${tokenStore.get()}` } });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      const err = new ApiError(res.status, data.error ?? `Request failed (${res.status})`);
      listeners.forEach((l) => l(err));
      throw err;
    }
    const name = /filename="([^"]+)"/.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? fallbackName;
    const url = URL.createObjectURL(await res.blob());
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  },
};
