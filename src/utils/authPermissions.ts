import { readKey, storeKey } from './storage';
import { APP_ID } from './authHelpers';
import { apiClient } from '@/lib/apiClient';

function normalizeRouteValue(value: unknown): string | null {
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    return normalized || null;
  }

  if (value && typeof value === 'object') {
    const candidate =
      (value as { path?: unknown }).path ??
      (value as { link?: unknown }).link ??
      (value as { route?: unknown }).route ??
      (value as { url?: unknown }).url ??
      (value as { pathname?: unknown }).pathname;

    if (typeof candidate === 'string') {
      const normalized = candidate.trim().toLowerCase();
      return normalized || null;
    }
  }

  return null;
}

type JsonRecord = any;

function extractGroupIds(upf: JsonRecord): number[] {
  const directGroupIds =
    upf?.groups_ids ??
    upf?.groupsIds ??
    upf?.group_ids ??
    upf?.groupIds ??
    upf?.user?.groups_ids ??
    upf?.user?.groupsIds ??
    upf?.user?.group_ids ??
    upf?.user?.groupIds;

  if (Array.isArray(directGroupIds)) {
    return directGroupIds.map((groupId) => Number(groupId)).filter(Boolean);
  }

  const arrayGroups = Array.isArray(upf?.groups) ? upf.groups : Array.isArray(upf?.user?.groups) ? upf.user.groups : [];
  const nestedGroupIds = arrayGroups
    .map((group: JsonRecord) => group?.id ?? group?.group_id ?? group?.groupId)
    .filter(Boolean)
    .map((groupId: unknown) => Number(groupId))
    .filter(Boolean);

  const singleGroupId =
    upf?.id_group ??
    upf?.group_id ??
    upf?.groupId ??
    upf?.idGroup ??
    upf?.id_grupo ??
    upf?.grupo_id ??
    upf?.user?.id_group ??
    upf?.user?.group_id ??
    upf?.user?.groupId ??
    upf?.user?.idGroup ??
    upf?.user?.id_grupo ??
    upf?.user?.grupo_id;

  if (nestedGroupIds.length > 0) {
    return nestedGroupIds;
  }

  if (singleGroupId) {
    return [Number(singleGroupId)].filter(Boolean);
  }

  return [];
}

function extractApplicationId(item: JsonRecord): number | null {
  const applicationId =
    item?.id_application ??
    item?.applicationId ??
    item?.idApplication ??
    item?.app_id ??
    item?.application_id;

  const normalized = Number(applicationId);
  return Number.isFinite(normalized) ? normalized : null;
}

export async function syncPermissions(force = false) {
  const cache = readKey('_nav_m');
  if (Array.isArray(cache) && cache.length > 0 && !force) {
    return cache;
  }

  const upf = readKey<JsonRecord>('_upf');
  
  if (!upf) {
    storeKey('_nav_m', []);
    return [];
  }

  const groups = extractGroupIds(upf);
  if (groups.length === 0) {
    storeKey('_nav_m', []);
    return [];
  }

  const results: string[] = [];
  const base = import.meta.env.VITE_API_AUTH || import.meta.env.VITE_API_BASE || '';

  for (const gid of groups) {
    try {
      const url = `${base.replace(/\/$/, '')}/permissionsLinksGroups/byGroup/${gid}`;
      
      const response = await apiClient<JsonRecord[] | { data?: JsonRecord[] }>(url, { method: 'GET' });
      const items = Array.isArray(response) ? response : response?.data || [];
      console.log(`[PERMISSIONS DEBUG] Fetched ${items.length} items for group ${gid} from ${url}`);
      
      for (const item of items) {
        const applicationId = extractApplicationId(item);
        const route = normalizeRouteValue(item);
        
        console.log(`[PERMISSIONS DEBUG] Item route: "${route}", Item APP_ID: ${applicationId}, Expected APP_ID: ${APP_ID}`);

        if (applicationId === APP_ID && route) {
          results.push(route);
        }
      }
    } catch {
      // silently continue if group fetch fails
    }
  }

  const unique = Array.from(new Set(results));
  console.log('[PERMISSIONS DEBUG] Final allowed routes:', unique);
  storeKey('_nav_m', unique);
  
  return unique;
}

export default { syncPermissions };
