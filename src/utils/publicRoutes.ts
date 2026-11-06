/**
 * Rotas abertas (sem sessão do SGA): nunca redirecionam ao login e não sobem o gerenciador de sessão.
 * `/agendar` é a página pública de agendamento do doador (lista, fluxo e consulta por código).
 */
export const PUBLIC_PREFIXES = ['/display', '/totem', '/admin/totems', '/ticket', '/agendar'] as const;

/** `path` já normalizado (começa com "/"), sem o "#". */
export const isPublicPath = (path: string): boolean =>
  PUBLIC_PREFIXES.some((p) => path === p || path.startsWith(p + '/'));
