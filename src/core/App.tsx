import { HashRouter as Router, Routes, Route } from "react-router";
// import HomePage from "@/pages/Home";
import TotemPage from "@/pages/Totem";
import DisplayPage from "@/pages/Display";
import DisplayPanelsListPage from "@/pages/DisplayPanelsList";
import OperatorPage from "@/pages/Operator";
import AdminPage from "@/pages/Admin";
import WorkflowManagerPage from "@/pages/WorkflowManager";
import TicketViewPage from "@/pages/TicketView";
import TotemsListPage from "@/pages/TotemsList";
import QuickAccessPage from "@/pages/QuickAccess";
import TotemSelectionPage from "@/pages/TotemSelection";
import ForbiddenPage from "@/pages/Forbidden";

import { ErrorBoundary } from "@/core/ErrorBoundary";
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { restoreSession, getSaLoginUrl } from '@/utils/authHelpers';
import { syncPermissions } from '@/utils/authPermissions';
import { useSessionManager } from '@/shared/composables/useSessionManager';
import { readKey } from '@/utils/storage';
import { Navigate, useLocation } from 'react-router';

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

function hasRoutePermission(pathname: string) {
  const permissions = readKey('_nav_m');
  if (!Array.isArray(permissions) || permissions.length === 0) {
    return false;
  }

  const pathnamesToCheck = [pathname];
  if (pathname === '/operator') pathnamesToCheck.push('/operador');
  if (pathname === '/admin') pathnamesToCheck.push('/administrador');
  if (pathname === '/workflows') pathnamesToCheck.push('/fluxos');
  if (pathname === '/quick-access') pathnamesToCheck.push('/acesso-rapido');

  return permissions.some((permission) =>
    typeof permission === 'string' &&
    pathnamesToCheck.some(p => routeMatchesPermission(p, permission))
  );
}

function ProtectedRoute({ children, requiredPath }: { children: ReactNode; requiredPath: string }) {
  const location = useLocation();
  const upf = readKey('_upf');

  if (!upf) {
    const login = getSaLoginUrl();
    // eslint-disable-next-line react-hooks/immutability
    window.location.href = login;
    return null;
  }

  if (!hasRoutePermission(requiredPath)) {
    return <Navigate to="/403" replace state={{ from: location.pathname }} />;
  }

  return <>{children}</>;
}

function RootRedirect() {
  const upf = readKey('_upf');

  if (!upf) {
    const login = getSaLoginUrl();
    // eslint-disable-next-line react-hooks/immutability
    window.location.href = login;
    return null;
  }

  if (hasRoutePermission('/admin')) {
    return <Navigate to="/admin" replace />;
  }
  if (hasRoutePermission('/operator') || hasRoutePermission('/quick-access')) {
    return <Navigate to="/quick-access" replace />;
  }
  if (hasRoutePermission('/totem-selection')) {
    return <Navigate to="/totem-selection" replace />;
  }

  return <Navigate to="/403" replace />;
}

export default function App() {
  const [ready, setReady] = useState(false);

  useSessionManager();

  useEffect(() => {
    (async () => {
      const publicPrefixes = ['/display', '/totem', '/admin/totems', '/ticket'];
      const rawPath = window.location.pathname || '/';
      const rawHash = window.location.hash ? window.location.hash.replace(/^#\/?/, '/') : '';

      // If user navigated directly to a path like /display/1 without hash, redirect to /#/display/1
      if (rawPath !== '/' && !window.location.hash) {
        const isPublicPath = publicPrefixes.some(p => rawPath === p || rawPath.startsWith(p + '/'));
        if (isPublicPath) {
          window.location.replace(`${window.location.origin}/#${rawPath}${window.location.search}`);
          return;
        }
      }

      const path = rawHash ? (rawHash.startsWith('/') ? rawHash : '/' + rawHash) : rawPath;
      const isPublic = publicPrefixes.some(p => path === p || path.startsWith(p + '/'));

      if (isPublic) {
        // allow rendering public routes immediately and try restoring session in background
        setReady(true);
        return;
      }

      const ok = await restoreSession();
      if (ok) {
        try { await syncPermissions(true); } catch { /* ignore */ }
      } else {
        const login = getSaLoginUrl();
        window.location.href = login;
        return;
      }

      setReady(true);
    })();
  }, []);

  if (!ready) {
    return (
      <div className="w-screen h-screen flex items-center justify-center">Carregando...</div>
    );
  }

  return (
    <ErrorBoundary>
      <Router>
        <Routes>
          <Route path="/403" element={<ForbiddenPage />} />
          <Route path="/" element={<RootRedirect />} />
          <Route path="/quick-access" element={<ProtectedRoute requiredPath="/quick-access"><QuickAccessPage /></ProtectedRoute>} />
          <Route path="/totem-selection" element={<ProtectedRoute requiredPath="/totem-selection"><TotemSelectionPage /></ProtectedRoute>} />
          <Route path="/totem" element={<TotemPage />} />
          <Route path="/totem/:unitId" element={<TotemPage />} />
          <Route path="/display" element={<DisplayPanelsListPage />} />
          <Route path="/display/:panelId" element={<DisplayPage />} />
          <Route path="/operator" element={<ProtectedRoute requiredPath="/operator"><OperatorPage /></ProtectedRoute>} />
          <Route path="/admin" element={<ProtectedRoute requiredPath="/admin"><AdminPage /></ProtectedRoute>} />
          <Route path="/admin/totems" element={<TotemsListPage />} />
          <Route path="/workflows" element={<ProtectedRoute requiredPath="/workflows"><WorkflowManagerPage /></ProtectedRoute>} />
          <Route path="/ticket/:ticketId" element={<TicketViewPage />} />
        </Routes>

      </Router>
    </ErrorBoundary>
  );
}
