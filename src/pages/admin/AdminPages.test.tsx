import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";

vi.mock("@/components/layout/Navbar", () => ({ Navbar: () => <nav aria-label="menu" /> }));
const data = vi.hoisted(() => ({
  value: { units: [{ id: 1, name: "HEMOSE" }], services: [], rooms: [], settings: null, setSettings: vi.fn(), priorities: [], workflows: [], serverOffsetMs: 0, isConnected: true, refresh: vi.fn() },
}));
vi.mock("@/hooks/useAdminData", () => ({ useAdminData: () => data.value }));
vi.mock("@/components/analytics/AnalyticsPanel", () => ({ AnalyticsPanel: () => <p>painel-analytics</p> }));
vi.mock("@/components/admin/AdminUnits", () => ({ AdminUnits: () => <p>cad-unidades</p> }));
vi.mock("@/components/admin/AdminServices", () => ({ AdminServices: () => <p>cad-servicos</p> }));
vi.mock("@/components/admin/AdminRooms", () => ({ AdminRooms: () => <p>cad-salas</p> }));
vi.mock("@/components/admin/AdminSettings", () => ({ AdminSettings: () => <p>cad-config</p> }));
vi.mock("@/components/admin/AdminPriorities", () => ({ AdminPriorities: () => <p>cad-prioridades</p> }));
vi.mock("@/components/admin/AdminTickets", () => ({ AdminTickets: (p: { unitId?: number }) => <p>historico unit={String(p.unitId)}</p> }));
vi.mock("@/components/admin/AdminTicketFlow", () => ({ AdminTicketFlow: (p: { selectedUnit?: number; onTotal?: (n: number) => void; onUnitChange?: (id?: number) => void }) => <div><p>fluxo unit={String(p.selectedUnit)}</p><button onClick={() => p.onTotal?.(3)}>total</button><button onClick={() => p.onUnitChange?.(1)}>unidade-1</button></div> }));
vi.mock("@/components/admin/AdminDisplayPanels", () => ({ default: () => <p>cad-paineis</p> }));
vi.mock("@/components/admin/AdminWorkflows", () => ({ default: () => <p>cad-fluxos</p> }));
vi.mock("@/pages/AdminTotems", () => ({ default: () => <p>cad-totens</p> }));

import {
  AdminIndexRedirect, AdminFluxoPage, AdminHistoricoPage, AdminAnalyticsPage, AdminUnidadesPage, AdminServicosPage, AdminFluxosPage,
  AdminSalasPage, AdminPrioridadesPage, AdminTotensPage, AdminPaineisPage, AdminConfiguracoesPage,
} from "./AdminPages";

afterEach(() => { cleanup(); window.location.hash = ""; });

const at = (el: React.ReactElement) => render(<MemoryRouter><Routes><Route path="*" element={el} /></Routes></MemoryRouter>);

describe("telas de administração (antes abas de /admin)", () => {
  it.each([
    [AdminAnalyticsPage, "Analytics", "painel-analytics"],
    [AdminUnidadesPage, "Unidades", "cad-unidades"],
    [AdminServicosPage, "Serviços", "cad-servicos"],
    [AdminFluxosPage, "Fluxos de atendimento", "cad-fluxos"],
    [AdminSalasPage, "Salas e guichês", "cad-salas"],
    [AdminPrioridadesPage, "Prioridades", "cad-prioridades"],
    [AdminTotensPage, "Totens", "cad-totens"],
    [AdminPaineisPage, "Painéis de TV", "cad-paineis"],
    [AdminConfiguracoesPage, "Configurações", "cad-config"],
  ])("cada tela tem o título do protótipo e o seu conteúdo", (Page, title, content) => {
    at(<Page />);
    expect(screen.getByRole("heading", { level: 1, name: title })).toBeInTheDocument();
    expect(screen.getByText(content)).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "menu" })).toBeInTheDocument();
  });

  it("Fluxo de senhas abre na primeira unidade, mostra o selo de total e troca de unidade", () => {
    data.value = { ...data.value, units: [{ id: 7, name: "HEMOSE" }, { id: 8, name: "Lagarto" }] };
    at(<AdminFluxoPage />);
    expect(screen.getByText("fluxo unit=7")).toBeInTheDocument();
    expect(screen.queryByText(/senhas ativas/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByText("total"));
    expect(screen.getByText("3 senhas ativas")).toBeInTheDocument();
    fireEvent.click(screen.getByText("unidade-1"));
    expect(screen.getByText("fluxo unit=1")).toBeInTheDocument();
    data.value = { ...data.value, units: [{ id: 1, name: "HEMOSE" }] };
  });

  it("Histórico filtra pela unidade escolhida e tem período", () => {
    at(<AdminHistoricoPage />);
    fireEvent.change(screen.getByLabelText("Unidade"), { target: { value: "1" } });
    expect(screen.getByText("historico unit=1")).toBeInTheDocument();
    expect(screen.getByLabelText("Data inicial")).toBeInTheDocument();
  });

  it("/admin leva para a tela da antiga aba pedida, ou para o Analytics", () => {
    const go = (hash: string) => {
      window.location.hash = hash;
      return render(
        <MemoryRouter initialEntries={["/admin"]}>
          <Routes>
            <Route path="/admin" element={<AdminIndexRedirect />} />
            <Route path="/admin/configuracoes" element={<p>destino-config</p>} />
            <Route path="/admin/analytics" element={<p>destino-analytics</p>} />
          </Routes>
        </MemoryRouter>,
      );
    };
    go("#/admin?tab=settings");
    expect(screen.getByText("destino-config")).toBeInTheDocument();
    cleanup();
    go("#/admin");
    expect(screen.getByText("destino-analytics")).toBeInTheDocument();
  });
});
