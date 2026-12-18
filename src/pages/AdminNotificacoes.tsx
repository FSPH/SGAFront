import { Navigate } from "react-router";
import { AppShell } from "@/components/layout/AppShell";
import { NotificacoesInternas } from "@/components/admin/notificacoes/NotificacoesInternas";
import { canManageInternalNotifications } from "@/utils/routePermissions";

export default function AdminNotificacoesPage() {
  // Defesa em profundidade além do ProtectedRoute: sem a permissão, nem monta a tela (o back também recusa).
  if (!canManageInternalNotifications()) return <Navigate to="/403" replace />;
  return (
    <AppShell title="Notificações internas" subtitle="Aviso por e-mail aos funcionários quando o estoque sanguíneo ficar crítico.">
      <NotificacoesInternas />
    </AppShell>
  );
}
