import { readKey, storeKey, removeKey, clearSessionCache } from './storage';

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

type JsonRecord = any;

function mergeGroupsIfSameUser(currentUpf: JsonRecord | null, newData: JsonRecord | null): JsonRecord | null {
  if (!currentUpf || !newData) return newData;
  const currentId = currentUpf?.user?.id ?? currentUpf?.id;
  const newId = newData?.user?.id ?? newData?.id;

  if (currentId !== newId) return newData;

  const finalData = { ...newData };

  const preserveKeys = (source: JsonRecord, target: JsonRecord, keys: string[]) => {
    if (!source || !target) return;
    for (const key of keys) {
      if (source[key] !== undefined && (target[key] === undefined || (Array.isArray(target[key]) && target[key].length === 0))) {
        target[key] = source[key];
      }
    }
  };

  const groupKeys = [
    'groups', 'groups_ids', 'groupsIds', 'group_ids', 'groupIds', 
    'id_group', 'group_id', 'idGroup', 'id_grupo', 'grupo_id'
  ];

  preserveKeys(currentUpf, finalData, groupKeys);

  if (currentUpf.user) {
    if (!finalData.user) {
      finalData.user = {};
    } else {
      finalData.user = { ...finalData.user };
    }
    preserveKeys(currentUpf.user, finalData.user, groupKeys);
  }

  return finalData;
}

export async function restoreSession(): Promise<boolean> {
  // 1) token from URL
  const params = new URLSearchParams(window.location.search);
  const token = params.get('token');
  if (token) {
    try {
      const payload = parseJwtPayload(token);
      if (payload) {
        const currentUpf = readKey<JsonRecord>('_upf');
        const currentId = currentUpf?.user?.id ?? currentUpf?.id;
        const newId = payload?.user?.id ?? payload?.id;

        if (currentUpf && currentId !== newId) {
          removeKey('_nav_m');
          removeKey('_u_apps');
        } else if (!currentUpf) {
          // Se não havia sessão anterior, garanta que o cache esteja limpo
          removeKey('_nav_m');
          removeKey('_u_apps');
        }

        const mergedPayload = mergeGroupsIfSameUser(currentUpf, payload);
        storeKey('_upf', mergedPayload);
        storeKey('_uln', mergedPayload.displayName || mergedPayload.name || mergedPayload.username || '');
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
      headers: { 
        Accept: 'application/json',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
        Expires: '0'
      },
      cache: 'no-store'
    });
    if (res.ok) {
      const data = await res.json();

      const currentUpf = readKey<JsonRecord>('_upf');
      const currentId = currentUpf?.user?.id ?? currentUpf?.id;
      const newId = data?.user?.id ?? data?.id;

      if (currentUpf && currentId !== newId) {
        removeKey('_nav_m');
        removeKey('_u_apps');
      }

      const mergedData = mergeGroupsIfSameUser(currentUpf, data);
      storeKey('_upf', mergedData);
      storeKey('_uln', mergedData.displayName || mergedData.name || mergedData.username || '');
      return true;
    }
    return false;
  } catch (e) {
    console.error('restoreSession validate failed', e);
    return false;
  }
}

export function getSaLoginUrl(): string {
  const envUrl = import.meta.env.VITE_API_SA;
  if (envUrl && envUrl !== '/') return envUrl;
  if (typeof window !== 'undefined' && window.location && window.location.hostname) {
    return `http://${window.location.hostname}:3007`;
  }
  return '/';
}

type BeforeLogoutHandler = () => Promise<void> | void;
const beforeLogoutHandlers = new Set<BeforeLogoutHandler>();

/** Tempo máximo esperando os handlers de pré-logout (ex.: liberar a sala) antes de seguir. */
const BEFORE_LOGOUT_TIMEOUT_MS = 2000;

/**
 * Registra uma ação assíncrona a executar ANTES de a sessão ser limpa no logout
 * (ex.: liberar a sala ocupada, que exige o token ainda válido). Retorna o "unregister".
 */
export function registerBeforeLogout(handler: BeforeLogoutHandler): () => void {
  beforeLogoutHandlers.add(handler);
  return () => {
    beforeLogoutHandlers.delete(handler);
  };
}

export async function runBeforeLogoutHandlers(): Promise<void> {
  if (beforeLogoutHandlers.size === 0) return;
  const running = Promise.allSettled(Array.from(beforeLogoutHandlers).map((h) => Promise.resolve().then(h)));
  const timeout = new Promise<void>((resolve) => setTimeout(resolve, BEFORE_LOGOUT_TIMEOUT_MS));
  await Promise.race([running, timeout]);
}

/**
 * Encerra a sessão. Antes de limpar o cache executa os handlers registrados
 * (liberação da sala). Use `{ runHandlers: false }` quando a sessão já é inválida
 * (ex.: falha de validação), pois nenhuma chamada autenticada funcionaria.
 */
export async function logoutRedirect(options: { runHandlers?: boolean } = {}): Promise<void> {
  if (options.runHandlers !== false) {
    await runBeforeLogoutHandlers();
  }
  clearSessionCache();
  // attempt server logout
  try {
    const base = import.meta.env.VITE_API_AUTH || import.meta.env.VITE_API_BASE || '';
    fetch(`${base.replace(/\/$/, '')}/apiauth/logout`, { method: 'POST', credentials: 'include' })
      .catch(() => { });
  } catch {
    // ignore
  }
  const login = getSaLoginUrl();
  window.location.href = login;
}

export function getUserId(): number | null {
  const userProfile = readKey<JsonRecord>('_upf');
  if (userProfile && userProfile.user && typeof userProfile.user.id === 'number') {
    return userProfile.user.id;
  }
  return null;
}

export function getUserFullName(): string {
  const userProfile = readKey<JsonRecord>('_upf');
  if (userProfile && userProfile.user && typeof userProfile.user.fullname === 'string') {
    return userProfile.user.fullname;
  }
  return '';
}

/** Nome da empresa da sessão local (`_upf.empresa.nome`); vazio no barramento / super-admin. */
export function getEmpresaName(): string {
  const userProfile = readKey<JsonRecord>('_upf');
  return typeof userProfile?.empresa?.nome === 'string' ? userProfile.empresa.nome : '';
}

/** Papel exibido no menu (sessão local): super-admin, administrador ou operador. */
export function getLocalRoleLabel(): string {
  const user = readKey<JsonRecord>('_upf')?.user;
  if (user?.isSuperAdmin) return 'Super-admin';
  return user?.isEmpresaAdmin ? 'Administrador' : 'Operador';
}

export { parseJwtPayload, APP_ID };
