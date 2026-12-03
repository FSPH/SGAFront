import { MonitorUp, LayoutDashboard, QrCode, Zap, CalendarCheck, ConciergeBell, type LucideIcon } from 'lucide-react'
import { CAPTACAO_ATTENDANCE_PATH, CAPTACAO_MANAGEMENT_PATH, RECEPCAO_PATH } from '@/utils/routePermissions'

export type NavChild = { to: string; label: string; access: string }

export type NavItem = {
  to: string
  label: string
  icon: LucideIcon
  /** Rota usada na checagem de permissão do item (padrão: `to`). */
  access?: string
  /** Subitens, exibidos quando a rota ativa começa por `to`. */
  children?: NavChild[]
}

export type NavGroup = {
  /** Rótulo da seção (vazio = sem cabeçalho). */
  label: string
  items: NavItem[]
}

/** Fonte única dos itens de menu (sidebar e drawer mobile). Não duplicar em componentes. */
export const NAV_GROUPS: NavGroup[] = [
  {
    label: 'Operação',
    items: [
      { to: '/quick-access', label: 'Acesso Rápido', icon: Zap },
      { to: '/operator', label: 'Painel do Operador', icon: MonitorUp },
      { to: '/totem-selection', label: 'Totem', icon: QrCode },
      { to: RECEPCAO_PATH, label: 'Recepção', icon: ConciergeBell },
    ],
  },
  {
    label: 'Captação',
    items: [
      {
        to: '/captacao',
        label: 'Captação',
        icon: CalendarCheck,
        // Aparece para atendimento e gestão; os subitens filtram por nível.
        access: CAPTACAO_ATTENDANCE_PATH,
        children: [
          { to: '/captacao/agendas', label: 'Criar agendamento', access: CAPTACAO_MANAGEMENT_PATH },
          { to: '/captacao/campanhas', label: 'Campanhas', access: CAPTACAO_MANAGEMENT_PATH },
          { to: '/captacao/parceiros', label: 'Parceiros', access: CAPTACAO_MANAGEMENT_PATH },
          { to: CAPTACAO_ATTENDANCE_PATH, label: 'Agendados do dia', access: CAPTACAO_ATTENDANCE_PATH },
        ],
      },
    ],
  },
  {
    label: 'Sistema',
    items: [{ to: '/admin', label: 'Administração', icon: LayoutDashboard }],
  },
]
