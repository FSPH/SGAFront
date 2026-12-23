import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";

vi.mock("@/utils/routePermissions", () => ({ canManageInternalNotifications: vi.fn() }));
vi.mock("@/components/layout/AppShell", () => ({
  AppShell: ({ title, subtitle, children }: { title: string; subtitle?: string; children: React.ReactNode }) => (
    <div><h1>{title}</h1><p>{subtitle}</p>{children}</div>
  ),
}));
vi.mock("@/components/admin/notificacoes/NotificacoesInternas", () => ({
  NotificacoesInternas: () => <div data-testid="notificacoes-internas" />,
}));

import { canManageInternalNotifications } from "@/utils/routePermissions";
import AdminNotificacoesPage from "./AdminNotificacoes";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const renderPage = () =>
  render(
    <MemoryRouter initialEntries={["/admin/notificacoes"]}>
      <Routes>
        <Route path="/admin/notificacoes" element={<AdminNotificacoesPage />} />
        <Route path="/403" element={<p>Acesso negado</p>} />
      </Routes>
    </MemoryRouter>,
  );

describe("AdminNotificacoesPage", () => {
  it("sem a permissão vai para /403 e não monta a tela", () => {
    vi.mocked(canManageInternalNotifications).mockReturnValue(false);
    renderPage();
    expect(screen.getByText("Acesso negado")).toBeInTheDocument();
    expect(screen.queryByTestId("notificacoes-internas")).toBeNull();
  });

  it("com a permissão mostra o subtítulo que cita a convocação de doadores", () => {
    vi.mocked(canManageInternalNotifications).mockReturnValue(true);
    renderPage();
    expect(screen.getByText("Avisos de estoque sanguíneo crítico à equipe e convocação de doadores por WhatsApp.")).toBeInTheDocument();
    expect(screen.getByTestId("notificacoes-internas")).toBeInTheDocument();
  });
});
