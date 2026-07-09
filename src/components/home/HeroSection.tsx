import { Link } from 'react-router';
import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Sparkles, ArrowRight, Zap, MonitorSmartphone } from 'lucide-react';
import { readKey } from '@/utils/storage';
import { syncPermissions } from '@/utils/authPermissions';

function normalizeRoute(route: string) {
  const normalized = route.trim().toLowerCase();
  if (!normalized || normalized === '/') return '/';
  return normalized.replace(/\/+$/, '');
}

function matchesAdminRoute(permission: string) {
  const normalizedPermission = normalizeRoute(permission);
  return normalizedPermission === '/admin' || normalizedPermission.startsWith('/admin/');
}

function matchesQuickAccessRoute(permission: string) {
  const normalizedPermission = normalizeRoute(permission);
  return normalizedPermission === '/quick-access' || normalizedPermission.startsWith('/quick-access/');
}

function matchesTotemSelectionRoute(permission: string) {
  const normalizedPermission = normalizeRoute(permission);
  return normalizedPermission === '/totem-selection' || normalizedPermission.startsWith('/totem-selection/');
}

export function HeroSection() {
  const [canAccessAdmin, setCanAccessAdmin] = useState<boolean | null>(null);
  const [canAccessQuickAccess, setCanAccessQuickAccess] = useState<boolean | null>(null);
  const [canAccessTotemSelection, setCanAccessTotemSelection] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadPermission() {
      const cachedPermissions = readKey('_nav_m');
      if (Array.isArray(cachedPermissions) && cachedPermissions.some((permission) => typeof permission === 'string' && matchesAdminRoute(permission))) {
        if (!cancelled) {
          setCanAccessAdmin(true);
        }
      }

      if (Array.isArray(cachedPermissions) && cachedPermissions.some((permission) => typeof permission === 'string' && matchesQuickAccessRoute(permission))) {
        if (!cancelled) {
          setCanAccessQuickAccess(true);
        }
      }

      if (Array.isArray(cachedPermissions) && cachedPermissions.some((permission) => typeof permission === 'string' && matchesTotemSelectionRoute(permission))) {
        if (!cancelled) {
          setCanAccessTotemSelection(true);
        }
      }

      try {
        const permissions = await syncPermissions(false);
        if (!cancelled) {
          setCanAccessAdmin(Array.isArray(permissions) && permissions.some((permission) => matchesAdminRoute(permission)));
          setCanAccessQuickAccess(Array.isArray(permissions) && permissions.some((permission) => matchesQuickAccessRoute(permission)));
          setCanAccessTotemSelection(Array.isArray(permissions) && permissions.some((permission) => matchesTotemSelectionRoute(permission)));
        }
      } catch {
        if (!cancelled) {
          setCanAccessAdmin(false);
          setCanAccessQuickAccess(false);
          setCanAccessTotemSelection(false);
        }
      }
    }

    void loadPermission();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="relative overflow-hidden">
      <div className="absolute inset-0 bg-gradient-to-br from-blue-600/5 via-purple-600/5 to-pink-600/5" />
      <div className="absolute inset-0" style={{
        backgroundImage: 'radial-gradient(circle at 1px 1px, rgb(148 163 184 / 0.15) 1px, transparent 0)',
        backgroundSize: '40px 40px'
      }} />

      <div className="relative container mx-auto px-4 sm:px-6 lg:px-8 pt-20 pb-24 sm:pt-28 sm:pb-32">
        <div className="text-center max-w-4xl mx-auto">
          {/* Badge */}
          <div className="inline-flex items-center gap-2 bg-blue-50 border border-blue-200 rounded-full px-4 py-2 mb-8">
            <Sparkles className="w-4 h-4 text-blue-600" />
            <span className="text-sm font-semibold text-blue-700">Sistema Completo de Gestão de Atendimento</span>
          </div>

          {/* Main Heading */}
          <h1 className="text-5xl sm:text-6xl lg:text-7xl font-black text-slate-900 mb-6 leading-tight">
            Modernize seu
            <span className="block bg-gradient-to-r from-blue-600 via-purple-600 to-pink-600 bg-clip-text text-transparent">
              Atendimento
            </span>
          </h1>

          {/* Subheading */}
          <p className="text-xl sm:text-2xl text-slate-600 mb-12 leading-relaxed max-w-3xl mx-auto">
            Sistema inteligente de gestão de filas com totems de autoatendimento,
            painéis digitais e dashboard completo para operadores.
          </p>

          {/* CTA Buttons */}
          <div className="flex flex-col sm:flex-row gap-4 justify-center items-center mb-16 flex-wrap">
            {canAccessAdmin === true && (
              <Link to="/admin">
                <Button size="lg" className="h-14 px-8 text-lg bg-gradient-to-r from-blue-600 to-purple-600 hover:from-blue-700 hover:to-purple-700 shadow-lg shadow-blue-500/30 group">
                  Acessar Painel Admin
                  <ArrowRight className="ml-2 w-5 h-5 group-hover:translate-x-1 transition-transform" />
                </Button>
              </Link>
            )}
            {canAccessQuickAccess === true && (
              <Link to="/quick-access">
                <Button size="lg" variant="outline" className="h-14 px-8 text-lg border-2 border-slate-300 hover:border-blue-600 hover:text-blue-600">
                  <Zap className="mr-2 w-5 h-5" />
                  Acesso Rápido
                </Button>
              </Link>
            )}
            {canAccessTotemSelection === true && (
              <Link to="/totem-selection">
                <Button size="lg" variant="outline" className="h-14 px-8 text-lg border-2 border-slate-300 hover:border-green-600 hover:text-green-600">
                  <MonitorSmartphone className="mr-2 w-5 h-5" />
                  Configurar Totem
                </Button>
              </Link>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
