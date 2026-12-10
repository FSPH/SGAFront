/** Cliente HTTP mínimo da API real (porta do compose) para preparar e conferir dados nos testes E2E. */
export const API_URL = process.env.E2E_API_URL || 'http://localhost:3101';

export const TOKENS = { admin: 'e2e-admin', operador: 'e2e-operador' } as const;

export async function waitForApi(timeoutMs = 90_000) {
  const start = Date.now();
  let last = '';
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(`${API_URL}/health`);
      if (res.ok) return;
      last = `HTTP ${res.status}`;
    } catch (e) {
      last = e instanceof Error ? e.message : String(e);
    }
    await new Promise((r) => setTimeout(r, 1500));
  }
  throw new Error(`API E2E não respondeu em ${API_URL} (rode "npm run e2e:up"): ${last}`);
}

export function apiAs(token: string) {
  const call = async (method: string, path: string, body?: unknown) => {
    const res = await fetch(`${API_URL}${path}`, {
      method,
      headers: { 'content-type': 'application/json', cookie: `auth_token=${token}` },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const text = await res.text();
    if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${text}`);
    return text ? JSON.parse(text) : null;
  };
  return {
    get: (path: string) => call('GET', path),
    post: (path: string, body?: unknown) => call('POST', path, body),
    put: (path: string, body?: unknown) => call('PUT', path, body),
    patch: (path: string, body?: unknown) => call('PATCH', path, body),
    delete: (path: string, body?: unknown) => call('DELETE', path, body),
  };
}

export const adminApi = () => apiAs(TOKENS.admin);
