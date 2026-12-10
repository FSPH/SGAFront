/**
 * A wrapper around the native fetch API to provide robust error handling
 * and JSON parsing. Automatically catches HTTP errors and invalid JSON responses
 * preventing the app from crashing.
 */

interface FetchOptions extends RequestInit {
  // When true, do not redirect to login on auth-related API responses.
  skipAuthRedirect?: boolean;
  /** Interno: a requisição já foi refeita após renovar a sessão (evita laço). */
  _retried?: boolean;
}

import { getSaLoginUrl } from '@/utils/authHelpers';
import { purgeCampanhaDrafts } from '@/utils/campanhaDraftPurge';
import { clearSessionCache } from '@/utils/storage';
import { isLocalAuth } from '@/lib/authMode';
import { requestFinished, requestStarted } from '@/lib/requestActivity';
import { setBillingState } from '@/lib/billingState';
import type { EstadoAcesso } from '@/pages/assinaturaService';

const BILLING_ESTADOS: ReadonlySet<string> = new Set([
  'ISENTA', 'TRIAL', 'ATIVA', 'AVISO', 'RESTRITA', 'SUSPENSA', 'CORTADA',
]);

const BILLING_RESTRICTED_CODES: ReadonlySet<string> = new Set([
  'BILLING_RESTRICTED', 'BILLING_SUSPENDED',
]);

/** Base da API quando o app roda via file:// (Electron) sem VITE_API_BASE. */
export const API_FALLBACK: string = import.meta.env.VITE_API_FALLBACK || 'http://172.23.84.102:3001';

/**
 * Erro de resposta HTTP não-2xx. Erros de rede (fetch rejeitado) NÃO são ApiError,
 * o que permite distinguir "o servidor recusou" de "sem conexão".
 */
export class ApiError extends Error {
  status: number;
  code?: string;
  fields?: Record<string, string>;
  /** Cabeçalho `Retry-After` (segundos) das respostas 429; ausente nas demais. */
  retryAfterSeconds?: number;
  /** Corpo JSON da resposta de erro (ex.: o recurso já existente num 409). Não logar: pode carregar dado pessoal. */
  body?: unknown;

  constructor(message: string, status: number, code?: string, fields?: Record<string, string>, retryAfterSeconds?: number, body?: unknown) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.fields = fields;
    this.retryAfterSeconds = retryAfterSeconds;
    this.body = body;
  }
}

/**
 * Tira de uma URL/path o que é segredo antes de mensagens de erro e logs: nas rotas /api/public/ o token do
 * agendamento vai no path (`/agendamentos/<token>[/acao]`), então segmentos longos viram `[token]`. Query some.
 */
export function redactUrlForLog(url: string): string {
  const [pathPart] = url.split(/[?#]/);
  if (!pathPart.includes('/api/public/')) return pathPart;
  return pathPart
    .split('/')
    .map((seg) => (seg.length >= 20 && /^[A-Za-z0-9_-]+$/.test(seg) ? '[token]' : seg))
    .join('/');
}

// ── Sessão local: renovação (refresh) single-flight ─────────────────────────
// O back trata o reuso concorrente de um refresh como ataque (ver docs/identidade.md): só UMA requisição de refresh por vez;
// as demais 401 esperam a mesma promessa e refazem a chamada.
let refreshInflight: Promise<boolean> | null = null;
let lastRefreshOkAt = 0;

/** true = sessão renovada; false = sessão expirada (401/403); rejeita em erro transitório (rede, 5xx, 429). */
export function refreshSession(): Promise<boolean> {
  if (!refreshInflight) {
    refreshInflight = apiClient<unknown>('/api/auth/refresh', { method: 'POST', skipAuthRedirect: true })
      .then(() => { lastRefreshOkAt = Date.now(); return true; })
      .catch((e: unknown) => {
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) return false;
        throw e;
      })
      .finally(() => { refreshInflight = null; });
  }
  return refreshInflight;
}

/** Só para testes. */
export function resetRefreshStateForTests(): void {
  refreshInflight = null;
  lastRefreshOkAt = 0;
}

const NO_REFRESH_RE = /\/api\/(platform\/)?auth\/(login|refresh|logout)(\?|$)/;

/** Sessão local expirada: limpa o cache e vai ao /login (HashRouter), sem laço se já estiver lá. */
export function handleLocalSessionExpired(): void {
  clearSessionCache();
  purgeCampanhaDrafts();
  if (!/^#\/?login/.test(window.location.hash)) window.location.hash = '#/login?expirou=1';
}

export async function apiClient<T>(
  url: string,
  options: FetchOptions = {}
): Promise<T> {
  const { skipAuthRedirect = false, _retried = false, ...requestOptions } = options;
  const startedAt = Date.now();

  // Rotas públicas (/api/public/) têm CORS próprio que só libera `Content-Type`: não mande Cache-Control/Pragma/Expires
  // (o `cache: 'no-store'` do fetch já cobre) e só envie Content-Type quando há corpo (GET sem ele nem faz preflight).
  const isPublic = url.includes('/api/public/');
  const defaultHeaders: Record<string, string> = isPublic
    ? {
        Accept: 'application/json',
        ...(requestOptions.body != null ? { 'Content-Type': 'application/json' } : {}),
      }
    : {
        'Content-Type': 'application/json',
        Accept: 'application/json',
        'Cache-Control': 'no-cache, no-store, must-revalidate',
        Pragma: 'no-cache',
        Expires: '0',
      };

  const config: RequestInit = {
    credentials: 'include',
    cache: 'no-store', // Fix cache issue globally
    ...requestOptions,
    headers: {
      ...defaultHeaders,
      ...requestOptions.headers,
    },
  };

  // Resolve URL se for relativa
  let targetUrl = url;
  if (url.startsWith('/')) {
    const apiBase = import.meta.env.VITE_API_BASE;
    if (window.location.protocol === 'file:') {
      targetUrl = `${(apiBase || API_FALLBACK).replace(/\/$/, '')}${url}`;
    } else if (apiBase) {
      targetUrl = `${apiBase.replace(/\/$/, '')}${url}`;
    }
  }

  requestStarted();
  try {
    const response = await fetch(targetUrl, config);
    const contentType = response.headers.get('content-type');

    // X-Billing-State: atualiza o estado global de cobrança se presente.
    const billingHeader = response.headers.get('x-billing-state');
    if (billingHeader && BILLING_ESTADOS.has(billingHeader)) {
      setBillingState(billingHeader as EstadoAcesso);
    }

    // If backend sent a rotated token for front usage, expose it in-memory
    const newToken = response.headers.get('x-new-token');
    if (newToken) {
      // store in-memory on window as lightweight holder (not persisted)
      try {
        (window as Window & { __auth_token?: string }).__auth_token = newToken;
      } catch {
        // ignore
      }
    }

    let data;
    if (contentType && contentType.includes('application/json')) {
      // Validate JSON safely
      try {
        data = await response.json();
      } catch {
        throw new Error(`Servidor retornou JSON inválido para ${redactUrlForLog(url)}`);
      }
    } else {
      // Falha ao retornar JSON - Exibe o conteúdo de texto para debug
      const text = await response.text();
      console.error(`Resposta não-JSON da API (${redactUrlForLog(url)}):`, text.substring(0, 200));
      throw new Error(
        `A API não retornou dados no formato esperado (status: ${response.status})`
      );
    }

    if (!response.ok) {
      const retryAfterHdr = Number(response.headers.get('retry-after'));
      const failure = new ApiError(
        data?.error || `Erro de API ${response.status}: ${response.statusText}`,
        response.status,
        data?.code,
        data?.fields,
        Number.isFinite(retryAfterHdr) && retryAfterHdr > 0 ? retryAfterHdr : undefined,
        data,
      );
      // 402 com código BILLING_RESTRICTED / BILLING_SUSPENDED: redireciona para /admin/assinatura.
      if (response.status === 402 && data?.code != null && BILLING_RESTRICTED_CODES.has(String(data.code))) {
        if (!/^#\/?admin\/assinatura/.test(window.location.hash)) {
          window.location.hash = '#/admin/assinatura';
        }
        throw failure;
      }

      if (isLocalAuth()) {
        if (!skipAuthRedirect && response.status === 401 && !NO_REFRESH_RE.test(url)) {
          let renewed = false;
          try {
            // Requisição iniciada antes de outra renovação já concluída: basta refazer (não rotaciona de novo).
            renewed = startedAt < lastRefreshOkAt || (await refreshSession());
          } catch {
            throw failure; // erro transitório ao renovar: mantém a sessão, só falha esta chamada
          }
          if (renewed && !_retried) return apiClient<T>(url, { ...options, _retried: true });
          handleLocalSessionExpired();
        }
        throw failure;
      }
      // handle auth-related codes
      if (!skipAuthRedirect && (response.status === 401 || response.status === 503)) {
        try {
          // clear session cache and redirect to login
          sessionStorage.removeItem('_upf');
          sessionStorage.removeItem('_nav_m');
          purgeCampanhaDrafts();
        } finally {
          const login = getSaLoginUrl();
          window.location.href = login;
        }
      }

      throw failure;
    }

    return data as T;
  } catch (error) {
    if (error instanceof Error) {
      throw error;
    }
    throw new Error('Erro desconhecido de rede ou no servidor.');
  } finally {
    requestFinished();
  }
}
