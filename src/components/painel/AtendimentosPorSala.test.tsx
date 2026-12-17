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
  it("mostra colunas por operador com sala e stats, 'Sem atendimento' e totais", async () => {
    render(<AtendimentosPorSala unitId={2} />);
    const table = await screen.findByRole("table");
    expect(within(table).getAllByRole("columnheader").map((h) => h.textContent)).toEqual(["Operador", "Sala", "Etapa", "Realizados", "Cancelados", "Tempo médio atend.", "Tempo médio p/ chamar"]);
    const rows = within(table).getAllByRole("row");
    // Pedro Melo na Recepção 1 com stats
    expect(rows[1]).toHaveTextContent("Pedro MeloRecepção 1Recepção3104 min2 min");
    // Consultório sem operadores → "Sem atendimento"
    expect(rows[2]).toHaveTextContent("Sem atendimentoConsultório 1Ambulatório");
    // rodapé com totais
    expect(rows[3]).toHaveTextContent("1 operador");
    expect(screen.getByText("Hoje, 02/12/2026, até agora (10:24)")).toBeInTheDocument();
    expect(rooms).toHaveBeenCalledWith({ period: "today", unitId: 2, from: expect.any(String), to: expect.any(String) });
  });

  it("trocar o período recarrega; personalizado exige Aplicar antes de buscar", async () => {
    render(<AtendimentosPorSala />);
    await screen.findByRole("table");
    fireEvent.click(screen.getByRole("radio", { name: "Semana" }));
    await waitFor(() => expect(rooms).toHaveBeenLastCalledWith(expect.objectContaining({ period: "week" })));
    fireEvent.click(screen.getByRole("radio", { name: "Personalizado" }));
    // sem Aplicar, não deve disparar nova busca
    const callsBefore = rooms.mock.calls.length;
    fireEvent.change(screen.getByLabelText("De"), { target: { value: "2026-11-01" } });
    fireEvent.change(screen.getByLabelText("Até"), { target: { value: "2026-11-03" } });
    expect(rooms.mock.calls.length).toBe(callsBefore);
    // ao clicar Aplicar, dispara busca
    fireEvent.click(screen.getByRole("button", { name: "Aplicar" }));
    await waitFor(() => expect(rooms).toHaveBeenLastCalledWith(expect.objectContaining({ period: "custom", unitId: undefined, from: expect.any(String), to: expect.any(String) })));
    expect(screen.getByText("Período personalizado aplicado.")).toBeInTheDocument();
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
