import { HashRouter as Router, Routes, Route } from "react-router";
import TotemPage from "@/pages/Totem";
import DisplayPage from "@/pages/Display";
import DisplayPanelsListPage from "@/pages/DisplayPanelsList";
import OperatorPage from "@/pages/Operator";
import {
  AdminIndexRedirect, AdminFluxoPage, AdminHistoricoPage, AdminAnalyticsPage, AdminUnidadesPage, AdminServicosPage, AdminFluxosPage,
  AdminSalasPage, AdminPrioridadesPage, AdminTotensPage, AdminPaineisPage, AdminConfiguracoesPage, AdminPapeisPage, AdminUsuariosPage,
} from "@/pages/admin/AdminPages";
import { ADMIN_ROUTES } from "@/lib/adminRoutes";
import WorkflowManagerPage from "@/pages/WorkflowManager";
import TicketViewPage from "@/pages/TicketView";
import TotemsListPage from "@/pages/TotemsList";
import QuickAccessPage from "@/pages/QuickAccess";
import TotemSelectionPage from "@/pages/TotemSelection";
import ForbiddenPage from "@/pages/Forbidden";
import NotFoundPage from "@/pages/NotFound";
import AgendarPage from "@/pages/Agendar";
import AgendarAgendaPage from "@/pages/AgendarAgenda";
import AgendarAgendamentoPage from "@/pages/AgendarAgendamento";
import ConvitePage from "@/pages/Convite";
import ConviteCurtoPage from "@/pages/ConviteCurto";

import { PageLoader } from "@/components/layout/PageLoader";
import { ErrorBoundary } from "@/core/ErrorBoundary";
import { useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import { restoreSession, getSaLoginUrl } from '@/utils/authHelpers';
import { syncPermissions } from '@/utils/authPermissions';
import { useSessionManager } from '@/shared/composables/useSessionManager';
import { readKey } from '@/utils/storage';
import { hashRedirectTarget, isPublicPath } from '@/utils/publicRoutes';
import { CAPTACAO_ATTENDANCE_PATH, CAPTACAO_MANAGEMENT_PATH, RECEPCAO_PATH, captacaoAccess, hasRoutePermission } from '@/utils/routePermissions';
import { Navigate, useLocation } from 'react-router';
import CaptacaoAgendasPage from "@/pages/CaptacaoAgendas";
import CaptacaoWizardPage from "@/pages/CaptacaoWizard";
import CaptacaoCampanhasPage from "@/pages/CaptacaoCampanhas";
import CaptacaoCampanhaWizardPage from "@/pages/CaptacaoCampanhaWizard";
import CaptacaoCampanhaAgendaPage from "@/pages/CaptacaoCampanhaAgenda";
import CaptacaoParceirosPage from "@/pages/CaptacaoParceiros";
import CaptacaoTiposAcaoPage from "@/pages/CaptacaoTiposAcao";
import CaptacaoPaginaPage from "@/pages/CaptacaoPagina";
import AgendarEmbedPage from "@/pages/AgendarEmbed";
import AgendarConsultarPage from "@/pages/AgendarConsultar";
import { AgendaEditRedirect } from "@/components/captacao/AgendaEditRedirect";
import CaptacaoHojePage from "@/pages/CaptacaoHoje";
import CaptacaoDoadores from "@/pages/CaptacaoDoadores";
import CaptacaoEstoquePage from "@/pages/CaptacaoEstoque";
import RecepcaoPage from "@/pages/Recepcao";
import LoginPage from "@/pages/Login";
import TrocarSenhaPage from "@/pages/TrocarSenha";
import PlataformaEmpresasPage from "@/pages/PlataformaEmpresas";
import { PlataformaPapeisPage, PlataformaUsuariosPage } from "@/pages/PlataformaIdentidade";
import PlataformaCobrancaPage from "@/pages/PlataformaCobranca";
import AdminAssinaturaPage from "@/pages/AdminAssinatura";
import AdminNotificacoesPage from "@/pages/AdminNotificacoes";
import { isLocalAuth } from '@/lib/authMode';
import { ApiError } from '@/lib/apiClient';
import { loadMe, readLocalSession } from '@/utils/localSession';
import { localHomePath } from '@/utils/localPermissions';
import { readPermissions } from '@/utils/routePermissions';

function ProtectedRoute({ children, requiredPath }: { children: ReactNode; requiredPath: string }) {
  const location = useLocation();

  if (isLocalAuth()) {
    // Modo local: sessão de /api/auth/me + permissão nomeada da própria rota (a tabela de utils/localPermissions).
    const session = readLocalSession();
    if (!session) return <Navigate to="/login" replace state={{ from: location.pathname }} />;
    if (session.user.mustChangePassword) return <Navigate to="/trocar-senha" replace />;
    if (!hasRoutePermission(location.pathname)) return <Navigate to="/403" replace state={{ from: location.pathname }} />;
    return <>{children}</>;
  }

  const upf = readKey('_upf');

  if (!upf) {
    const login = getSaLoginUrl();
    // eslint-disable-next-line react-hooks/immutability
    window.location.href = login;
    return <PageLoader label="Redirecionando para o login" />;
  }

  if (!hasRoutePermission(requiredPath)) {
    return <Navigate to="/403" replace state={{ from: location.pathname }} />;
  }

  return <>{children}</>;
}

/** /captacao: gestão vai para "Criar agendamento"; quem só tem atendimento vai direto para "Agendados do dia". */
function CaptacaoIndexRedirect() {
  const { management } = captacaoAccess();
  return <Navigate to={management ? '/captacao/agendas' : CAPTACAO_ATTENDANCE_PATH} replace />;
}

function RootRedirect() {
  if (isLocalAuth()) {
    const session = readLocalSession();
    if (!session) return <Navigate to="/login" replace />;
    if (session.user.mustChangePassword) return <Navigate to="/trocar-senha" replace />;
    return <Navigate to={localHomePath(readPermissions()) ?? '/403'} replace />;
  }

  const upf = readKey('_upf');

  if (!upf) {
    const login = getSaLoginUrl();
    // eslint-disable-next-line react-hooks/immutability
    window.location.href = login;
    return <PageLoader label="Redirecionando para o login" />;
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
  const [bootError, setBootError] = useState(false);

  useSessionManager();

  useEffect(() => {
    (async () => {
      const rawPath = window.location.pathname || '/';
      const rawHash = window.location.hash ? window.location.hash.replace(/^#\/?/, '/') : '';

      // Caminho público sem hash (/display/1, /convite/x?c=...): vai para /#/... preservando a query (ver hashRedirectTarget).
      const redirect = hashRedirectTarget(window.location);
      if (redirect) {
        window.location.replace(redirect);
        return;
      }

      const path = rawHash ? (rawHash.startsWith('/') ? rawHash : '/' + rawHash) : rawPath;
      const isPublic = isPublicPath(path);

      if (isLocalAuth()) {
        if (!isPublic) {
          try {
            await loadMe();
          } catch (e) {
            // 401: o apiClient já tentou renovar e levou ao /login. Outro erro (rede/5xx): tela de erro com nova tentativa.
            if (!(e instanceof ApiError && e.status === 401)) setBootError(true);
          }
        }
        setReady(true);
        return;
      }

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

  if (ready && bootError) {
    return (
      <div role="alert" className="flex h-screen w-screen flex-col items-center justify-center gap-3 px-4 text-center">
        <p className="text-base font-bold">Não foi possível conectar ao servidor.</p>
        <button type="button" onClick={() => window.location.reload()} className="h-10 rounded-full bg-primary px-5 text-sm font-bold text-primary-foreground">Tentar novamente</button>
      </div>
    );
  }

  if (!ready) {
    return <PageLoader label="Carregando" />;
  }

  return (
    <ErrorBoundary>
      <Router>
        <Routes>
          <Route path="/403" element={<ForbiddenPage />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/trocar-senha" element={<TrocarSenhaPage />} />
          <Route path="/plataforma" element={<ProtectedRoute requiredPath="/plataforma"><PlataformaEmpresasPage /></ProtectedRoute>} />
          <Route path="/plataforma/papeis" element={isLocalAuth() ? <ProtectedRoute requiredPath="/plataforma"><PlataformaPapeisPage /></ProtectedRoute> : <Navigate to="/403" replace />} />
          <Route path="/plataforma/usuarios" element={isLocalAuth() ? <ProtectedRoute requiredPath="/plataforma"><PlataformaUsuariosPage /></ProtectedRoute> : <Navigate to="/403" replace />} />
          <Route path="/plataforma/cobranca" element={isLocalAuth() ? <ProtectedRoute requiredPath="/plataforma/cobranca"><PlataformaCobrancaPage /></ProtectedRoute> : <Navigate to="/403" replace />} />
          <Route path="/" element={<RootRedirect />} />
          <Route path="/quick-access" element={<ProtectedRoute requiredPath="/quick-access"><QuickAccessPage /></ProtectedRoute>} />
          <Route path="/totem-selection" element={<ProtectedRoute requiredPath="/totem-selection"><TotemSelectionPage /></ProtectedRoute>} />
          <Route path="/totem" element={<TotemPage />} />
          <Route path="/totem/:unitId" element={<TotemPage />} />
          <Route path="/display" element={<DisplayPanelsListPage />} />
          <Route path="/display/:panelId" element={<DisplayPage />} />
          <Route path="/operator" element={<ProtectedRoute requiredPath="/operator"><OperatorPage /></ProtectedRoute>} />
          <Route path="/admin" element={<ProtectedRoute requiredPath="/admin"><AdminIndexRedirect /></ProtectedRoute>} />
          <Route path={ADMIN_ROUTES.fluxo} element={<ProtectedRoute requiredPath="/admin"><AdminFluxoPage /></ProtectedRoute>} />
          <Route path={ADMIN_ROUTES.historico} element={<ProtectedRoute requiredPath="/admin"><AdminHistoricoPage /></ProtectedRoute>} />
          <Route path={ADMIN_ROUTES.analytics} element={<ProtectedRoute requiredPath="/admin"><AdminAnalyticsPage /></ProtectedRoute>} />
          <Route path={ADMIN_ROUTES.unidades} element={<ProtectedRoute requiredPath="/admin"><AdminUnidadesPage /></ProtectedRoute>} />
          <Route path={ADMIN_ROUTES.servicos} element={<ProtectedRoute requiredPath="/admin"><AdminServicosPage /></ProtectedRoute>} />
          <Route path={ADMIN_ROUTES.fluxos} element={<ProtectedRoute requiredPath="/admin"><AdminFluxosPage /></ProtectedRoute>} />
          <Route path={ADMIN_ROUTES.salas} element={<ProtectedRoute requiredPath="/admin"><AdminSalasPage /></ProtectedRoute>} />
          <Route path={ADMIN_ROUTES.prioridades} element={<ProtectedRoute requiredPath="/admin"><AdminPrioridadesPage /></ProtectedRoute>} />
          <Route path={ADMIN_ROUTES.totens} element={<ProtectedRoute requiredPath="/admin"><AdminTotensPage /></ProtectedRoute>} />
          <Route path={ADMIN_ROUTES.paineis} element={<ProtectedRoute requiredPath="/admin"><AdminPaineisPage /></ProtectedRoute>} />
          <Route path={ADMIN_ROUTES.configuracoes} element={<ProtectedRoute requiredPath="/admin"><AdminConfiguracoesPage /></ProtectedRoute>} />
          <Route path={ADMIN_ROUTES.usuarios} element={isLocalAuth() ? <ProtectedRoute requiredPath="/admin/usuarios"><AdminUsuariosPage /></ProtectedRoute> : <Navigate to="/403" replace />} />
          <Route path={ADMIN_ROUTES.papeis} element={isLocalAuth() ? <ProtectedRoute requiredPath="/admin/papeis"><AdminPapeisPage /></ProtectedRoute> : <Navigate to="/403" replace />} />
          <Route path={ADMIN_ROUTES.notificacoes} element={<ProtectedRoute requiredPath={isLocalAuth() ? ADMIN_ROUTES.notificacoes : "/admin"}><AdminNotificacoesPage /></ProtectedRoute>} />
          <Route path="/admin/assinatura" element={<ProtectedRoute requiredPath="/admin/assinatura"><AdminAssinaturaPage /></ProtectedRoute>} />
          <Route path="/admin/totems" element={isLocalAuth() ? <ProtectedRoute requiredPath="/admin/totems"><TotemsListPage /></ProtectedRoute> : <TotemsListPage />} />
          <Route path="/workflows" element={<ProtectedRoute requiredPath="/workflows"><WorkflowManagerPage /></ProtectedRoute>} />
          <Route path={RECEPCAO_PATH} element={<ProtectedRoute requiredPath={RECEPCAO_PATH}><RecepcaoPage /></ProtectedRoute>} />
          <Route path="/captacao" element={<ProtectedRoute requiredPath={CAPTACAO_ATTENDANCE_PATH}><CaptacaoIndexRedirect /></ProtectedRoute>} />
          <Route path="/captacao/agendas" element={<ProtectedRoute requiredPath={CAPTACAO_MANAGEMENT_PATH}><CaptacaoAgendasPage /></ProtectedRoute>} />
          <Route path="/captacao/agendas/nova" element={<ProtectedRoute requiredPath={CAPTACAO_MANAGEMENT_PATH}><CaptacaoWizardPage /></ProtectedRoute>} />
          <Route path="/captacao/agendas/:id/editar" element={<ProtectedRoute requiredPath={CAPTACAO_MANAGEMENT_PATH}><AgendaEditRedirect /></ProtectedRoute>} />
          <Route path="/captacao/agendas/:id/configurar" element={<ProtectedRoute requiredPath={CAPTACAO_MANAGEMENT_PATH}><CaptacaoAgendasPage /></ProtectedRoute>} />
          <Route path="/captacao/campanhas" element={<ProtectedRoute requiredPath={CAPTACAO_MANAGEMENT_PATH}><CaptacaoCampanhasPage /></ProtectedRoute>} />
          <Route path="/captacao/campanhas/nova" element={<ProtectedRoute requiredPath={CAPTACAO_MANAGEMENT_PATH}><CaptacaoCampanhaWizardPage /></ProtectedRoute>} />
          <Route path="/captacao/campanhas/:id" element={<ProtectedRoute requiredPath={CAPTACAO_MANAGEMENT_PATH}><CaptacaoCampanhasPage /></ProtectedRoute>} />
          <Route path="/captacao/campanhas/:id/agenda/nova" element={<ProtectedRoute requiredPath={CAPTACAO_MANAGEMENT_PATH}><CaptacaoCampanhaAgendaPage /></ProtectedRoute>} />
          <Route path="/captacao/parceiros" element={<ProtectedRoute requiredPath={CAPTACAO_MANAGEMENT_PATH}><CaptacaoParceirosPage /></ProtectedRoute>} />
          <Route path="/captacao/pagina" element={<ProtectedRoute requiredPath={CAPTACAO_MANAGEMENT_PATH}><CaptacaoPaginaPage /></ProtectedRoute>} />
          <Route path="/captacao/tipos-acao" element={<ProtectedRoute requiredPath={CAPTACAO_MANAGEMENT_PATH}><CaptacaoTiposAcaoPage /></ProtectedRoute>} />
          <Route path="/captacao/doadores" element={<ProtectedRoute requiredPath={CAPTACAO_MANAGEMENT_PATH}><CaptacaoDoadores /></ProtectedRoute>} />
          <Route path="/captacao/estoque" element={<ProtectedRoute requiredPath={CAPTACAO_MANAGEMENT_PATH}><CaptacaoEstoquePage /></ProtectedRoute>} />
          <Route path="/captacao/atendimento" element={<ProtectedRoute requiredPath={CAPTACAO_ATTENDANCE_PATH}><CaptacaoHojePage /></ProtectedRoute>} />
          <Route path="/captacao/hoje" element={<Navigate to={CAPTACAO_ATTENDANCE_PATH} replace />} />
          <Route path="/ticket/:ticketId" element={<TicketViewPage />} />
          <Route path="/agendar" element={<AgendarPage />} />
          <Route path="/agendar/embed" element={<AgendarEmbedPage />} />
          <Route path="/agendar/consultar" element={<AgendarConsultarPage />} />
          <Route path="/agendar/agendamento/:token" element={<AgendarAgendamentoPage />} />
          <Route path="/agendar/:slug" element={<AgendarAgendaPage />} />
          <Route path="/convite/:slug" element={<ConvitePage />} />
          <Route path="/c/:code" element={<ConviteCurtoPage />} />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>

      </Router>
    </ErrorBoundary>
  );
}
