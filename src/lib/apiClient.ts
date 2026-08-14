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

export async function apiClient<T>(
  url: string,
  options: FetchOptions = {}
): Promise<T> {
  const { skipAuthRedirect = false, ...requestOptions } = options;

  const defaultHeaders = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
    'Cache-Control': 'no-cache, no-store, must-revalidate',
    Pragma: 'no-cache',
    Expires: '0',
  };

  const config: RequestInit = {
    credentials: 'include',
    ...requestOptions,
    headers: {
      ...defaultHeaders,
      ...requestOptions.headers,
    },
  };

  // Resolve URL se for relativa
  let targetUrl = url;
  if (url.startsWith('/')) {
    const apiBase = import.meta.env.VITE_API_BASE || 'http://172.23.42.30:3001';
    // Se estiver em file:// ou em produção fora do Vite Dev Server, força a URL do backend
    if (window.location.protocol === 'file:' || !window.location.port || window.location.port !== '5173') {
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
        throw new Error(`Servidor retornou JSON inválido para ${url}`);
      }
    } else {
      // Falha ao retornar JSON - Exibe o conteúdo de texto para debug
      const text = await response.text();
      console.error(`Resposta não-JSON da API (${url}):`, text.substring(0, 200));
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
        } finally {
          const login = getSaLoginUrl();
          window.location.href = login;
        }
      }

      const errorMessage = data?.error || `Erro de API ${response.status}: ${response.statusText}`;
      throw new Error(errorMessage);
    }

    return data as T;
  } catch (error) {
    if (error instanceof Error) {
      throw error;
    }
    throw new Error('Erro desconhecido de rede ou no servidor.');
  }
}
