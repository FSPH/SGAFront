import { readKey } from "./storage";
import { isLocalAuth } from "@/lib/authMode";
import { hasLocalRoutePermission, localCaptacaoAccess, localIsAdmin } from "./localPermissions";

/** Normaliza rota/permissão: minúsculas, sem barra final ("/" fica "/"). */
export function normalizeRoute(route: string): string {
  const normalized = route.trim().toLowerCase();
  if (!normalized || normalized === "/") return "/";
  return normalized.replace(/\/+$/, "");
}

/** A permissão libera a rota se for a própria ou estiver abaixo dela (ex.: "/admin/totems" libera o menu "/admin"). */
export function routeMatchesPermission(route: string, permission: string): boolean {
  const normalizedRoute = normalizeRoute(route);
  const normalizedPermission = normalizeRoute(permission);
  if (normalizedRoute === "/") return true;
  return normalizedPermission === normalizedRoute || normalizedPermission.startsWith(`${normalizedRoute}/`);
}

/** Lista de permissões do barramento (strings ou objetos com path/link) normalizada. */
export function normalizePermissionList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value
    .map((item) => {
      if (typeof item === "string") return item;
      if (item && typeof item === "object") {
        const candidate = (item as { path?: unknown; link?: unknown }).path ?? (item as { link?: unknown }).link;
        if (typeof candidate === "string") return candidate;
      }
      return null;
    })
    .filter((item): item is string => Boolean(item))
    .map(normalizeRoute);
}

/** Permissões do usuário guardadas na sessão (`_nav_m`). */
export const readPermissions = (): string[] => normalizePermissionList(readKey("_nav_m"));

/** Rotas equivalentes (nome em inglês da tela ↔ nome da rota cadastrada no barramento). */
const ROUTE_ALIASES: Record<string, string[]> = {
  "/operator": ["/operador"],
  "/admin": ["/administrador"],
  "/workflows": ["/fluxos"],
  "/quick-access": ["/acesso-rapido"],
};

/** Captação, nível GESTÃO: criar/configurar agendas e ver o detalhe dos agendamentos. Administradores mantêm acesso. */
export const ADMIN_ROUTES = ["/admin", "/administrador"] as const;
export const CAPTACAO_MANAGEMENT_ROUTES = ["/captacao", "/capitacao", ...ADMIN_ROUTES] as const;
/** Captação, nível ATENDIMENTO: só lista do dia, busca do dia e check-in. */
export const CAPTACAO_ATTENDANCE_ROUTES = ["/captacao/atendimento", "/capitacao/atendimento"] as const;

export const CAPTACAO_MANAGEMENT_PATH = "/captacao";
export const CAPTACAO_ATTENDANCE_PATH = "/captacao/atendimento";

/** Recepção: senha avulsa + check-in. Liberada pela permissão própria ou pelo nível atendimento/gestão da Captação. */
export const RECEPCAO_PATH = "/recepcao";

const hasAny = (permissions: string[], routes: readonly string[]) =>
  permissions.some((p) => routes.includes(normalizeRoute(p)));

/**
 * Administrador de fato (rota "/admin" ou "/administrador" exata). Diferente de `hasRoutePermission("/admin")`,
 * que também libera por sub-rotas como "/admin/totems": o back só aceita as duas rotas exatas em /consent-config.
 */
export const isAdminUser = (permissions: string[] = readPermissions()): boolean =>
  isLocalAuth() ? localIsAdmin(permissions) : hasAny(permissions, ADMIN_ROUTES);

/** Notificações internas (e-mail de estoque crítico): modo local = permissão `sistema.notificacoes.gerir`; barramento só tem rotas, então exige o administrador. */
export const NOTIFICACOES_PERMISSION = "sistema.notificacoes.gerir";
export const canManageInternalNotifications = (permissions: string[] = readPermissions()): boolean =>
  isLocalAuth() ? permissions.includes(NOTIFICACOES_PERMISSION) : isAdminUser(permissions);

<<<<<<< HEAD
/** Faixas do estoque sanguíneo: o back exige `captacao.agendamentos.gerir` (barramento: nível gestão da Captação). */
export const ESTOQUE_PARAMS_PERMISSION = "captacao.agendamentos.gerir";
export const canEditEstoqueParams = (permissions: string[] = readPermissions()): boolean =>
  isLocalAuth() ? permissions.includes(ESTOQUE_PARAMS_PERMISSION) : captacaoAccess(permissions).management;


=======
>>>>>>> 5a84726ac444315ab12062d4b5d18cc2aadc9519
export interface CaptacaoAccess {
  management: boolean;
  /** Gestão também acessa o nível atendimento. */
  attendance: boolean;
}

/** Nível de acesso à Captação derivado das permissões (gestão = alguma rota de gestão). */
export function captacaoAccess(permissions: string[] = readPermissions()): CaptacaoAccess {
  if (isLocalAuth()) return localCaptacaoAccess(permissions);
  const management = hasAny(permissions, CAPTACAO_MANAGEMENT_ROUTES);
  return { management, attendance: management || hasAny(permissions, CAPTACAO_ATTENDANCE_ROUTES) };
}

/**
 * O usuário pode abrir `pathname`? Captação usa níveis (exatos: ter só "/captacao/atendimento" não libera a gestão);
 * as demais rotas casam por prefixo e aliases.
 */
export function hasRoutePermission(pathname: string, permissions: string[] = readPermissions()): boolean {
  if (isLocalAuth()) return hasLocalRoutePermission(pathname, permissions);
  if (permissions.length === 0) return false;
  const route = normalizeRoute(pathname);
  if (route === CAPTACAO_MANAGEMENT_PATH) return captacaoAccess(permissions).management;
  if (route === CAPTACAO_ATTENDANCE_PATH) return captacaoAccess(permissions).attendance;
  if (route === RECEPCAO_PATH) {
    // O prefixo "/captacao" não libera "/recepcao": a regra é explícita (permissão própria ou nível da Captação).
    return permissions.some((p) => normalizeRoute(p) === RECEPCAO_PATH) || captacaoAccess(permissions).attendance;
  }
  const candidates = [route, ...(ROUTE_ALIASES[route] ?? [])];
  return permissions.some((permission) => candidates.some((c) => routeMatchesPermission(c, permission)));
}
