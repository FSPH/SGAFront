import { Link, useLocation } from 'react-router'
import { Menu, X, LogOut } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { NAV_GROUPS, type NavItem } from '@/lib/navigation'
import { Button } from '@/components/ui/button'
import { syncPermissions } from '@/utils/authPermissions'
import { readKey } from '@/utils/storage'
import { hasRoutePermission, isAdminUser, normalizePermissionList, normalizeRoute } from '@/utils/routePermissions'
import { getUserFullName, logoutRedirect } from '@/utils/authHelpers'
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

  // Por segmento: "/admin/fluxo" não pode ficar ativo em "/admin/fluxos".
  const isActive = (path: string) => (path === '/' ? location.pathname === '/' : location.pathname === path || location.pathname.startsWith(`${path}/`))

  /** Grupos com rótulo + itens; compartilhado entre sidebar e drawer. */
  const renderGroups = (onNavigate?: () => void) =>
    visibleGroups.map((group, i) => (
      <div key={group.label || `g${i}`} className="flex flex-col gap-px">
        {group.label && (
          <span className="px-3 pb-[3px] text-[11px] font-extrabold uppercase tracking-[0.08em] text-slate-500">{group.label}</span>
        )}
        {group.items.map((link) => {
          const Icon = link.icon
          const active = isActive(link.to)
          return (
            <Link
              key={link.to}
              to={link.to}
              onClick={onNavigate}
              aria-current={active ? 'page' : undefined}
              className={cn(ITEM_BASE, active ? ITEM_ON : ITEM_OFF)}
            >
              <Icon className={cn('h-[18px] w-[18px] shrink-0', active ? 'text-secondary-foreground' : 'text-slate-500')} aria-hidden="true" />
              {link.label}
            </Link>
          )
        })}
      </div>
    ))

  const fullName = getUserFullName()
  const role = isAdminUser(permissions) ? 'Administrador' : 'Operador'

  const userCard = (
    <div className="flex items-center gap-2.5 rounded-xl bg-background px-2.5 py-2">
      <span aria-hidden="true" className="flex size-9 flex-none items-center justify-center rounded-full bg-primary text-[13px] font-extrabold text-primary-foreground">
        {initialsOf(fullName)}
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-px">
        <strong className="truncate text-[13px]">{fullName || 'Usuário'}</strong>
        <span className="text-xs text-slate-600">{role}</span>
      </span>
      <button
        type="button"
        onClick={() => void logoutRedirect()}
        aria-label="Sair"
        title="Sair do sistema"
        className="flex size-[34px] flex-none items-center justify-center rounded-[10px] text-destructive transition-colors hover:bg-red-50"
      >
        <LogOut className="h-[18px] w-[18px]" aria-hidden="true" />
      </button>
    </div>
  )

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="fixed left-0 top-0 z-50 hidden h-screen w-60 flex-col gap-3.5 border-r border-border bg-white px-3 pb-3.5 pt-[18px] md:flex">
        <Link to="/" className="flex items-center gap-2.5 px-1.5">
          <img src={sgaLogo} alt="SGA" className="h-9 w-9 shrink-0 object-contain" />
          <span className="flex min-w-0 flex-col gap-px">
            <span className="text-[22px] font-extrabold leading-none tracking-tight text-primary">SGA</span>
            <span className="text-[10px] font-bold uppercase leading-tight tracking-[0.05em] text-slate-500">Gestão de Atendimento</span>
          </span>
        </Link>

        <nav aria-label="Menu principal" className="custom-scrollbar flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto pr-0.5">
          {renderGroups()}
        </nav>

        {userCard}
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
            <div className="border-t border-border p-3">{userCard}</div>
          </div>
        </div>
      )}
    </>
  )
}
