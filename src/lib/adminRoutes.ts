/** Rotas das telas de administração (antes abas de /admin). Todas exigem a permissão "/admin". */
export const ADMIN_ROUTES = {
  fluxo: '/admin/fluxo',
  historico: '/admin/historico',
  analytics: '/admin/analytics',
  unidades: '/admin/unidades',
  servicos: '/admin/servicos',
  fluxos: '/admin/fluxos',
  salas: '/admin/salas',
  prioridades: '/admin/prioridades',
  totens: '/admin/totens',
  paineis: '/admin/paineis',
  configuracoes: '/admin/configuracoes',
  notificacoes: '/admin/notificacoes',
  /** Só no modo local (autenticação própria). */
  usuarios: '/admin/usuarios',
  papeis: '/admin/papeis',
} as const;

/** Nome da antiga aba (`/admin?tab=`) -> tela atual. "stats" foi incorporada ao Analytics. */
const LEGACY_TABS: Record<string, string> = {
  stats: ADMIN_ROUTES.analytics,
  analytics: ADMIN_ROUTES.analytics,
  history: ADMIN_ROUTES.historico,
  'ticket-flow': ADMIN_ROUTES.fluxo,
  units: ADMIN_ROUTES.unidades,
  services: ADMIN_ROUTES.servicos,
  workflows: ADMIN_ROUTES.fluxos,
  rooms: ADMIN_ROUTES.salas,
  priorities: ADMIN_ROUTES.prioridades,
  display: ADMIN_ROUTES.paineis,
  totem: ADMIN_ROUTES.totens,
  settings: ADMIN_ROUTES.configuracoes,
};

/** Destino de `/admin` e dos links antigos com `?tab=`; aba desconhecida ou ausente cai no Analytics. */
export function adminPathForTab(tab: string | null | undefined): string {
  return (tab && Object.prototype.hasOwnProperty.call(LEGACY_TABS, tab) ? LEGACY_TABS[tab] : ADMIN_ROUTES.analytics);
}
