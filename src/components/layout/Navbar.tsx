import { Link, useLocation } from 'react-router'
import { Menu, X, LogOut } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { NAV_GROUPS, type NavItem } from '@/lib/navigation'
import { Button } from '@/components/ui/button'
import { syncPermissions } from '@/utils/authPermissions'
import { readKey } from '@/utils/storage'
import {
  CAPTACAO_ATTENDANCE_PATH, CAPTACAO_MANAGEMENT_PATH, captacaoAccess, hasRoutePermission, normalizePermissionList, normalizeRoute,
} from '@/utils/routePermissions'
import { logoutRedirect } from '@/utils/authHelpers'
import sgaLogo from '@/asssets/logos/logo-sga.png'

const ITEM_BASE = 'flex min-h-[40px] items-center gap-3 rounded-[10px] px-3 text-[13.5px] transition-colors'
const ITEM_ON = 'bg-accent font-bold text-secondary-foreground shadow-[inset_3px_0_0_hsl(var(--primary))]'
const ITEM_OFF = 'font-semibold text-slate-700 hover:bg-muted hover:text-foreground'

export function Navbar() {
  const location = useLocation()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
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
      if (route === '/') return true
      if (!permissionsLoaded) return false
      return hasRoutePermission(link.access ?? route, permissions)
    }
    return NAV_GROUPS.map((group) => ({ ...group, items: group.items.filter(allowed) })).filter((group) => group.items.length > 0)
  }, [permissions, permissionsLoaded])

  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/'
    return location.pathname.startsWith(path)
  }

  const canSee = (access: string) => hasRoutePermission(access, permissions)
  /** Quem só tem atendimento entra na Captação direto em "Agendados do dia". */
  const hrefOf = (link: NavItem) =>
    link.to === CAPTACAO_MANAGEMENT_PATH && !captacaoAccess(permissions).management ? CAPTACAO_ATTENDANCE_PATH : link.to

  const isExpanded = (link: NavItem) => !!link.children && isActive(link.to)

  /** Subitens do módulo ativo (desktop e drawer), com `aria-current="page"` no atual. */
  const renderChildren = (link: NavItem, onNavigate?: () => void) =>
    isExpanded(link) && (
      <ul aria-label={`Subitens de ${link.label}`} className="mt-1 ml-5 space-y-1 border-l border-border pl-3">
        {link.children!.filter((child) => canSee(child.access)).map((child) => {
          const current = location.pathname.startsWith(child.to)
          return (
            <li key={child.to}>
              <Link
                to={child.to}
                onClick={onNavigate}
                aria-current={current ? 'page' : undefined}
                className={cn(ITEM_BASE, 'min-h-[44px] gap-0 text-sm', current ? ITEM_ON : ITEM_OFF)}
              >
                {child.label}
              </Link>
            </li>
          )
        })}
      </ul>
    )

  /** Grupos com rótulo + itens; compartilhado entre sidebar e drawer. */
  const renderGroups = (onNavigate?: () => void) =>
    visibleGroups.map((group) => (
      <div key={group.label} className="flex flex-col gap-0.5">
        {group.label && (
          <span className="px-3 pb-1 text-[11px] font-extrabold uppercase tracking-[0.08em] text-slate-500">{group.label}</span>
        )}
        {group.items.map((link) => {
          const Icon = link.icon
          const active = isActive(link.to)
          return (
            <div key={link.to}>
              <Link
                to={hrefOf(link)}
                onClick={onNavigate}
                className={cn(ITEM_BASE, active ? ITEM_ON : ITEM_OFF)}
              >
                <Icon className={cn('h-[18px] w-[18px] shrink-0', active ? 'text-secondary-foreground' : 'text-slate-500')} aria-hidden="true" />
                {link.label}
              </Link>
              {renderChildren(link, onNavigate)}
            </div>
          )
        })}
      </div>
    ))

  const handleLogout = () => {
    void logoutRedirect()
  }

  const logoutButton = (
    <button
      onClick={handleLogout}
      className="flex w-full min-h-[40px] items-center justify-center gap-2 rounded-[10px] px-4 text-sm font-bold text-destructive transition-colors hover:bg-red-50"
    >
      <LogOut className="h-[18px] w-[18px]" aria-hidden="true" />
      Sair do Sistema
    </button>
  )

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="fixed left-0 top-0 z-50 hidden h-screen w-64 flex-col gap-3.5 border-r border-border bg-white px-3 pb-3.5 pt-[18px] md:flex">
        <Link to="/" className="flex items-center gap-2.5 px-1.5">
          <img src={sgaLogo} alt="SGA" className="h-9 w-9 shrink-0 object-contain" />
          <span className="flex min-w-0 flex-col gap-px">
            <span className="text-[22px] font-extrabold leading-none tracking-tight text-primary">SGA</span>
            <span className="text-[10px] font-bold uppercase leading-tight tracking-[0.05em] text-slate-500">
              Gestão de Atendimento
            </span>
          </span>
        </Link>

        <div className="custom-scrollbar flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pr-0.5">{renderGroups()}</div>

        <div className="flex flex-col gap-2 rounded-xl bg-background p-2">
          {logoutButton}
          <div className="text-center text-[10px] font-bold uppercase tracking-widest text-slate-400">
            &copy; 2026 Alltech Sistemas
          </div>
        </div>
      </aside>

      {/* Mobile Header */}
      <nav className="fixed top-0 z-50 flex h-16 w-full items-center justify-between border-b border-border bg-white px-4 sm:px-6 md:hidden">
        <Link to="/" className="flex items-center gap-2.5">
          <img src={sgaLogo} alt="SGA" className="h-8 w-8 object-contain" />
          <span className="text-lg font-extrabold tracking-tight text-primary">SGA</span>
        </Link>

        <Button
          variant="ghost"
          size="icon"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
        >
          {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </Button>
      </nav>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="fixed inset-y-0 left-0 flex w-[280px] max-w-[80vw] flex-col border-r border-border bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-16 items-center border-b border-border px-6">
              <span className="text-lg font-extrabold text-foreground">Menu</span>
            </div>
            <div className="custom-scrollbar flex flex-1 flex-col gap-2.5 overflow-y-auto p-3">
              {renderGroups(() => setMobileMenuOpen(false))}
            </div>

            <div className="border-t border-border p-3">{logoutButton}</div>
          </div>
        </div>
      )}
    </>
  )
}
