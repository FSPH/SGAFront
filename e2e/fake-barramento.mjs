/**
 * Barramento de autenticação FALSO para os testes E2E (substitui o SSO real).
 * O token vem do cookie `auth_token` (ou Authorization: Bearer) e identifica o usuário de teste:
 *   e2e-admin    -> id 1, grupo 1 (links /admin, /operator, /workflows, ... da aplicação 9)
 *   e2e-operador -> id 2, grupo 2 (só /operator)
 * Rotas imitadas: GET /auth/validar, GET /permissionsLinksGroups/byGroup/:id, POST /auth/auditoria/confirmar,
 * POST /apiauth/logout. Tudo que não for isso responde 404 e fica no log (ajuda a achar chamadas novas do front).
 */
import http from 'node:http';

const PORT = Number(process.env.E2E_AUTH_PORT || 3908);
const APP_ID = 9;

const USERS = {
  'e2e-admin': { id: 1, user: 'admin.e2e', username: 'admin.e2e', name: 'Admin E2E', displayName: 'Admin E2E', groups: [{ id: 1 }], groups_ids: [1] },
  'e2e-operador': { id: 2, user: 'operador.e2e', username: 'operador.e2e', name: 'Operador E2E', displayName: 'Operador E2E', groups: [{ id: 2 }], groups_ids: [2] },
};

const link = (path) => ({ id_application: APP_ID, link: path, path });
const LINKS = {
  1: ['/admin', '/administrador', '/operator', '/workflows', '/totem-selection', '/quick-access', '/recepcao'].map(link),
  2: ['/operator', '/quick-access'].map(link),
};

const tokenOf = (req) => {
  const cookie = (req.headers.cookie || '').split(';').map((p) => p.trim()).find((p) => p.startsWith('auth_token='));
  if (cookie) return cookie.slice('auth_token='.length);
  const auth = req.headers.authorization;
  return auth ? auth.split(' ')[1] : undefined;
};

const json = (res, status, body) => {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
};

const server = http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x');
  const path = url.pathname;

  if (req.method === 'GET' && path === '/health') return json(res, 200, { ok: true });

  if (req.method === 'GET' && path === '/auth/validar') {
    const user = USERS[tokenOf(req)];
    return user ? json(res, 200, { user }) : json(res, 401, { message: 'Token inválido' });
  }

  const byGroup = /^\/permissionsLinksGroups\/byGroup\/(\d+)\/?$/.exec(path);
  if (req.method === 'GET' && byGroup) return json(res, 200, LINKS[Number(byGroup[1])] ?? []);

  if (req.method === 'POST' && (path === '/auth/auditoria/confirmar' || path === '/apiauth/logout')) {
    req.resume();
    return json(res, 200, { success: true });
  }

  console.warn(`[fake-barramento] rota não simulada: ${req.method} ${req.url}`);
  return json(res, 404, { message: 'não simulado' });
});

server.listen(PORT, '0.0.0.0', () => console.log(`[fake-barramento] http://0.0.0.0:${PORT}`));
