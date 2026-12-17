/**
 * Autorização por permissão NOMEADA (modo local; catálogo em SGABack/src/modules/{chamada,captacao,identidade}/domain/permissions.ts).
 * Cada rota exige QUALQUER uma das chaves (match pelo prefixo de segmento mais longo). Rota fora da tabela: negada (falha fechado).
 * O back continua sendo a autoridade; isto só decide o que o front mostra.
 */
export const CAPTACAO_MANAGEMENT_KEYS = [
  'captacao.agendas.gerir', 'captacao.agendamentos.gerir', 'captacao.agendamentos.ler', 'captacao.doadores.gerir',
  'captacao.campanhas.gerir', 'captacao.parceiros.gerir', 'captacao.tiposacao.gerir', 'captacao.pagina.gerir',
] as const;
const ATENDIMENTO = 'captacao.atendimento';

const ADMIN_KEYS = [
  'acompanhamento.fluxo.ler', 'acompanhamento.historico.ler', 'analytics.ler',
  'cadastros.unidades.ler', 'cadastros.servicos.ler', 'cadastros.salas.ler', 'cadastros.fluxos.ler', 'cadastros.prioridades.ler',
  'dispositivos.totens.ler', 'dispositivos.paineis.ler', 'sistema.configuracoes.ler',
  'usuarios.ler', 'usuarios.gerir', 'papeis.ler', 'papeis.gerir',
];

export const LOCAL_ROUTE_PERMISSIONS: Readonly<Record<string, readonly string[]>> = {
  '/quick-access': ['app.acessar'],
  '/totem-selection': ['dispositivos.totens.ler', 'admin.referencias.ler'],
  '/operator': ['chamada.operar'],
  '/recepcao': ['chamada.recepcao', ATENDIMENTO, ...CAPTACAO_MANAGEMENT_KEYS],
  '/workflows': ['cadastros.fluxos.ler'],
  '/admin': ADMIN_KEYS,
  '/admin/fluxo': ['acompanhamento.fluxo.ler'],
  '/admin/historico': ['acompanhamento.historico.ler'],
  '/admin/analytics': ['analytics.ler'],
  '/admin/unidades': ['cadastros.unidades.ler'],
  '/admin/servicos': ['cadastros.servicos.ler'],
  '/admin/fluxos': ['cadastros.fluxos.ler'],
  '/admin/salas': ['cadastros.salas.ler'],
  '/admin/prioridades': ['cadastros.prioridades.ler'],
  '/admin/totens': ['dispositivos.totens.ler'],
  '/admin/totems': ['dispositivos.totens.ler'],
  '/admin/paineis': ['dispositivos.paineis.ler'],
  '/admin/configuracoes': ['sistema.configuracoes.ler'],
  '/admin/usuarios': ['usuarios.ler', 'usuarios.gerir'],
  '/admin/papeis': ['papeis.ler', 'papeis.gerir'],
  '/admin/notificacoes': ['sistema.notificacoes.gerir'],
  '/captacao': [ATENDIMENTO, ...CAPTACAO_MANAGEMENT_KEYS],
  '/captacao/atendimento': [ATENDIMENTO, ...CAPTACAO_MANAGEMENT_KEYS],
  '/captacao/agendas': ['captacao.agendas.gerir', 'captacao.agendamentos.gerir', 'captacao.agendamentos.ler'],
  '/captacao/campanhas': ['captacao.campanhas.gerir'],
  '/captacao/parceiros': ['captacao.parceiros.gerir'],
  '/captacao/pagina': ['captacao.pagina.gerir'],
  '/captacao/tipos-acao': ['captacao.tiposacao.gerir'],
  '/plataforma': ['plataforma.empresas.gerir'],
  '/plataforma/cobranca': ['plataforma.cobranca.gerir'],
  '/admin/assinatura': ['assinatura.ler', 'assinatura.gerir'],
};

const norm = (s: string) => { const t = s.trim().toLowerCase().replace(/\/+$/, ''); return t || '/'; };

export function hasLocalRoutePermission(pathname: string, permissions: readonly string[]): boolean {
  const route = norm(pathname);
  if (route === '/') return true;
  let best: string | null = null;
  for (const prefix of Object.keys(LOCAL_ROUTE_PERMISSIONS)) {
    if ((route === prefix || route.startsWith(prefix + '/')) && (best === null || prefix.length > best.length)) best = prefix;
  }
  if (best === null) return false;
  return LOCAL_ROUTE_PERMISSIONS[best].some((k) => permissions.includes(k));
}

export function localCaptacaoAccess(permissions: readonly string[]) {
  const management = CAPTACAO_MANAGEMENT_KEYS.some((k) => permissions.includes(k));
  return { management, attendance: management || permissions.includes(ATENDIMENTO) };
}

/** Administrador de fato: quem gere o consentimento (LGPD) é só o administrador da empresa. */
export const localIsAdmin = (permissions: readonly string[]): boolean => permissions.includes('sistema.consentimento.gerir');

/** Primeira tela em que o usuário pode entrar (null = nenhuma). Super-admin (só plataforma) cai na tela de plataforma. */
export function localHomePath(permissions: readonly string[]): string | null {
  const order = ['/plataforma', '/quick-access', '/operator', '/recepcao', '/admin', '/captacao', '/totem-selection'];
  return order.find((p) => hasLocalRoutePermission(p, permissions)) ?? null;
}
