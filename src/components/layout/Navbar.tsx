import { Link, useLocation } from 'react-router'
import { ChevronDown, ChevronLeft, ChevronRight, Menu, X, LogOut } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { NAV_GROUPS, type NavItem } from '@/lib/navigation'
import { Button } from '@/components/ui/button'
import { syncPermissions } from '@/utils/authPermissions'
import { readKey } from '@/utils/storage'
import { hasRoutePermission, isAdminUser, normalizePermissionList, normalizeRoute } from '@/utils/routePermissions'
import { isLocalAuth } from '@/lib/authMode'
import { logoutLocal } from '@/utils/localSession'
import { getEmpresaName, getLocalRoleLabel, getUserFullName, logoutRedirect } from '@/utils/authHelpers'
import { applySidebarWidth, loadSidebarState, saveSidebarState, SIDEBAR_KEY, type SidebarState } from '@/lib/sidebarState'
import { useEstoqueCriticos } from '@/hooks/useEstoqueCriticos'
import sgaLogo from '@/asssets/logos/logo-sga.png'

const ITEM_BASE = 'flex h-[34px] items-center gap-3 rounded-[10px] px-3 text-[13.5px] transition-colors'
const ITEM_ON = 'bg-accent font-bold text-secondary-foreground shadow-[inset_3px_0_0_hsl(var(--primary))]'
const ITEM_OFF = 'font-semibold text-slate-700 hover:bg-muted hover:text-foreground'

/** Iniciais (primeira e última palavra) do nome para o avatar do usuário. */
const initialsOf = (name: string) => {
  const words = name.split(/\s+/).filter(Boolean)
  if (words.length === 0) return 'U'
  return (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : '')).toUpperCase()
}

export function Navbar() {
  const location = useLocation()
  const { count: estoqueCriticoCount } = useEstoqueCriticos()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [sidebar, setSidebar] = useState<SidebarState>(loadSidebarState)
  const collapsed = sidebar.collapsed
  const updateSidebar = (next: SidebarState) => { setSidebar(next); saveSidebarState(next) }

  // As páginas reservam a largura do menu pela variável CSS; outras abas do navegador sincronizam pelo evento `storage`.
  useEffect(() => { applySidebarWidth(collapsed) }, [collapsed])
  useEffect(() => {
    const onStorage = (e: StorageEvent) => { if (e.key === SIDEBAR_KEY) setSidebar(loadSidebarState()) }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])
  const [permissions, setPermissions] = useState<string[]>(() => normalizePermissionList(readKey('_nav_m')))
  const [permissionsLoaded, setPermissionsLoaded] = useState(() => permissions.length > 0)

  useEffect(() => {
    let cancelled = false

    async function loadPermissions() {
      if (permissions.length === 0) {
        const cachedPermissions = normalizePermissionList(readKey('_nav_m'))
        if (cachedPermissions.length > 0) {
          if (!cancelled) {
            setPermissions(cachedPermissions)
            setPermissionsLoaded(true)
          }
          return
        }

        if (isLocalAuth()) {
          // Sem permissões no modo local: não há o que sincronizar (vêm de /api/auth/me).
          if (!cancelled) setPermissionsLoaded(true)
          return
        }

        try {
          const syncedPermissions = await syncPermissions(false)
          if (!cancelled) {
            setPermissions(normalizePermissionList(syncedPermissions))
          }
        } catch (error) {
          console.warn('Navbar: failed to load permissions', error)
        }
      }

      if (!cancelled) {
        setPermissionsLoaded(true)
      }
    }

    void loadPermissions()

    return () => {
      cancelled = true
    }
  }, [permissions.length])

  const visibleGroups = useMemo(() => {
    const allowed = (link: NavItem) => {
      const route = normalizeRoute(link.to)
      if (link.localOnly && !isLocalAuth()) return false
      if (route === '/') return true
      if (!permissionsLoaded) return false
      return hasRoutePermission(isLocalAuth() ? route : (link.access ?? route), permissions)
    }
    return NAV_GROUPS.map((group) => ({ ...group, items: group.items.filter(allowed) })).filter((group) => group.items.length > 0)
  }, [permissions, permissionsLoaded])

  // Por segmento: "/admin/fluxo" não pode ficar ativo em "/admin/fluxos".
  const matches = (path: string) => (path === '/' ? location.pathname === '/' : location.pathname === path || location.pathname.startsWith(`${path}/`))
  // O item mais específico vence ("/plataforma" não fica ativo em "/plataforma/papeis").
  const isActive = (path: string) => matches(path) && !NAV_GROUPS.some((g) => g.items.some((i) => i.to.length > path.length && i.to.startsWith(`${path}/`) && matches(i.to)))

  /**
   * Grupos com rótulo + itens; compartilhado entre sidebar e drawer. `compact` = menu recolhido (só ícones, divisor entre
   * grupos). Fora do modo compacto os grupos com rótulo abrem e fecham (o estado fica salvo no navegador).
   */
  const renderGroups = (onNavigate?: () => void, compact = false) =>
    visibleGroups.map((group, i) => {
      const hasActive = group.items.some((l) => isActive(l.to))
      const open = compact || !group.label || !sidebar.closed[group.label]
      return (
        <div key={group.label || `g${i}`} className="flex flex-col gap-px">
          {group.label && !compact && (
            <button
              type="button"
              aria-expanded={open}
              onClick={() => updateSidebar({ ...sidebar, closed: { ...sidebar.closed, [group.label]: open } })}
              className={cn('flex h-[30px] w-full items-center gap-2 rounded-lg px-3 text-[11px] font-extrabold uppercase tracking-[0.08em]', hasActive ? 'text-secondary-foreground' : 'text-slate-500')}
            >
              <span className="flex-1 text-left">{group.label}</span>
              {hasActive && !open && <span aria-hidden="true" className="size-1.5 rounded-full bg-primary" />}
              <ChevronDown aria-hidden="true" className={cn('size-3.5 shrink-0 text-slate-400 transition-transform', !open && '-rotate-90')} />
            </button>
          )}
          {group.label && compact && i > 0 && <span aria-hidden="true" className="mx-2.5 my-1.5 h-px bg-border" />}
          {open && group.items.map((link) => {
            const Icon = link.icon
            const active = isActive(link.to)
            const badge = link.to === '/captacao/estoque' && estoqueCriticoCount > 0 ? estoqueCriticoCount : 0
            return (
              <Link
                key={link.to}
                to={link.to}
                onClick={onNavigate}
                aria-current={active ? 'page' : undefined}
                aria-label={compact ? (badge ? `${link.label}, ${badge} tipo${badge > 1 ? 's' : ''} crítico${badge > 1 ? 's' : ''}` : link.label) : undefined}
                title={compact ? link.label : undefined}
                className={cn(ITEM_BASE, 'relative', compact && 'justify-center gap-0 px-0', active ? ITEM_ON : ITEM_OFF)}
              >
                <Icon className={cn('h-[18px] w-[18px] shrink-0', active ? 'text-secondary-foreground' : 'text-slate-500')} aria-hidden="true" />
                {!compact && link.label}
                {/* Badge: em modo compacto fica no canto superior direito do item (dentro da sidebar).
                    Em modo expandido fica como pill à direita do label. */}
                {badge > 0 && compact && (
                  <span
                    aria-hidden="true"
                    className="absolute right-1 top-0.5 flex h-[14px] min-w-[14px] items-center justify-center rounded-full bg-red-600 px-[3px] text-[8px] font-black text-white leading-none ring-2 ring-white"
                  >
                    {badge}
                  </span>
                )}
                {badge > 0 && !compact && (
                  <span className="ml-auto flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[9px] font-black text-white leading-none">
                    {badge}
                  </span>
                )}
              </Link>
            )
          })}
        </div>
      )
    })

  const fullName = getUserFullName()
  const empresa = isLocalAuth() ? getEmpresaName() : ''
  const role = isLocalAuth() ? getLocalRoleLabel() : isAdminUser(permissions) ? 'Administrador' : 'Operador'

  const userCard = (compact = false) => (
    <div title={compact ? [fullName, empresa].filter(Boolean).join(' · ') : undefined} className={cn('flex items-center gap-2.5 rounded-xl bg-background py-2', compact ? 'justify-center px-0' : 'px-2.5')}>
      <span aria-hidden="true" className="flex size-9 flex-none items-center justify-center rounded-full bg-primary text-[13px] font-extrabold text-primary-foreground">
        {initialsOf(fullName)}
      </span>
      {!compact && (
        <>
          <span className="flex min-w-0 flex-1 flex-col gap-px">
            <strong className="truncate text-[13px]">{fullName || 'Usuário'}</strong>
            {empresa && <span className="truncate text-xs font-semibold text-slate-700" title={empresa}>{empresa}</span>}
            <span className="text-xs text-slate-600">{role}</span>
          </span>
          <button
            type="button"
            onClick={() => void (isLocalAuth() ? logoutLocal() : logoutRedirect())}
            aria-label="Sair"
            title="Sair do sistema"
            className="flex size-[34px] flex-none items-center justify-center rounded-[10px] text-destructive transition-colors hover:bg-red-50"
          >
            <LogOut className="h-[18px] w-[18px]" aria-hidden="true" />
          </button>
        </>
      )}
    </div>
  )

  return (
    <>
      {/* Desktop Sidebar */}
      <aside
        data-collapsed={collapsed}
        className={cn(
          'fixed left-0 top-0 z-50 hidden h-screen flex-col gap-3.5 overflow-visible border-r border-border bg-white pb-3.5 pt-[18px] transition-[width] duration-200 md:flex',
          collapsed ? 'w-[4.75rem] px-2.5' : 'w-60 px-3',
        )}
      >
        <Link to="/" aria-label="SGA, ir para o Painel" className={cn('flex items-center gap-2.5', collapsed ? 'justify-center' : 'px-1.5')}>
          <img src={sgaLogo} alt="" className="h-9 w-9 shrink-0 object-contain" />
          {!collapsed && (
            <span className="flex min-w-0 flex-col gap-px">
              <span className="text-[22px] font-extrabold leading-none tracking-tight text-primary">SIGA</span>
              <span className="text-[10px] font-bold uppercase leading-tight tracking-[0.05em] text-slate-500">Gestão de Atendimento</span>
            </span>
          )}
        </Link>
        <button
          type="button"
          onClick={() => updateSidebar({ ...sidebar, collapsed: !collapsed })}
          aria-label={collapsed ? 'Expandir menu' : 'Recolher menu'}
          aria-expanded={!collapsed}
          title={collapsed ? 'Expandir menu' : 'Recolher menu'}
          className="absolute -right-[13px] top-[30px] z-[51] flex size-[26px] items-center justify-center rounded-full border border-border bg-white text-slate-600 shadow-sm"
        >
          {collapsed ? <ChevronRight className="size-3.5" aria-hidden="true" /> : <ChevronLeft className="size-3.5" aria-hidden="true" />}
        </button>

        <nav aria-label="Menu principal" className="custom-scrollbar flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto pr-0.5">
          {renderGroups(undefined, collapsed)}
        </nav>

        {userCard(collapsed)}
      </aside>

      {/* Mobile Header */}
      <header className="fixed top-0 z-50 flex h-16 w-full items-center justify-between border-b border-border bg-white px-4 sm:px-6 md:hidden">
        <Link to="/" className="flex items-center gap-2.5">
          <img src={sgaLogo} alt="SGA" className="h-8 w-8 object-contain" />
          <span className="text-lg font-extrabold tracking-tight text-primary">SGA</span>
        </Link>

        <Button variant="ghost" size="icon" aria-label={mobileMenuOpen ? 'Fechar menu' : 'Abrir menu'} onClick={() => setMobileMenuOpen(!mobileMenuOpen)}>
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </Button>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm md:hidden" onClick={() => setMobileMenuOpen(false)}>
          <div
            className="fixed inset-y-0 left-0 flex w-[280px] max-w-[80vw] flex-col border-r border-border bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-16 items-center border-b border-border px-6">
              <span className="text-lg font-extrabold text-foreground">Menu</span>
            </div>
            <nav aria-label="Menu principal (celular)" className="custom-scrollbar flex flex-1 flex-col gap-2.5 overflow-y-auto p-3">
              {renderGroups(() => setMobileMenuOpen(false))}
            </nav>
            <div className="border-t border-border p-3">{userCard()}</div>
          </div>
        </div>
      )}
    </>
  )
}
