import {
  LayoutGrid, Headphones, Ticket, Columns3, Clock, LineChart, CalendarCheck, CalendarPlus, Flag, Users, Building2, Package, GitBranch,
  DoorOpen, Star, Tag, Globe, Smartphone, Tv, SlidersHorizontal, Building, UserCog, ShieldCheck, CreditCard, Phone, Droplets, Bell, type LucideIcon,
} from 'lucide-react'
import { CAPTACAO_ATTENDANCE_PATH, CAPTACAO_MANAGEMENT_PATH, RECEPCAO_PATH } from '@/utils/routePermissions'
import { ADMIN_ROUTES } from '@/lib/adminRoutes'

export type NavItem = {
  to: string
  label: string
  icon: LucideIcon
  /** Rota usada na checagem de permissão do item (padrão: `to`). */
  access?: string
  /** Só existe no modo local (VITE_AUTH_MODE=local). No modo local a permissão vem de utils/localPermissions (tabela por rota). */
  localOnly?: boolean
}

export type NavGroup = {
  /** Rótulo da seção (vazio = sem cabeçalho). */
  label: string
  items: NavItem[]
}

/** As telas de administração exigem a permissão "/admin" (a permissão libera por prefixo, não o contrário). */
const ADMIN = '/admin'

/**
 * Fonte única dos itens de menu (sidebar e drawer mobile). Não duplicar em componentes.
 * Mesmos grupos e nomes do protótipo.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Plataforma',
    items: [
      { to: '/plataforma', label: 'Empresas', icon: Building, localOnly: true },
      { to: '/plataforma/papeis', label: 'Papéis das empresas', icon: ShieldCheck, localOnly: true },
      { to: '/plataforma/usuarios', label: 'Usuários das empresas', icon: UserCog, localOnly: true },
      { to: '/plataforma/cobranca', label: 'Cobrança', icon: CreditCard, access: 'plataforma.cobranca.gerir', localOnly: true },
    ],
  },
  {
    label: '',
    items: [
      { to: '/quick-access', label: 'Painel', icon: LayoutGrid },
      { to: '/operator', label: 'Atendimento', icon: Headphones },
      { to: RECEPCAO_PATH, label: 'Recepção', icon: Ticket },
    ],
  },
  {
    label: 'Acompanhamento',
    items: [
      { to: ADMIN_ROUTES.fluxo, label: 'Fluxo de senhas', icon: Columns3, access: ADMIN },
      { to: ADMIN_ROUTES.historico, label: 'Histórico', icon: Clock, access: ADMIN },
      { to: ADMIN_ROUTES.analytics, label: 'Analytics', icon: LineChart, access: ADMIN },
    ],
  },
  {
    label: 'Captação',
    items: [
      { to: CAPTACAO_ATTENDANCE_PATH, label: 'Agendados do dia', icon: CalendarCheck, access: CAPTACAO_ATTENDANCE_PATH },
      { to: '/captacao/agendas', label: 'Agendas', icon: CalendarPlus, access: CAPTACAO_MANAGEMENT_PATH },
      { to: '/captacao/campanhas', label: 'Campanhas', icon: Flag, access: CAPTACAO_MANAGEMENT_PATH },
      { to: '/captacao/parceiros', label: 'Parceiros', icon: Users, access: CAPTACAO_MANAGEMENT_PATH },
      { to: '/captacao/pagina', label: 'Página de agendamento', icon: Globe, access: CAPTACAO_MANAGEMENT_PATH },
      { to: '/captacao/tipos-acao', label: 'Tipos de ação', icon: Tag, access: CAPTACAO_MANAGEMENT_PATH },
      { to: '/captacao/doadores', label: 'Convocação', icon: Phone, access: CAPTACAO_MANAGEMENT_PATH },
      { to: '/captacao/estoque', label: 'Estoque sanguíneo', icon: Droplets, access: CAPTACAO_MANAGEMENT_PATH },
    ],
  },
  {
    label: 'Cadastros',
    items: [
      { to: ADMIN_ROUTES.unidades, label: 'Unidades', icon: Building2, access: ADMIN },
      { to: ADMIN_ROUTES.salas, label: 'Salas e guichês', icon: DoorOpen, access: ADMIN },
      { to: ADMIN_ROUTES.servicos, label: 'Serviços', icon: Package, access: ADMIN },
      { to: ADMIN_ROUTES.fluxos, label: 'Fluxos de atendimento', icon: GitBranch, access: ADMIN },
      { to: ADMIN_ROUTES.prioridades, label: 'Prioridades', icon: Star, access: ADMIN },
    ],
  },
  {
    label: 'Dispositivos e sistema',
    items: [
      { to: ADMIN_ROUTES.totens, label: 'Totens', icon: Smartphone, access: ADMIN },
      { to: ADMIN_ROUTES.paineis, label: 'Painéis de TV', icon: Tv, access: ADMIN },
      { to: ADMIN_ROUTES.configuracoes, label: 'Configurações', icon: SlidersHorizontal, access: ADMIN },
      { to: ADMIN_ROUTES.notificacoes, label: 'Notificações do Sistema', icon: Bell, access: ADMIN },
    ],
  },
  {
    label: 'Administração',
    items: [
      { to: ADMIN_ROUTES.usuarios, label: 'Usuários', icon: UserCog, access: ADMIN, localOnly: true },
      { to: ADMIN_ROUTES.papeis, label: 'Papéis', icon: ShieldCheck, access: ADMIN, localOnly: true },
      { to: '/admin/assinatura', label: 'Assinatura', icon: CreditCard, access: '/admin/assinatura', localOnly: true },
    ],
  },
]
