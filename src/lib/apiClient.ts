/**
 * A wrapper around the native fetch API to provide robust error handling
 * and JSON parsing. Automatically catches HTTP errors and invalid JSON responses
 * preventing the app from crashing.
 */

interface FetchOptions extends RequestInit {
  // Add custom options here if needed, like automatic authentication tokens
}

export async function apiClient<T>(
  url: string,
  options: FetchOptions = {}
): Promise<T> {
  const defaultHeaders = {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  };

  const config: RequestInit = {
    ...options,
    headers: {
      ...defaultHeaders,
      ...options.headers,
    },
  };

  try {
    const response = await fetch(url, config);
    const contentType = response.headers.get('content-type');

    let data;
    if (contentType && contentType.includes('application/json')) {
      // Validate JSON safely
      try {
        data = await response.json();
      } catch (jsonError) {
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
