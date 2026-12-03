import {
  LayoutGrid, Headphones, Ticket, CalendarCheck, CalendarPlus, Flag, Users, Smartphone, Tv, SlidersHorizontal, type LucideIcon,
} from 'lucide-react'
import { CAPTACAO_ATTENDANCE_PATH, CAPTACAO_MANAGEMENT_PATH, RECEPCAO_PATH } from '@/utils/routePermissions'

export type NavItem = {
  to: string
  label: string
  icon: LucideIcon
  /** Rota usada na checagem de permissão do item (padrão: `to`). */
  access?: string
}

export type NavGroup = {
  /** Rótulo da seção (vazio = sem cabeçalho). */
  label: string
  items: NavItem[]
}

/**
 * Fonte única dos itens de menu (sidebar e drawer mobile). Não duplicar em componentes.
 * Seguem os grupos do protótipo; entram aqui as telas que já existem como rota.
 */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: '',
    items: [
      { to: '/quick-access', label: 'Painel', icon: LayoutGrid },
      { to: '/operator', label: 'Atendimento', icon: Headphones },
      { to: RECEPCAO_PATH, label: 'Recepção', icon: Ticket },
    ],
  },
  {
    label: 'Captação',
    items: [
      { to: CAPTACAO_ATTENDANCE_PATH, label: 'Agendados do dia', icon: CalendarCheck, access: CAPTACAO_ATTENDANCE_PATH },
      { to: '/captacao/agendas', label: 'Agendas', icon: CalendarPlus, access: CAPTACAO_MANAGEMENT_PATH },
      { to: '/captacao/campanhas', label: 'Campanhas', icon: Flag, access: CAPTACAO_MANAGEMENT_PATH },
      { to: '/captacao/parceiros', label: 'Parceiros', icon: Users, access: CAPTACAO_MANAGEMENT_PATH },
    ],
  },
  {
    label: 'Dispositivos e sistema',
    items: [
      { to: '/totem-selection', label: 'Totens', icon: Smartphone },
      { to: '/display', label: 'Painéis de TV', icon: Tv },
      { to: '/admin', label: 'Administração', icon: SlidersHorizontal },
    ],
  },
]
