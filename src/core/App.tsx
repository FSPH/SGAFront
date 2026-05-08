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

export default function App() {
  const [ready, setReady] = useState(false);

  useSessionManager();

  useEffect(() => {
    (async () => {
      const ok = await restoreSession();
      if (ok) {
        // try to load permissions (non-forced) to warm cache
        try { await syncPermissions(false); } catch (e) { /* ignore */ }
      } else {
        // redirect to login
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

  return (
    <ErrorBoundary>
      <Router>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/quick-access" element={<QuickAccessPage />} />
          <Route path="/totem-selection" element={<TotemSelectionPage />} />
          <Route path="/totem" element={<TotemPage />} />
          <Route path="/totem/:unitId" element={<TotemPage />} />
          <Route path="/display" element={<DisplayPanelsListPage />} />
          <Route path="/display/:panelId" element={<DisplayPage />} />
          <Route path="/operator" element={<OperatorPage />} />
          <Route path="/admin" element={<AdminPage />} />
          <Route path="/admin/totems" element={<AdminTotemsPage />} />
          <Route path="/workflows" element={<WorkflowManagerPage />} />
          <Route path="/ticket/:ticketId" element={<TicketViewPage />} />
        </Routes>
      </Router>
    </ErrorBoundary>
  );
}
