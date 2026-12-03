import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/services/adminService", () => ({
  adminService: { getTicketTimeline: vi.fn() },
}));

import { adminService } from "@/services/adminService";
import { TicketDetailsAside } from "./TicketDetailsAside";
import type { Ticket, TicketTimelineDTO } from "@/shared/types";

const getTimeline = vi.mocked(adminService.getTicketTimeline);

const ticket = {
  id: 7, ticket_number: "A001", service_id: 1, unit_id: 1, is_priority: 0, priority_type: null, status: "finished",
  called_at: "2026-01-01T10:10:00Z", started_at: "2026-01-01T10:12:00Z", paused_at: null, finished_at: "2026-01-01T10:30:00Z",
  room_id: null, operator_id: null, notes: null, rating: null, created_at: "2026-01-01T10:00:00Z", updated_at: "2026-01-01T10:30:00Z",
  service_name: "Coleta", unit_name: "Unidade X", room_name: "Sala 1", customer_name: "Fulano Secreto",
} as Ticket;

const summary = {
  source: "events" as const, started_by: { id: 1, name: "Ana" }, finished_by: null, total_wait_min: 12, total_service_min: 65,
  total_paused_min: 3, total_elapsed_min: 80, recalls: 1, transfers: 0, steps: 1, incomplete: false,
};

const timeline = (p: Partial<TicketTimelineDTO> = {}): TicketTimelineDTO => ({
  ticket_id: 7, summary, steps: [], events: [], ...p,
});

const open = () => render(<TicketDetailsAside ticket={ticket} onClose={() => {}} />);

beforeEach(() => getTimeline.mockReset());
afterEach(cleanup);

describe("TicketDetailsAside - rastreabilidade", () => {
  it("mostra loading e depois resumo, etapas e eventos em pt-BR com '+X min'", async () => {
    getTimeline.mockResolvedValue(timeline({
      steps: [{ step: 1, step_name: "Triagem", entered_at: null, called_at: null, started_at: null, ended_at: null, start_operator: { id: 1, name: "Ana" }, end_operator: null, room_name: "Sala 1", wait_min: 12, response_min: 2, paused_min: 3, gross_service_min: 68, net_service_min: 65, recalls: 1, anomalous: true }],
      events: [
        { id: 1, event_type: "created", occurred_at: "2026-01-01T10:00:00Z", step: null, step_name: null, room_id: null, room_name: null, operator: null, from_status: null, to_status: null, reason: null, elapsed_since_prev_min: null },
        { id: 2, event_type: "recalled", occurred_at: "2026-01-01T10:12:00Z", step: 1, step_name: "Triagem", room_id: 1, room_name: "Sala 1", operator: { id: 1, name: "Ana" }, from_status: null, to_status: null, reason: "não atendeu", elapsed_since_prev_min: 12 },
      ],
    }));
    open();
    expect(screen.getByText("Carregando histórico da senha...")).toBeInTheDocument();
    expect(await screen.findByText("Rechamada")).toBeInTheDocument();
    expect(getTimeline).toHaveBeenCalledWith(7);
    expect(screen.getByText("Senha emitida")).toBeInTheDocument();
    expect(screen.getByText("+12 min")).toBeInTheDocument();
    expect(screen.getByText("Motivo: não atendeu")).toBeInTheDocument();
    expect(screen.getAllByText("1h 05min")).toHaveLength(2);
    expect(screen.getByText("anômala")).toBeInTheDocument();
    expect(screen.queryByText("estimado")).not.toBeInTheDocument();
  });

  it("o nome do usuário aparece nos dados da senha, mas nunca dentro da rastreabilidade", async () => {
    getTimeline.mockResolvedValue(timeline());
    open();
    await screen.findByText("Resumo");
    expect(screen.getByText("Fulano Secreto")).toBeInTheDocument();
    const trace = document.querySelector("section[aria-labelledby=ticket-timeline-title]") as HTMLElement;
    expect(trace.textContent).not.toMatch(/Fulano Secreto/);
  });

  it("mostra os dados da senha (unidade, serviço, sala, tipo e horários) e recolhe pelo botão", async () => {
    getTimeline.mockResolvedValue(timeline());
    const onClose = vi.fn();
    render(<TicketDetailsAside ticket={{ ...ticket, notes: "obs importante" } as Ticket} onClose={onClose} />);
    expect(screen.getByRole("complementary", { name: "Detalhes do atendimento" })).toBeInTheDocument();
    expect(screen.getByText("Unidade X")).toBeInTheDocument();
    expect(screen.getByText("Coleta")).toBeInTheDocument();
    expect(screen.getByText("Sala 1")).toBeInTheDocument();
    expect(screen.getByText("Normal")).toBeInTheDocument();
    expect(screen.getByText("Concluído")).toBeInTheDocument();
    expect(screen.getByText("obs importante")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Recolher painel" }));
    expect(onClose).toHaveBeenCalled();
    await screen.findByText("Resumo");
  });

  it("legacy (sem eventos): sintetiza marcos com selo 'estimado'", async () => {
    getTimeline.mockResolvedValue(timeline({ summary: { ...summary, source: "legacy", started_by: null, steps: 0 } }));
    open();
    expect(await screen.findByText("Chamada")).toBeInTheDocument();
    expect(screen.getByText("Senha emitida")).toBeInTheDocument();
    expect(screen.getByText("Atendimento iniciado")).toBeInTheDocument();
    expect(screen.getByText("Finalizada")).toBeInTheDocument();
    expect(screen.getAllByText("estimado").length).toBeGreaterThan(0);
  });

  it("erro: alerta local, dados básicos do ticket seguem visíveis, e 'Tentar novamente' recarrega", async () => {
    getTimeline.mockRejectedValueOnce(new Error("boom"));
    open();
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar o histórico");
    expect(screen.getByText("Unidade X")).toBeInTheDocument();
    expect(screen.getByText("A001")).toBeInTheDocument();

    getTimeline.mockResolvedValueOnce(timeline());
    fireEvent.click(screen.getByRole("button", { name: /Tentar novamente/ }));
    await waitFor(() => expect(screen.queryByRole("alert")).not.toBeInTheDocument());
    expect(getTimeline).toHaveBeenCalledTimes(2);
  });

  it("vazio: sem eventos nem datas, mostra mensagem amigável", async () => {
    getTimeline.mockResolvedValue(timeline());
    render(<TicketDetailsAside ticket={{ ...ticket, called_at: null, started_at: null, finished_at: null, created_at: "" } as Ticket} onClose={() => {}} />);
    expect(await screen.findByText("Nenhum evento registrado para esta senha.")).toBeInTheDocument();
  });
});
