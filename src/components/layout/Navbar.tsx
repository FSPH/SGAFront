import { Link, useLocation } from 'react-router'
import { Menu, X, MonitorUp, LayoutDashboard, QrCode, Zap, LogOut, Home, CalendarCheck, ConciergeBell } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { syncPermissions } from '@/utils/authPermissions'
import { readKey } from '@/utils/storage'
import {
  CAPTACAO_ATTENDANCE_PATH, CAPTACAO_MANAGEMENT_PATH, RECEPCAO_PATH, captacaoAccess, hasRoutePermission, normalizePermissionList, normalizeRoute,
} from '@/utils/routePermissions'
import { logoutRedirect } from '@/utils/authHelpers'
import sgaLogo from '@/asssets/logos/logo-sga.png'

type NavLinkItem = {
  to: string
  label: string
  icon: typeof Home
  /** Rota usada na checagem de permissão do item (padrão: `to`). */
  access?: string
  /** Subitens, exibidos quando a rota ativa começa por `to`. */
  children?: { to: string; label: string; access: string }[]
}

const navLinks: NavLinkItem[] = [
  // { to: '/', label: 'Início', icon: Home },
  { to: '/quick-access', label: 'Acesso Rápido', icon: Zap },
  { to: '/operator', label: 'Painel do Operador', icon: MonitorUp },
  { to: '/totem-selection', label: 'Totem', icon: QrCode },
  { to: RECEPCAO_PATH, label: 'Recepção', icon: ConciergeBell },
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
  { to: '/admin', label: 'Administração', icon: LayoutDashboard },
]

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

  const visibleNavLinks = useMemo(() => {
    if (!permissionsLoaded) {
      return navLinks.filter((link) => normalizeRoute(link.to) === '/')
    }

    return navLinks.filter((link) => {
      const route = normalizeRoute(link.to)
      if (route === '/') return true

      return hasRoutePermission(link.access ?? route, permissions)
    })
  }, [permissions, permissionsLoaded])

  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/'
    return location.pathname.startsWith(path)
  }

  const canSee = (access: string) => hasRoutePermission(access, permissions)
  /** Quem só tem atendimento entra na Captação direto em "Agendados do dia". */
  const hrefOf = (link: NavLinkItem) =>
    link.to === CAPTACAO_MANAGEMENT_PATH && !captacaoAccess(permissions).management ? CAPTACAO_ATTENDANCE_PATH : link.to

  const isExpanded = (link: NavLinkItem) => !!link.children && isActive(link.to)

  /** Subitens do módulo ativo (desktop e drawer), com `aria-current="page"` no atual. */
  const renderChildren = (link: NavLinkItem, onNavigate?: () => void) =>
    isExpanded(link) && (
      <ul aria-label={`Subitens de ${link.label}`} className="mt-1 ml-5 space-y-1 border-l border-slate-200 pl-3">
        {link.children!.filter((child) => canSee(child.access)).map((child) => {
          const current = location.pathname.startsWith(child.to)
          return (
            <li key={child.to}>
              <Link
                to={child.to}
                onClick={onNavigate}
                aria-current={current ? 'page' : undefined}
                className={cn(
                  'flex min-h-[44px] items-center rounded-lg px-3 text-sm transition-colors',
                  current ? 'bg-emerald-50 font-bold text-emerald-700' : 'font-medium text-slate-600 hover:bg-slate-100/60 hover:text-emerald-700',
                )}
              >
                {child.label}
              </Link>
            </li>
          )
        })}
      </ul>
    )

  const handleLogout = () => {
    void logoutRedirect();
  }

  return (
    <>
      {/* Desktop Sidebar */}
      <aside className="fixed left-0 top-0 z-50 hidden h-screen w-64 flex-col bg-white/70 backdrop-blur-md border-r border-slate-200/50 shadow-[4px_0_24px_rgba(0,0,0,0.02)] md:flex">
        <div className="flex h-24 items-center px-4 border-b border-slate-200/50 bg-gradient-to-b from-blue-50/50 to-transparent">
          <Link to="/" className="flex items-center gap-2 w-full">
            <div className="flex h-20 w-20 shrink-0 items-center justify-center">
              <img src={sgaLogo} alt="SGA" className="h-full w-full object-contain" />
            </div>

            <div className="flex flex-col gap-0.5 min-w-0">
              <span className="text-[26px] font-black tracking-tighter bg-gradient-to-r from-blue-500 to-indigo-600 bg-clip-text text-transparent leading-none">
                SGA
              </span>

              <span className="text-[9px] font-bold uppercase tracking-[0.06em] text-[#5b5b5b] leading-[1.2]">
                Sistema de Gestão de Atendimento
              </span>
            </div>
          </Link>
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-8 custom-scrollbar">
          <div className="space-y-2">
            {visibleNavLinks.map((link) => {
              const Icon = link.icon;
              const active = isActive(link.to);
              return (
                <div key={link.to}>
                <Link
                  to={hrefOf(link)}
                  className={cn(
                    "group flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-semibold transition-all duration-300",
                    active
                      ? "bg-gradient-to-r from-blue-500 to-indigo-600 text-white shadow-md shadow-blue-500/20"
                      : "text-slate-600 hover:bg-slate-100/60 hover:text-blue-600",
                  )}
                >
                  <Icon
                    className={cn(
                      "h-5 w-5 transition-transform duration-300",
                      active ? "scale-110" : "group-hover:scale-110",
                    )}
                  />
                  {link.label}
                </Link>
                {renderChildren(link)}
                </div>
              );
            })}
          </div>
        </div>

        <div className="border-t border-slate-200/50 p-4 bg-slate-50/30">
          <button
            onClick={handleLogout}
            className="mb-4 flex w-full items-center justify-center gap-2 rounded-xl bg-red-50 px-4 py-2.5 text-sm font-semibold text-red-600 transition-colors hover:bg-red-100 hover:text-red-700"
          >
            <LogOut className="h-4 w-4" />
            Sair do Sistema
          </button>
          <div className="text-[10px] text-slate-400 font-bold uppercase tracking-widest text-center">
            &copy; 2026 Alltech Sistemas. Todos os direitos reservados.
          </div>

        </div>
      </aside>

      {/* Mobile Header */}
      <nav className="fixed top-0 z-50 flex w-full h-16 items-center justify-between bg-white/70 backdrop-blur-md border-b border-slate-200/50 px-4 sm:px-6 md:hidden shadow-sm">
        <Link to="/" className="flex items-center gap-3">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-indigo-600 shadow-md">
            <img src={sgaLogo} alt="SGA" />
          </div>
          <span className="text-lg font-bold bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
            SGA
          </span>
        </Link>

        <Button
          variant="ghost"
          size="icon"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
        >
          {mobileMenuOpen ? (
            <X className="h-5 w-5" />
          ) : (
            <Menu className="h-5 w-5" />
          )}
        </Button>
      </nav>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm md:hidden"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="fixed inset-y-0 left-0 w-[280px] max-w-[80vw] bg-white/80 backdrop-blur-md shadow-2xl flex flex-col border-r border-slate-200/50"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex h-16 items-center px-6 border-b border-slate-200/50 bg-gradient-to-b from-blue-50/50 to-transparent">
              <span className="text-lg font-bold text-slate-800">Menu</span>
            </div>
            <div className="flex flex-col gap-2 p-4 flex-1">
              {visibleNavLinks.map((link) => {
                const Icon = link.icon;
                const active = isActive(link.to);
                return (
                  <div key={link.to}>
                  <Link
                    to={hrefOf(link)}
                    onClick={() => setMobileMenuOpen(false)}
                    className={cn(
                      "flex items-center gap-3 rounded-lg px-4 py-3 text-sm font-medium transition-all",
                      active
                        ? "bg-blue-50 text-blue-600 font-semibold"
                        : "text-slate-600 hover:bg-slate-50/60",
                    )}
                  >
                    <Icon className="h-5 w-5" />
                    {link.label}
                  </Link>
                  {renderChildren(link, () => setMobileMenuOpen(false))}
                  </div>
                );
              })}
            </div>
            
            <div className="border-t border-slate-200/50 p-4 bg-slate-50/30">
              <button
                onClick={handleLogout}
                className="flex w-full items-center justify-center gap-2 rounded-xl bg-red-50 px-4 py-3 text-sm font-semibold text-red-600 transition-colors hover:bg-red-100 hover:text-red-700"
              >
                <LogOut className="h-5 w-5" />
                Sair do Sistema
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
