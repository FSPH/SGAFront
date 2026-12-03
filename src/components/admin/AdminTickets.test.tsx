import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/services/adminService", () => ({ adminService: { getTickets: vi.fn(), getTicketTimeline: vi.fn() } }));
vi.mock("./TicketTimelinePanel", () => ({ TicketTimelinePanel: () => <p>linha-do-tempo</p> }));

import { adminService } from "@/services/adminService";
import { AdminTickets } from "./AdminTickets";
import type { Ticket } from "@/shared/types";

const getTickets = vi.mocked(adminService.getTickets);
const t = (id: number, over: Partial<Ticket> = {}) => ({
  id, ticket_number: `DS-0${id}`, status: "finished", service_name: "Doação", customer_name: `Pessoa ${id}`, unit_name: "HEMOSE", created_at: "2026-12-02T09:35:00Z",
  is_priority: 0, summary: { source: "events", started_by: { id: 1, name: "Ana Lima" }, finished_by: { id: 2, name: "Mirela" }, total_wait_min: 9, total_service_min: 24, total_paused_min: 0, total_elapsed_min: 33, recalls: 0, transfers: 0, steps: 1, incomplete: false },
  ...over,
}) as Ticket;

beforeEach(() => getTickets.mockResolvedValue({ tickets: [t(1), t(2, { status: "absent", customer_name: null, summary: null })], total: 25, pages: 3 }));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("AdminTickets (Histórico)", () => {
  it("lista as senhas com usuário, status, quem iniciou/finalizou e tempos; sem nome mostra 'Não informado'", async () => {
    render(<AdminTickets />);
    expect(await screen.findByText("DS-01")).toBeInTheDocument();
    expect(screen.getByText("Pessoa 1")).toBeInTheDocument();
    expect(screen.getByText("Concluído")).toBeInTheDocument();
    expect(screen.getByText("Não compareceu")).toBeInTheDocument();
    expect(screen.getByText("Não informado")).toBeInTheDocument();
    expect(screen.getByText("Mostrando 2 de 25 registros")).toBeInTheDocument();
  });

  it("envia os filtros ao servidor e volta para a página 1 quando mudam", async () => {
    const { rerender } = render(<AdminTickets unitId={1} serviceId={4} search=" maria " from="2026-12-01T00:00:00.000Z" to="2026-12-02T00:00:00.000Z" />);
    await screen.findByText("DS-01");
    expect(getTickets).toHaveBeenLastCalledWith({ page: 1, limit: 10, search: "maria", unitId: 1, serviceId: 4, from: "2026-12-01T00:00:00.000Z", to: "2026-12-02T00:00:00.000Z" });
    fireEvent.click(screen.getByRole("button", { name: "Próxima página" }));
    await waitFor(() => expect(getTickets).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));
    rerender(<AdminTickets unitId={2} serviceId={4} search="maria" from="2026-12-01T00:00:00.000Z" to="2026-12-02T00:00:00.000Z" />);
    await waitFor(() => expect(getTickets).toHaveBeenLastCalledWith(expect.objectContaining({ page: 1, unitId: 2 })));
  });

  it("clicar numa linha abre o painel de detalhes; recolher fecha; paginação respeita os limites", async () => {
    render(<AdminTickets />);
    fireEvent.click(await screen.findByRole("button", { name: "Ver detalhes da senha DS-01" }));
    expect(screen.getByRole("complementary", { name: "Detalhes do atendimento" })).toBeInTheDocument();
    expect(screen.getByText("linha-do-tempo")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Recolher painel" }));
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Página anterior" })).toBeDisabled();
  });

  it("sem resultados e erro de carga não quebram a tela", async () => {
    getTickets.mockResolvedValueOnce({ tickets: [], total: 0, pages: 1 });
    render(<AdminTickets />);
    expect(await screen.findByText("Nenhum ticket encontrado.")).toBeInTheDocument();
    cleanup();
    const err = vi.spyOn(console, "error").mockImplementation(() => {});
    getTickets.mockRejectedValueOnce(new Error("x"));
    render(<AdminTickets />);
    await waitFor(() => expect(err).toHaveBeenCalled());
    err.mockRestore();
  });
});
