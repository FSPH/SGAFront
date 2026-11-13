/**
 * A wrapper around the native fetch API to provide robust error handling
 * and JSON parsing. Automatically catches HTTP errors and invalid JSON responses
 * preventing the app from crashing.
 */

interface FetchOptions extends RequestInit {
  // When true, do not redirect to login on auth-related API responses.
  skipAuthRedirect?: boolean;
}

import { getSaLoginUrl } from '@/utils/authHelpers';
import { purgeCampanhaDrafts } from '@/utils/campanhaDraftPurge';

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

export async function apiClient<T>(
  url: string,
  options: FetchOptions = {}
): Promise<T> {
  const { skipAuthRedirect = false, ...requestOptions } = options;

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

  try {
    const response = await fetch(targetUrl, config);
    const contentType = response.headers.get('content-type');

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

      const errorMessage = data?.error || `Erro de API ${response.status}: ${response.statusText}`;
      const retryAfter = Number(response.headers.get('retry-after'));
      throw new ApiError(
        errorMessage,
        response.status,
        data?.code,
        data?.fields,
        Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter : undefined,
        data,
      );
    }

    return data as T;
  } catch (error) {
    if (error instanceof Error) {
      throw error;
    }
    throw new Error('Erro desconhecido de rede ou no servidor.');
  }
}
