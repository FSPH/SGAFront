import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import type { LiveDashboard } from "@/services/liveService";

vi.mock("@/components/layout/Navbar", () => ({ Navbar: () => <nav aria-label="menu" /> }));
const get = vi.hoisted(() => vi.fn());
vi.mock("@/services/liveService", () => ({ liveService: { get } }));
const getUnits = vi.hoisted(() => vi.fn());
vi.mock("@/services/adminService", () => ({ adminService: { getUnits } }));
vi.mock("@/utils/storage", () => ({ readKey: vi.fn(() => ["/admin"]) }));

import QuickAccess from "./QuickAccess";

const live: LiveDashboard = {
  generatedAt: "2026-10-19T13:24:00.000Z",
  kpis: { waiting: 12, waitingPriority: 3, inService: 7, calledNow: 2, avgWaitMin: 8, targetMin: 15, maxWait: { minutes: 34, ticketNumber: "DS-012", serviceName: "Triagem", aboveTarget: true }, finished: 148, finishedPct: 96, absent: 6, absentLastHour: 2 },
  stages: [{ serviceId: 1, name: "Triagem clínica", waiting: 6, inService: 3, avgWaitMin: 13, maxWaitMin: 34, roomsOpen: 3, roomsTotal: 3, level: "acima" }],
  rooms: [
    { id: 1, name: "Triagem 1", state: "at", line: "Joana · DS-015" },
    { id: 2, name: "Triagem 3", state: "pausa", line: "Em pausa há 12 min" },
    { id: 3, name: "Consultório 1", state: "fech", line: "Sem operador" },
  ],
  alerts: [{ kind: "crit", title: "2 senhas acima da meta de espera", text: "DS-012 (34 min)", target: "fila" }],
  rhythm: { emitted: 167, finished: 148, withinTargetPct: 91, series: [{ at: "2026-10-19T10:00:00Z", emitted: 10, finished: 4 }, { at: "2026-10-19T11:00:00Z", emitted: 167, finished: 148 }] },
};

const renderPage = () => render(<MemoryRouter><QuickAccess /></MemoryRouter>);

beforeEach(() => { get.mockResolvedValue(live); getUnits.mockResolvedValue([{ id: 2, name: "HEMOSE" }]); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("Painel (QuickAccess)", () => {
  it("mostra KPIs, fila, alertas, salas e ritmo com os dados do backend", async () => {
    renderPage();
    expect(await screen.findByLabelText("Indicadores agora")).toBeInTheDocument();
    expect(screen.getByText("3 prioritários")).toBeInTheDocument();
    expect(screen.getByText("DS-012 · Triagem")).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Fila agora, por etapa" })).toHaveTextContent("Triagem clínica");
    expect(within(screen.getByLabelText("Atenção agora")).getByText("2 senhas acima da meta de espera")).toBeInTheDocument();
    expect(screen.getByText("1 abertas · 0 livres · 1 em pausa")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "91% das senhas chamadas dentro da meta" })).toBeInTheDocument();
    expect(screen.getByText(/atualizado às/)).toBeInTheDocument();
  });

  it("atalhos respeitam a permissão do usuário", async () => {
    renderPage();
    await screen.findByLabelText("Indicadores agora");
    const links = within(screen.getByRole("navigation", { name: "Acessos rápidos" })).getAllByRole("link");
    expect(links.map((l) => l.getAttribute("href"))).toContain("/admin");
  });

  it("trocar a unidade recarrega com o unitId; vazio volta para todas", async () => {
    renderPage();
    await screen.findByLabelText("Indicadores agora");
    fireEvent.change(screen.getByLabelText("Unidade"), { target: { value: "2" } });
    await waitFor(() => expect(get).toHaveBeenLastCalledWith(2));
    fireEvent.change(screen.getByLabelText("Unidade"), { target: { value: "" } });
    await waitFor(() => expect(get).toHaveBeenLastCalledWith(undefined));
  });

  it("falha ao carregar mostra aviso e não quebra", async () => {
    get.mockRejectedValue(new Error("offline"));
    renderPage();
    expect(await screen.findByText(/Não foi possível atualizar agora/)).toBeInTheDocument();
  });

  it("estados vazios: sem alertas, sem etapas, sem salas e sem espera", async () => {
    get.mockResolvedValue({
      ...live,
      kpis: { ...live.kpis, maxWait: null, finishedPct: null, targetMin: null },
      stages: [], rooms: [], alerts: [],
      rhythm: { emitted: 0, finished: 0, withinTargetPct: null, series: [] },
    });
    renderPage();
    expect(await screen.findByText("Nada fora do normal agora.")).toBeInTheDocument();
    expect(screen.getByText("Nenhuma etapa com movimento hoje.")).toBeInTheDocument();
    expect(screen.getByText("Nenhuma sala cadastrada.")).toBeInTheDocument();
    expect(screen.getByText("ninguém aguardando")).toBeInTheDocument();
    expect(screen.getByText("sem meta definida")).toBeInTheDocument();
    expect(screen.getByRole("img", { name: "Sem senhas avaliadas contra a meta" })).toBeInTheDocument();
  });
});
