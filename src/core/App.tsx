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

export default function App() {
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
