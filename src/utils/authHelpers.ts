import { readKey, storeKey, clearSessionCache } from './storage';

const APP_ID = 9;

function parseJwtPayload(token: string) {
  try {
    const parts = token.split('.');
    if (parts.length < 2) return null;
    const payload = parts[1];
    const json = JSON.parse(decodeURIComponent(escape(atob(payload))));
    return json;
  } catch (e) {
    console.error('parseJwtPayload failed', e);
    return null;
  }
}

export async function restoreSession(): Promise<boolean> {
  // 1) token from URL
  const params = new URLSearchParams(window.location.search);
  const token = params.get('token');
  if (token) {
    try {
      const payload = parseJwtPayload(token);
      if (payload) {
        storeKey('_upf', payload);
        storeKey('_uln', payload.displayName || payload.name || payload.username || '');
        // remove token from URL
        params.delete('token');
        const newUrl = window.location.pathname + (params.toString() ? '?' + params.toString() : '');
        window.history.replaceState({}, '', newUrl);
        return true;
      }
    } catch (e) {
      console.error('restoreSession token flow failed', e);
    }
  }

  // 2) cached session
  const cached = readKey('_upf');
  if (cached) return true;

  // 3) validate with backend (/auth/validar)
  try {
    const base = import.meta.env.VITE_API_AUTH || import.meta.env.VITE_API_BASE || '';
    const res = await fetch(`${base.replace(/\/$/, '')}/auth/validar`, {
      method: 'GET',
      credentials: 'include',
      headers: { Accept: 'application/json' },
    });
    if (res.ok) {
      const data = await res.json();
      storeKey('_upf', data);
      storeKey('_uln', data.displayName || data.name || data.username || '');
      return true;
    }
    return false;
  } catch (e) {
    console.error('restoreSession validate failed', e);
    return false;
  }
}

export function logoutRedirect() {
  clearSessionCache();
  // attempt server logout
  try {
    const base = import.meta.env.VITE_API_AUTH || import.meta.env.VITE_API_BASE || '';
    fetch(`${base.replace(/\/$/, '')}/apiauth/logout`, { method: 'POST', credentials: 'include' })
      .catch(() => {});
  } catch (e) {
    // ignore
  }
  const login = import.meta.env.VITE_API_SA || '/';
  window.location.href = login as string;
}

export function getUserId(): number | null {
  const userProfile = readKey('_upf') as any;
  if (userProfile && userProfile.user && typeof userProfile.user.id === 'number') {
    return userProfile.user.id;
  }
  return null;
}

export function getUserFullName(): string {
  const userProfile = readKey('_upf') as any;
  if (userProfile && userProfile.user && typeof userProfile.user.fullname === 'string') {
    return userProfile.user.fullname;
  }
  return '';
}

export { parseJwtPayload, APP_ID };
