import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";

vi.mock("@/components/layout/Navbar", () => ({ Navbar: () => <nav aria-label="menu" /> }));
const data = vi.hoisted(() => ({
  value: { units: [{ id: 1, name: "HEMOSE" }], services: [], rooms: [], settings: null, setSettings: vi.fn(), priorities: [], workflows: [], serverOffsetMs: 0, isConnected: true, refresh: vi.fn() },
}));
vi.mock("@/hooks/useAdminData", () => ({ useAdminData: () => data.value }));
vi.mock("@/components/analytics/AnalyticsPanel", () => ({ AnalyticsPanel: () => <p>painel-analytics</p> }));
vi.mock("@/components/admin/AdminSettings", () => ({ AdminSettings: () => <p>cad-config</p> }));
vi.mock("@/components/admin/AdminTickets", () => ({ AdminTickets: (p: { unitId?: number; serviceId?: number; search?: string; from?: string; to?: string }) => <p>historico unit={String(p.unitId)} service={String(p.serviceId)} q={p.search} range={p.from && p.to ? "sim" : "nao"}<span data-testid="periodo">{`${p.from ?? ""}|${p.to ?? ""}`}</span></p> }));
vi.mock("@/components/admin/AdminTicketFlow", () => ({ AdminTicketFlow: (p: { selectedUnit?: number; onTotal?: (n: number) => void; onUnitChange?: (id?: number) => void }) => <div><p>fluxo unit={String(p.selectedUnit)}</p><button onClick={() => p.onTotal?.(3)}>total</button><button onClick={() => p.onUnitChange?.(1)}>unidade-1</button></div> }));

import {
  AdminIndexRedirect, AdminFluxoPage, AdminHistoricoPage, AdminAnalyticsPage,
  AdminConfiguracoesPage,
} from "./AdminPages";

afterEach(() => { cleanup(); window.location.hash = ""; });

const at = (el: React.ReactElement) => render(<MemoryRouter><Routes><Route path="*" element={el} /></Routes></MemoryRouter>);

describe("telas de administração (antes abas de /admin)", () => {
  it.each([
    [AdminAnalyticsPage, "Analytics", "painel-analytics"],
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

  it("Histórico: filtros de unidade, serviço e busca; período abre em Hoje e o personalizado só vale ao aplicar", () => {
    data.value = { ...data.value, services: [{ id: 4, name: "Doação", unit_id: 1 }, { id: 5, name: "Outra", unit_id: 2 }] as never };
    at(<AdminHistoricoPage />);
    expect(screen.getByText("historico unit=undefined service=undefined q= range=sim")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Hoje" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.change(screen.getByLabelText("Unidade"), { target: { value: "1" } });
    expect(within(screen.getByLabelText("Serviço")).queryByRole("option", { name: "Outra" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Serviço"), { target: { value: "4" } });
    fireEvent.change(screen.getByLabelText("Buscar por senha, usuário ou serviço"), { target: { value: "maria" } });
    expect(screen.getByText("historico unit=1 service=4 q=maria range=sim")).toBeInTheDocument();

    // Personalizado ainda não aplicado segue no período anterior (nunca busca sem filtro de data).
    const hoje = screen.getByTestId("periodo").textContent;
    fireEvent.click(screen.getByRole("button", { name: "Personalizado" }));
    expect(screen.getByTestId("periodo").textContent).toBe(hoje);
    expect(screen.getByText(/Até lá, a lista segue no período anterior/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Data inicial"), { target: { value: "2026-12-01" } });
    fireEvent.change(screen.getByLabelText("Data final"), { target: { value: "2026-12-02" } });
    expect(screen.getByTestId("periodo").textContent).toBe(hoje);
    fireEvent.click(screen.getByRole("button", { name: "Aplicar" }));
    expect(screen.getByTestId("periodo").textContent).toBe(`${new Date(2026, 11, 1, 0, 0, 0).toISOString()}|${new Date(2026, 11, 2, 23, 59, 59).toISOString()}`);
    expect(screen.getByText("Período personalizado aplicado.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "7 dias" }));
    expect(screen.getByText(/range=sim/)).toBeInTheDocument();
    data.value = { ...data.value, services: [] };
  });

  it("Histórico: presets iguais aos do Analytics (Hoje, 7 dias, 30 dias, Este mês) + Semestre e Personalizado", () => {
    at(<AdminHistoricoPage />);
    const group = screen.getByRole("group", { name: "Período" });
    expect(within(group).getAllByRole("button").map((b) => b.textContent)).toEqual(["Hoje", "7 dias", "30 dias", "Este mês", "Semestre", "Personalizado"]);
  });

  it("Histórico: período invertido avisa, não busca e mantém o último período válido", () => {
    at(<AdminHistoricoPage />);
    fireEvent.click(screen.getByRole("button", { name: "Personalizado" }));
    fireEvent.change(screen.getByLabelText("Data inicial"), { target: { value: "2026-12-01" } });
    fireEvent.change(screen.getByLabelText("Data final"), { target: { value: "2026-12-02" } });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar" }));
    const valido = screen.getByTestId("periodo").textContent;

    // Fim antes do início (dias diferentes).
    fireEvent.change(screen.getByLabelText("Data inicial"), { target: { value: "2026-12-05" } });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar" }));
    expect(screen.getByRole("alert")).toHaveTextContent(/Informe um intervalo válido/);
    expect(screen.queryByText("Período personalizado aplicado.")).not.toBeInTheDocument();
    expect(screen.getByTestId("periodo").textContent).toBe(valido);

    // Mesmo dia, hora final menor que a inicial.
    fireEvent.change(screen.getByLabelText("Data inicial"), { target: { value: "2026-12-02" } });
    fireEvent.change(screen.getByLabelText("Hora inicial"), { target: { value: "10:00" } });
    fireEvent.change(screen.getByLabelText("Hora final"), { target: { value: "09:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar" }));
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByTestId("periodo").textContent).toBe(valido);

    // Corrigido: aplica e some o aviso.
    fireEvent.change(screen.getByLabelText("Hora final"), { target: { value: "11:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
    expect(screen.getByTestId("periodo").textContent).toBe(`${new Date(2026, 11, 2, 10, 0, 0).toISOString()}|${new Date(2026, 11, 2, 11, 0, 59).toISOString()}`);
  });

  it("Histórico: período invertido como primeira tentativa não cai em 'buscar tudo'", () => {
    at(<AdminHistoricoPage />);
    const hoje = screen.getByTestId("periodo").textContent;
    fireEvent.click(screen.getByRole("button", { name: "Personalizado" }));
    fireEvent.change(screen.getByLabelText("Data inicial"), { target: { value: "2026-12-03" } });
    fireEvent.change(screen.getByLabelText("Data final"), { target: { value: "2026-12-02" } });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar" }));
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByText(/range=sim/)).toBeInTheDocument();
    expect(screen.getByTestId("periodo").textContent).toBe(hoje);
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
