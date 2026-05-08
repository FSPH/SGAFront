import { readKey, storeKey } from './storage';
import { APP_ID } from './authHelpers';
import { apiClient } from '@/lib/apiClient';

export async function syncPermissions(force = false) {
  const cache = readKey('_nav_m');
  if (cache && !force) return cache;

  const upf = readKey('_upf') as any;
  if (!upf || !Array.isArray(upf.groups)) {
    storeKey('_nav_m', []);
    return [];
  }

  const groups: number[] = upf.groups.map((g: any) => g.id).filter(Boolean);
  const results: string[] = [];

  const base = import.meta.env.VITE_API_AUTH || import.meta.env.VITE_API_BASE || '';

  for (const gid of groups) {
    try {
      const url = `${base.replace(/\/$/, '')}/permissionsLinksGroups/byGroup/${gid}`;
      const items = await apiClient<any[]>(url, { method: 'GET' });
      for (const it of items || []) {
        if (it.applicationId === APP_ID && it.link) results.push(it.link);
      }
    } catch (e) {
      console.warn('syncPermissions: failed group', gid, e);
    }
  }

  const unique = Array.from(new Set(results));
  storeKey('_nav_m', unique);
  return unique;
}

export default { syncPermissions };
