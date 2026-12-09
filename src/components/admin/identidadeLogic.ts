import { ApiError } from "@/lib/apiClient";
import type { Role, Usuario } from "@/shared/identidade";
import { normalizeText } from "./permissionMatrixLogic";

/** Escopo das telas de papéis/usuários: a empresa do próprio usuário ou, para o super-admin, a empresa escolhida. */
export type IdentidadeScope = { kind: "empresa" } | { kind: "plataforma"; empresaId: number };

export interface IdentidadePaths {
  roles: string;
  usuarios: string;
  permissoes: string;
}

export function identidadePaths(scope: IdentidadeScope): IdentidadePaths {
  return scope.kind === "empresa"
    ? { roles: "/api/admin/roles", usuarios: "/api/admin/usuarios", permissoes: "/api/admin/permissoes" }
    : { roles: `/api/platform/empresas/${scope.empresaId}/roles`, usuarios: `/api/platform/empresas/${scope.empresaId}/usuarios`, permissoes: "/api/platform/permissoes" };
}

/** Rotas das telas no front (empresa: /admin/...; plataforma: /plataforma/... com ?empresa=<id>). */
export const IDENTIDADE_ROUTES = {
  usuarios: "/admin/usuarios",
  papeis: "/admin/papeis",
  plataformaUsuarios: "/plataforma/usuarios",
  plataformaPapeis: "/plataforma/papeis",
} as const;

export const platformScopeLink = (path: string, empresaId: number, extra: Record<string, string> = {}): string => {
  const q = new URLSearchParams({ empresa: String(empresaId), ...extra });
  return `${path}?${q.toString()}`;
};

/** Id de empresa válido (inteiro positivo) vindo da URL; senão null. */
export const parseEmpresaParam = (raw: string | null | undefined): number | null =>
  raw !== null && raw !== undefined && /^\d{1,9}$/.test(raw) && Number(raw) >= 1 ? Number(raw) : null;

// ── Permissões do ator (a UI esconde/desabilita; o back é a autoridade) ──────

export const PLATFORM_KEY = "plataforma.empresas.gerir";
export const isPlatformActor = (permissions: readonly string[]): boolean => permissions.includes(PLATFORM_KEY);

export interface IdentidadeAccess {
  canRead: boolean;
  canManage: boolean;
}

/** `usuarios` ou `papeis`: o super-admin (plataforma) gere tudo; na empresa vale `.gerir` (e `.ler` para só consultar). */
export function identidadeAccess(permissions: readonly string[], area: "usuarios" | "papeis"): IdentidadeAccess {
  if (isPlatformActor(permissions)) return { canRead: true, canManage: true };
  const manage = permissions.includes(`${area}.gerir`);
  return { canRead: manage || permissions.includes(`${area}.ler`), canManage: manage };
}

// ── Mensagens de erro ────────────────────────────────────────────────────────

const ERROR_TEXT: Record<string, string> = {
  PRIVILEGE_ESCALATION: "Você só pode conceder ou gerir o que você mesmo possui. Peça a um administrador da empresa para fazer esta alteração.",
  OUTSIDE_CEILING: "Uma das permissões está fora do teto da empresa. O SuperAdmin precisa ampliar o teto antes.",
  PLATFORM_ONLY_PERMISSION: "Uma das permissões é exclusiva da plataforma e não pode ser atribuída a uma empresa.",
  ADMIN_ONLY: "Somente um administrador da empresa pode criar, alterar ou promover administradores.",
  LAST_ADMIN: "A empresa precisa de ao menos um administrador ativo. Promova outro usuário a administrador antes de continuar.",
  SELF_MODIFICATION: "Você não pode alterar o próprio acesso nem redefinir a própria senha por aqui. Use a troca de senha da sua conta.",
  SELF_DEACTIVATION: "Você não pode desativar a própria conta.",
  ROLE_IN_USE: "Este papel está em uso por usuários. Remova o papel desses usuários antes de excluí-lo.",
  ROLE_NAME_IN_USE: "Já existe um papel com este nome nesta empresa. Escolha outro nome.",
  EMAIL_IN_USE: "Já existe um usuário com este e-mail nesta empresa.",
  UNKNOWN_PERMISSION: "Uma das permissões não existe mais no catálogo. Recarregue a página e tente novamente.",
  UNKNOWN_ROLE: "Um dos papéis escolhidos não existe mais nesta empresa. Recarregue a página e tente novamente.",
  GRANT_DENY_CONFLICT: "Uma permissão não pode ser permitida e negada ao mesmo tempo.",
  INVALID_CEILING: "O teto contém permissões inválidas (fora do catálogo ou exclusivas da plataforma).",
};

/** Mensagem amigável para os erros do back (por `code`); sem código conhecido usa a mensagem do servidor ou o texto padrão. */
export function identidadeErrorMessage(e: unknown, fallback = "Não foi possível concluir a operação."): string {
  if (e instanceof ApiError) {
    if (e.code && ERROR_TEXT[e.code]) return ERROR_TEXT[e.code];
    if (e.status === 403) return "Você não tem permissão para esta ação.";
    if (e.status === 404) return "O registro não foi encontrado. Ele pode ter sido removido: recarregue a lista.";
    if (e.status === 422 && e.message) return e.message;
    if (e.status === 429) return "Muitas tentativas. Aguarde um instante e tente novamente.";
    if (e.status >= 500) return fallback;
    return e.message || fallback;
  }
  return e instanceof Error && e.message ? e.message : fallback;
}

/** Texto do 409 ROLE_IN_USE com a contagem conhecida. */
export function roleInUseMessage(role: Pick<Role, "nome" | "usuarios">): string {
  const n = role.usuarios;
  return n > 0
    ? `O papel "${role.nome}" está em uso por ${n} ${n === 1 ? "usuário" : "usuários"}. Remova o papel ${n === 1 ? "dele" : "deles"} antes de excluir.`
    : ERROR_TEXT.ROLE_IN_USE;
}

/** Erro do back na criação de empresa que pertence a um campo do formulário (422 VALIDATION de CNPJ, CNPJ_IN_USE, SLUG_IN_USE). */
export function empresaErrorField(e: unknown): { field: "cnpj" | "slug"; message: string } | null {
  if (!(e instanceof ApiError)) return null;
  if (e.code === "CNPJ_IN_USE") return { field: "cnpj", message: e.message || "Já existe uma empresa com este CNPJ." };
  if (e.code === "SLUG_IN_USE") return { field: "slug", message: e.message || "Já existe uma empresa com este identificador." };
  if (e.status === 422 && /cnpj/i.test(e.message)) return { field: "cnpj", message: e.message };
  if (e.status === 422 && /slug|identificador/i.test(e.message)) return { field: "slug", message: e.message };
  return null;
}

// ── Usuários: filtros e situação ─────────────────────────────────────────────

export type UserStatusFilter = "todos" | "ativos" | "inativos" | "bloqueados";

export const USER_STATUS_OPTIONS: readonly { value: UserStatusFilter; label: string }[] = [
  { value: "todos", label: "Todos" },
  { value: "ativos", label: "Ativos" },
  { value: "inativos", label: "Inativos" },
  { value: "bloqueados", label: "Bloqueados" },
];

export function filterUsers(users: readonly Usuario[], query: string, status: UserStatusFilter): Usuario[] {
  const q = normalizeText(query);
  return users.filter((u) => {
    if (status === "ativos" && !u.isActive) return false;
    if (status === "inativos" && u.isActive) return false;
    if (status === "bloqueados" && !u.bloqueado) return false;
    return !q || normalizeText(`${u.nome} ${u.email}`).includes(q);
  });
}

export const filterRoles = (roles: readonly Role[], query: string): Role[] => {
  const q = normalizeText(query);
  return q ? roles.filter((r) => normalizeText(`${r.nome} ${r.descricao ?? ""}`).includes(q)) : [...roles];
};

/** "dd/mm/aaaa hh:mm" ou "Nunca". */
export function formatDateTime(iso: string | null): string {
  if (!iso) return "Nunca";
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "–" : d.toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

// ── Corpo da edição de usuário: só o que mudou ───────────────────────────────

export interface UserFormValues {
  nome: string;
  email: string;
  isEmpresaAdmin: boolean;
  roleIds: number[];
  grants: string[];
  denies: string[];
}

const sameSet = <T>(a: readonly T[], b: readonly T[]) => a.length === b.length && a.every((x) => b.includes(x));

/**
 * PATCH só com o que mudou (o back conta qualquer campo de acesso como "alterar acesso", e isso é proibido sobre si mesmo
 * e dispara checagens de escalonamento). Nome e e-mail vão sempre que mudarem.
 */
export function buildUserUpdate(original: Usuario, next: UserFormValues): Partial<UserFormValues> {
  const body: Partial<UserFormValues> = {};
  if (next.nome.trim() !== original.nome) body.nome = next.nome.trim();
  if (next.email.trim() !== original.email) body.email = next.email.trim();
  if (next.isEmpresaAdmin !== original.isEmpresaAdmin) body.isEmpresaAdmin = next.isEmpresaAdmin;
  if (!sameSet(next.roleIds, original.roleIds)) body.roleIds = next.roleIds;
  if (!sameSet(next.grants, original.grants)) body.grants = next.grants;
  if (!sameSet(next.denies, original.denies)) body.denies = next.denies;
  return body;
}

/** Papéis que o ator não consegue conceder (contêm permissão não concedível): motivo para desabilitar a escolha. */
export function roleBlockReason(role: Role, nonGrantable: ReadonlySet<string>): string | null {
  const blocked = role.permissoes.filter((p) => nonGrantable.has(p));
  return blocked.length > 0 ? `Contém permissões que você não pode conceder (${blocked.length}).` : null;
}
