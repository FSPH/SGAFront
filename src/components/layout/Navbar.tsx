import { Link, useLocation } from 'react-router'
import { Home, LayoutDashboard, UserCircle, Menu, X, Zap } from 'lucide-react'
import { LogOut } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { logoutRedirect } from '@/utils/authHelpers'
import { syncPermissions } from '@/utils/authPermissions'
import { readKey } from '@/utils/storage'

type NavLinkItem = {
    to: string
    label: string
    icon: typeof Home
}

function toFirstTwoNames(value: string) {
    const parts = value
        .trim()
        .split(/\s+/)
        .filter(Boolean)

    if (parts.length <= 2) return parts.join(' ')
    return `${parts[0]} ${parts[1]}`
}

function resolveOnlineUserName() {
    const profile = readKey<any>('_upf')
    const fromProfile =
        profile?.user?.fullname ||
        profile?.user?.user ||
        profile?.displayName ||
        profile?.name ||
        profile?.username

    if (typeof fromProfile === 'string' && fromProfile.trim()) {
        return toFirstTwoNames(fromProfile)
    }

    const fromLegacy = readKey<string>('_uln')
    if (typeof fromLegacy === 'string' && fromLegacy.trim()) {
        return toFirstTwoNames(fromLegacy)
    }

    return 'Usuário'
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
    const [onlineUserName] = useState(() => resolveOnlineUserName())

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

    return (
        <>
            {/* Desktop Sidebar */}
            <aside className="fixed left-0 top-0 z-50 hidden h-screen w-64 flex-col border-r bg-white/80 backdrop-blur-xl shadow-[4px_0_24px_rgba(0,0,0,0.02)] md:flex">
                <div className="flex h-24 items-center px-8 border-b border-slate-100/50">
                    <Link to="/" className="flex items-center gap-3">
                        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 shadow-lg shadow-blue-500/20">
                            <span className="text-xl font-black text-white">S</span>
                        </div>
                        <span className="text-2xl font-black bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
                            SGA
                        </span>
                    </Link>
                </div>

                <div className="flex-1 overflow-y-auto px-4 py-8">
                    <div className="space-y-2">
                        {visibleNavLinks.map((link) => {
                            const Icon = link.icon
                            const active = isActive(link.to)
                            return (
                                <Link
                                    key={link.to}
                                    to={link.to}
                                    className={cn(
                                        'group flex items-center gap-3 rounded-2xl px-4 py-3.5 text-sm font-semibold transition-all duration-300',
                                        active
                                            ? 'bg-gradient-to-r from-blue-600 to-purple-600 text-white shadow-md shadow-blue-500/20 translate-x-1'
                                            : 'text-slate-500 hover:bg-slate-50 hover:text-blue-600 hover:translate-x-1'
                                    )}
                                >
                                    <Icon className={cn('h-5 w-5 transition-transform duration-300', active ? 'scale-110' : 'group-hover:scale-110')} />
                                    {link.label}
                                </Link>
                            )
                        })}
                    </div>
                </div>
                <div className="px-4 py-6 border-t">
                    <div className="mb-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
                        <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-500">Online</p>
                        <p className="truncate text-sm font-bold text-slate-800">{onlineUserName}</p>
                    </div>
                    <Button variant="ghost" onClick={() => logoutRedirect()} className="w-full justify-start">
                        <LogOut className="h-4 w-4 mr-2" /> sair
                    </Button>
                </div>
            </aside>

            {/* Mobile Header */}
            <nav className="fixed top-0 z-50 flex w-full h-16 items-center justify-between border-b bg-white/90 backdrop-blur px-4 sm:px-6 md:hidden">
                <Link to="/" className="flex items-center gap-3">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-gradient-to-br from-blue-500 to-purple-600 shadow-sm">
                        <span className="text-sm font-bold text-white">S</span>
                    </div>
                    <span className="text-lg font-bold bg-gradient-to-r from-blue-600 to-purple-600 bg-clip-text text-transparent">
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
                <div className="fixed inset-0 z-40 bg-slate-900/50 backdrop-blur-sm md:hidden" onClick={() => setMobileMenuOpen(false)}>
                    <div 
                        className="fixed inset-y-0 left-0 w-[280px] max-w-[80vw] bg-white shadow-2xl flex flex-col"
                        onClick={e => e.stopPropagation()}
                    >
                        <div className="flex h-16 items-center px-6 border-b">
                            <div>
                                <span className="text-lg font-bold text-slate-800">Menu</span>
                                <p className="text-xs font-medium text-slate-500 truncate max-w-[220px]">{onlineUserName}</p>
                            </div>
                        </div>
                        <div className="flex flex-col gap-2 p-4 flex-1">
                            {visibleNavLinks.map((link) => {
                                const Icon = link.icon
                                const active = isActive(link.to)
                                return (
                                    <Link
                                        key={link.to}
                                        to={link.to}
                                        onClick={() => setMobileMenuOpen(false)}
                                        className={cn(
                                            'flex items-center gap-3 rounded-xl px-4 py-3 text-sm font-medium transition-all',
                                            active
                                                ? 'bg-blue-50 text-blue-600'
                                                : 'text-slate-600 hover:bg-slate-50'
                                        )}
                                    >
                                        <Icon className="h-5 w-5" />
                                        {link.label}
                                    </Link>
                                )
                            })}
                            <div className="p-4 border-t">
                                <Button variant="ghost" className="w-full justify-start" onClick={() => { setMobileMenuOpen(false); logoutRedirect(); }}>
                                    <LogOut className="h-4 w-4 mr-2" /> sair
                                </Button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </>
    )
}
