/**
 * Rotas abertas (sem sessão do SGA): nunca redirecionam ao login e não sobem o gerenciador de sessão.
 * `/agendar` é a página pública de agendamento do doador (lista, fluxo e consulta por código).
 * `/convite` e `/c` são o convite de campanha fechada (link completo e link curto).
 */
export const PUBLIC_PREFIXES = ['/display', '/totem', '/admin/totems', '/ticket', '/agendar', '/convite', '/c'] as const;

/** `path` já normalizado (começa com "/"), sem o "#". */
export const isPublicPath = (path: string): boolean =>
  PUBLIC_PREFIXES.some((p) => path === p || path.startsWith(p + '/'));

/**
 * O app usa HashRouter, mas o back monta links públicos SEM "#" (`<origem>/convite/<slug>?c=<token>`, `<origem>/c/<código>`).
 * Se a página abriu num caminho público sem hash, devolve a URL equivalente `<origem>/#<caminho><query>` (a query `?c=` é
 * preservada, agora dentro do hash); caso contrário, `null`. Roda no bootstrap, antes do router, e usa `location.replace`
 * para o link sem "#" não ficar no histórico.
 */
export function hashRedirectTarget(loc: Pick<Location, 'pathname' | 'hash' | 'search' | 'origin'>): string | null {
  const path = loc.pathname || '/';
  if (path === '/' || loc.hash || !isPublicPath(path)) return null;
  return `${loc.origin}/#${path}${loc.search}`;
}
