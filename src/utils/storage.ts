import { purgeCampanhaDrafts } from './campanhaDraftPurge';

const SALT_KEY = 'security_salt';

function getSalt() {
  let s = sessionStorage.getItem(SALT_KEY);
  if (!s) {
    s = Math.random().toString(36).slice(2, 10);
    sessionStorage.setItem(SALT_KEY, s);
  }
  return s;
}

export function storeKey(key: string, value: unknown) {
  try {
    const raw = JSON.stringify(value);
    const salted = `${getSalt()}|${raw}`;
    const encoded = btoa(unescape(encodeURIComponent(salted)));
    sessionStorage.setItem(key, encoded);
  } catch (e) {
    console.error('storage: failed to store', key, e);
  }
}

export function readKey<T = unknown>(key: string): T | null {
  try {
    const encoded = sessionStorage.getItem(key);
    if (!encoded) return null;

    try {
      return JSON.parse(encoded) as T;
    } catch {
      // fall through to the legacy salted/base64 format below
    }

    const salted = decodeURIComponent(escape(atob(encoded)));
    const parts = salted.split('|');
    parts.shift();
    const raw = parts.join('|');
    return JSON.parse(raw) as T;
  } catch (e) {
    console.error('storage: failed to read', key, e);
    return null;
  }
}

export function removeKey(key: string) {
  sessionStorage.removeItem(key);
}

export function clearSessionCache() {
  removeKey('_upf');
  removeKey('_uln');
  removeKey('_nav_m');
  removeKey('_u_apps');
  purgeCampanhaDrafts();
}

export default {
  storeKey,
  readKey,
  removeKey,
  clearSessionCache,
};
