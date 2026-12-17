import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { RoomReport } from "@/services/liveService";
import { AtendimentosPorSala } from "./AtendimentosPorSala";
import { periodCaption } from "./periodCaption";

const rooms = vi.hoisted(() => vi.fn());
vi.mock("@/services/liveService", () => ({ liveService: { rooms } }));

const report: RoomReport = {
  period: "today",
  from: "2026-12-02T03:00:00.000Z",
  to: "2026-12-02T13:24:00.000Z",
  rows: [
    { roomId: 1, name: "Recepção 1", stage: "Recepção", attended: 31, avgServiceMin: 4, absent: 1, cancelled: 0, operators: ["Pedro Melo"] },
    { roomId: 2, name: "Consultório 1", stage: "Ambulatório", attended: 0, avgServiceMin: null, absent: 0, cancelled: 0, operators: [] },
  ],
  operatorRows: [
    { operatorId: 7, operatorName: "Pedro Melo", roomId: 1, roomName: "Recepção 1", stage: "Recepção", attended: 31, cancelled: 0, absent: 1, avgServiceMin: 4, avgCallToStartMin: 2 },
  ],
  total: { attended: 31, avgServiceMin: 4, absent: 1, cancelled: 0 },
};

beforeEach(() => rooms.mockResolvedValue(report));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("AtendimentosPorSala", () => {
  it("mostra colunas por sala com stats e 'Sem atendimento'", async () => {
    render(<AtendimentosPorSala unitId={2} />);
    const table = await screen.findByRole("table");
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Sala", "Etapa", "Realizados", "Tempo médio", "Ausentes", "Cancelados", "Operadores no período"]);
    const rows = within(table).getAllByRole("row");
    expect(rows[1]).toHaveTextContent("Recepção 1Recepção314 min10Pedro Melo");
    expect(rows[2]).toHaveTextContent("Consultório 1Ambulatório0–00Sem atendimento");
    expect(screen.getByText("Hoje, 02/12/2026, até agora (10:24)")).toBeInTheDocument();
    expect(rooms).toHaveBeenCalledWith(expect.objectContaining({ period: "today", unitId: 2 }));
  });

  it("trocar o período recarrega; personalizado (igual ao Histórico) só consulta após Aplicar", async () => {
    render(<AtendimentosPorSala />);
    await screen.findByRole("table");
    fireEvent.click(screen.getByRole("radio", { name: "Semana" }));
    await waitFor(() => expect(rooms).toHaveBeenLastCalledWith(expect.objectContaining({ period: "week" })));
    fireEvent.click(screen.getByRole("radio", { name: "Personalizado" }));
    const calls = rooms.mock.calls.length;
    fireEvent.change(screen.getByLabelText("Data inicial"), { target: { value: "2026-11-01" } });
    fireEvent.change(screen.getByLabelText("Data final"), { target: { value: "2026-11-03" } });
    expect(rooms.mock.calls.length).toBe(calls);
    fireEvent.click(screen.getByRole("button", { name: "Aplicar" }));
    await waitFor(() => expect(rooms).toHaveBeenLastCalledWith({ period: "custom", unitId: undefined, from: "2026-11-01", to: "2026-11-03" }));
    expect(screen.getByText("Período personalizado aplicado.")).toBeInTheDocument();
  });

  it("personalizado com horas ajustadas envia o instante (ISO) e valida o intervalo", async () => {
    render(<AtendimentosPorSala />);
    await screen.findByRole("table");
    fireEvent.click(screen.getByRole("radio", { name: "Personalizado" }));
    fireEvent.change(screen.getByLabelText("Data inicial"), { target: { value: "2026-11-01" } });
    fireEvent.change(screen.getByLabelText("Hora inicial"), { target: { value: "08:30" } });
    fireEvent.change(screen.getByLabelText("Data final"), { target: { value: "2026-11-01" } });
    fireEvent.change(screen.getByLabelText("Hora final"), { target: { value: "12:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar" }));
    await waitFor(() => expect(rooms).toHaveBeenLastCalledWith({ period: "custom", unitId: undefined, from: new Date("2026-11-01T08:30:00").toISOString(), to: new Date("2026-11-01T12:00:59").toISOString() }));
    const calls = rooms.mock.calls.length;
    fireEvent.change(screen.getByLabelText("Hora final"), { target: { value: "07:00" } });
    fireEvent.click(screen.getByRole("button", { name: "Aplicar" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("intervalo válido");
    expect(rooms.mock.calls.length).toBe(calls);
  });

  it("falha na consulta mostra aviso sem derrubar a tela", async () => {
    rooms.mockRejectedValueOnce(new Error("x"));
    render(<AtendimentosPorSala />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível carregar");
  });

  it("legendas dos períodos", () => {
    expect(periodCaption({ ...report, period: "custom", from: "2026-11-01T03:00:00Z", to: "2026-11-04T03:00:00Z" })).toBe("De 01/11/2026 até 04/11/2026 (00:00)");
    expect(periodCaption({ ...report, period: "month", from: "2026-12-01T03:00:00Z" })).toContain("Mês, de 01/12/2026");
  });
});
