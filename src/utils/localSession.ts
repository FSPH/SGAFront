/**
 * Sessão da autenticação própria (VITE_AUTH_MODE=local). Os tokens vivem em cookies httpOnly (o front nunca os vê); aqui fica só o
 * perfil de /api/auth/me no sessionStorage, nas mesmas chaves que o resto do app já lê: `_upf` (usuário/empresa), `_uln` (nome) e
 * `_nav_m` (permissões nomeadas, em modo local).
 */
import { apiClient } from '@/lib/apiClient';
import { meSchema, type LoginInput, type Me } from '@/shared/auth';
import { runBeforeLogoutHandlers } from './authHelpers';
import { localHomePath } from './localPermissions';
import { clearSessionCache, readKey, storeKey } from './storage';

export interface LocalSession {
  user: { id: number; fullname: string; email: string; isEmpresaAdmin: boolean; isSuperAdmin: boolean; mustChangePassword: boolean };
  empresa: { id: number; nome: string; slug: string } | null;
}

export function applyMe(me: Me): void {
  const session: LocalSession = {
    user: {
      id: me.usuario.id, fullname: me.usuario.nome, email: me.usuario.email,
      isEmpresaAdmin: me.usuario.isEmpresaAdmin, isSuperAdmin: me.usuario.isSuperAdmin, mustChangePassword: me.usuario.mustChangePassword,
    },
    empresa: me.empresa,
  };
  storeKey('_upf', session);
  storeKey('_uln', me.usuario.nome);
  storeKey('_nav_m', me.permissoes);
}

export function readLocalSession(): LocalSession | null {
  const s = readKey<LocalSession>('_upf');
  return s && s.user && typeof s.user.id === 'number' ? s : null;
}

const parseMe = (raw: unknown): Me => {
  const parsed = meSchema.safeParse(raw);
  if (!parsed.success) throw new Error('Resposta inesperada do servidor.');
  return parsed.data;
};

/** Carrega o perfil e as permissões efetivas (GET /api/auth/me). Em 401 o apiClient renova a sessão antes de desistir. */
export async function loadMe(): Promise<Me> {
  const me = parseMe(await apiClient<unknown>('/api/auth/me'));
  applyMe(me);
  return me;
}

/** Login da empresa (slug vazio = `padrao`, decidido pelo back) ou do super-admin (`plataforma`). */
export async function loginLocal(input: LoginInput, plataforma = false): Promise<Me> {
  const slug = input.slug?.trim();
  const body = plataforma ? { email: input.email, senha: input.senha } : { ...(slug ? { slug } : {}), email: input.email, senha: input.senha };
  const raw = await apiClient<unknown>(plataforma ? '/api/platform/auth/login' : '/api/auth/login', {
    method: 'POST', body: JSON.stringify(body), skipAuthRedirect: true,
  });
  const me = parseMe(raw);
  clearSessionCache(); // outro usuário no mesmo navegador não herda rascunhos
  applyMe(me);
  return me;
}

export async function changePassword(input: { senhaAtual: string; novaSenha: string }): Promise<Me> {
  const me = parseMe(await apiClient<unknown>('/api/auth/trocar-senha', { method: 'POST', body: JSON.stringify(input) }));
  applyMe(me);
  return me;
}

/** Para onde ir após autenticar: troca obrigatória, tela de plataforma (super-admin) ou a primeira tela permitida. */
export function homePathForMe(me: Me): string {
  if (me.usuario.mustChangePassword) return '/trocar-senha';
  return localHomePath(me.permissoes) ?? '/403';
}

export async function logoutLocal(): Promise<void> {
  await runBeforeLogoutHandlers().catch(() => undefined);
  try {
    await apiClient('/api/auth/logout', { method: 'POST', skipAuthRedirect: true });
  } catch {
    // cookies expiram sozinhos; o cache local é limpo de qualquer forma
  }
  clearSessionCache();
  window.location.hash = '#/login';
}
