/** Estado do menu lateral (recolhido e grupos fechados), guardado no navegador como no protótipo (`sga.menu`). */
export const SIDEBAR_KEY = 'sga.menu'
export const SIDEBAR_OPEN_W = '15rem'
export const SIDEBAR_CLOSED_W = '4.75rem'

export interface SidebarState {
  collapsed: boolean
  /** Grupos fechados pelo usuário (por rótulo); os demais ficam abertos. */
  closed: Record<string, boolean>
}

export const DEFAULT_SIDEBAR: SidebarState = { collapsed: false, closed: {} }

/** Lê o estado salvo; qualquer valor inválido cai no padrão (nunca quebra a tela). */
export function parseSidebarState(raw: string | null): SidebarState {
  if (!raw) return DEFAULT_SIDEBAR
  try {
    const v = JSON.parse(raw) as { recolhido?: unknown; fechados?: unknown }
    const closed: Record<string, boolean> = {}
    if (v && typeof v.fechados === 'object' && v.fechados !== null) {
      for (const [k, on] of Object.entries(v.fechados as Record<string, unknown>)) if (on === true) closed[k] = true
    }
    return { collapsed: v?.recolhido === true, closed }
  } catch {
    return DEFAULT_SIDEBAR
  }
}

export const serializeSidebarState = (s: SidebarState): string => JSON.stringify({ recolhido: s.collapsed, fechados: s.closed })

export function loadSidebarState(): SidebarState {
  try {
    return parseSidebarState(window.localStorage.getItem(SIDEBAR_KEY))
  } catch {
    return DEFAULT_SIDEBAR
  }
}

export function saveSidebarState(s: SidebarState): void {
  try {
    window.localStorage.setItem(SIDEBAR_KEY, serializeSidebarState(s))
  } catch { /* o menu funciona sem persistir */ }
}

/** Largura que as páginas reservam ao lado do menu (variável CSS lida por `md:pl-[var(--sidebar-w)]`). */
export function applySidebarWidth(collapsed: boolean): void {
  document.documentElement.style.setProperty('--sidebar-w', collapsed ? SIDEBAR_CLOSED_W : SIDEBAR_OPEN_W)
}
