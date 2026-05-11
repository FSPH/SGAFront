import { BrowserRouter as Router, Routes, Route } from "react-router";
import HomePage from "@/pages/Home";
import TotemPage from "@/pages/Totem";
import DisplayPage from "@/pages/Display";
import DisplayPanelsListPage from "@/pages/DisplayPanelsList";
import OperatorPage from "@/pages/Operator";
import AdminPage from "@/pages/Admin";
import WorkflowManagerPage from "@/pages/WorkflowManager";
import TicketViewPage from "@/pages/TicketView";
import AdminTotemsPage from "@/pages/AdminTotems";
import QuickAccessPage from "@/pages/QuickAccess";
import TotemSelectionPage from "@/pages/TotemSelection";

import { ErrorBoundary } from "@/core/ErrorBoundary";
import { useEffect, useState } from 'react';
import { restoreSession } from '@/utils/authHelpers';
import { syncPermissions } from '@/utils/authPermissions';
import { useSessionManager } from '@/shared/composables/useSessionManager';
import { readKey } from '@/utils/storage';
import { ReactNode } from 'react';

export default function App() {
  const [ready, setReady] = useState(false);

  useSessionManager();

  useEffect(() => {
    (async () => {
    const publicPrefixes = ['/display', '/totem'];
      const path = window.location.pathname || '/';
      const isPublic = publicPrefixes.some(p => path === p || path.startsWith(p + '/'));

      if (isPublic) {
        // allow rendering public routes immediately and try restoring session in background
        setReady(true);
        try {
          const ok = await restoreSession();
          if (ok) {
            try { await syncPermissions(false); } catch (e) { /* ignore */ }
          }
        } catch (e) {
          // ignore
        }
        return;
      }

      const ok = await restoreSession();
      if (ok) {
        try { await syncPermissions(false); } catch (e) { /* ignore */ }
      } else {
        const login = import.meta.env.VITE_API_SA || '/';
        window.location.href = login as string;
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

  const PrivateRoute = ({ children }: { children: ReactNode }) => {
    const upf = readKey('_upf');
    if (!upf) {
      const login = import.meta.env.VITE_API_SA || '/';
      window.location.href = login as string;
      return null;
    }
    return <>{children}</>;
  };

  return (
    <ErrorBoundary>
      <Router>
        <Routes>
          <Route path="/" element={<PrivateRoute><HomePage /></PrivateRoute>} />
          <Route path="/quick-access" element={<PrivateRoute><QuickAccessPage /></PrivateRoute>} />
          <Route path="/totem-selection" element={<PrivateRoute><TotemSelectionPage /></PrivateRoute>} />
          <Route path="/totem" element={<TotemPage />} />
          <Route path="/totem/:unitId" element={<TotemPage />} />
          <Route path="/display" element={<DisplayPanelsListPage />} />
          <Route path="/display/:panelId" element={<DisplayPage />} />
          <Route path="/operator" element={<PrivateRoute><OperatorPage /></PrivateRoute>} />
          <Route path="/admin" element={<PrivateRoute><AdminPage /></PrivateRoute>} />
          <Route path="/admin/totems" element={<PrivateRoute><AdminTotemsPage /></PrivateRoute>} />
          <Route path="/workflows" element={<PrivateRoute><WorkflowManagerPage /></PrivateRoute>} />
          <Route path="/ticket/:ticketId" element={<PrivateRoute><TicketViewPage /></PrivateRoute>} />
        </Routes>
      </Router>
    </ErrorBoundary>
  );
}
