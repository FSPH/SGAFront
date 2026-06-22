import { Link, useLocation } from 'react-router'
import { Home, LayoutDashboard, UserCircle, Menu, X, Zap, LogOut } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { syncPermissions } from '@/utils/authPermissions'
import { readKey } from '@/utils/storage'
import sgaLogo from '@/asssets/logos/logo-sga.png'

type NavLinkItem = {
  to: string
  label: string
  icon: typeof Home
}

function normalizeRoute(route: string) {
  const normalized = route.trim().toLowerCase();
  if (!normalized || normalized === '/') return '/';
  return normalized.replace(/\/+$/, '');
}

function routeMatchesPermission(route: string, permission: string) {
  const normalizedRoute = normalizeRoute(route);
  const normalizedPermission = normalizeRoute(permission);

  if (normalizedRoute === '/') return true;
  return normalizedPermission === normalizedRoute || normalizedPermission.startsWith(`${normalizedRoute}/`);
}

function normalizePermissionList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];

  return value
    .map((item) => {
      if (typeof item === 'string') return item;

      if (item && typeof item === 'object') {
        const candidate = (item as { path?: unknown; link?: unknown }).path ?? (item as { link?: unknown }).link;
        if (typeof candidate === 'string') {
          return candidate;
        }
      }

      return null;
    })
    .filter((item): item is string => Boolean(item))
    .map(normalizeRoute);
}

export function Navbar() {
  const location = useLocation()
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [permissions, setPermissions] = useState<string[]>(() => normalizePermissionList(readKey('_nav_m')))
  const [permissionsLoaded, setPermissionsLoaded] = useState(() => permissions.length > 0)

  const navLinks: NavLinkItem[] = [
    { to: '/', label: 'Início', icon: Home },
    { to: '/quick-access', label: 'Acesso Rápido', icon: Zap },
    { to: '/admin', label: 'Administração', icon: LayoutDashboard },
    { to: '/operator', label: 'Operador', icon: UserCircle },
  ]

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
  }, [])

  const visibleNavLinks = useMemo(() => {
    if (!permissionsLoaded) {
      return navLinks.filter((link) => normalizeRoute(link.to) === '/')
    }

    return navLinks.filter((link) => {
      const route = normalizeRoute(link.to)
      if (route === '/') return true

      return permissions.some((permission) => routeMatchesPermission(route, permission))
    })
  }, [permissions, permissionsLoaded])

  const isActive = (path: string) => {
    if (path === '/') return location.pathname === '/'
    return location.pathname.startsWith(path)
  }

  const handleLogout = async () => {
    try {
      // Chama a API de logout
      await fetch("http://172.23.84.87:3008/apiauth/logout", {
        method: "GET",
        mode: "no-cors"
      });
    } catch (e) {
      console.warn("Falha ao chamar API de logout", e);
    }
    
    // Limpa o session storage
    sessionStorage.clear();
    
    // Redireciona para o login
    const loginUrl = import.meta.env.VITE_API_SA || '/';
    window.location.href = loginUrl as string;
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
                <Link
                  key={link.to}
                  to={link.to}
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
            Desenvolvido pela Alltech Sistemas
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
                  <Link
                    key={link.to}
                    to={link.to}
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
