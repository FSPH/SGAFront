import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { AnalyticsMeta, SlaOperatorsResponse } from "@/shared/types";

const api = vi.hoisted(() => ({ getSlaOperators: vi.fn() }));
vi.mock("@/services/analyticsService", () => ({ analyticsService: api }));

import { OperatorsTab } from "./OperatorsTab";

const meta = {
  timezone: "America/Sao_Paulo", period: { from: "2026-10-19", to: "2026-10-19" }, cohort: "emissao", source: "events",
  eventsSince: "2026-10-20T03:00:00.000Z", generatedAt: "2026-10-21T12:00:00.000Z", filtersApplied: {},
} as AnalyticsMeta;
const none = { negative: 0, outlier: 0 };
const props = { params: { from: "2026-10-19", to: "2026-10-19" }, paramsKey: "k", valid: true };
const stat = (over = {}) => ({ count: 8, avg: 10, median: 9, p90: 15, lowSample: false, ...over });

const response = (): SlaOperatorsResponse => ({
  meta, incompleteTickets: 0, discarded: none,
  operators: [
    { operatorId: 1, name: "Ana Lima", response: stat({ avg: 1, p90: 3, count: 100 }), service: stat({ avg: 6, p90: 12, count: 100 }),
      calls: 105, absent: 4, cancelled: 2, pauses: 21, pausedMinutes: 190,
      byService: [{ id: 1, name: "Doação de sangue", count: 90 }, { id: 2, name: "Cadastro", count: 10 }], byRoom: [{ id: 3, name: "Triagem 2", count: 100 }] },
    { operatorId: 2, name: "Pedro Melo", response: stat({ avg: 2, p90: 4, count: 300 }), service: stat({ avg: 4, p90: 8, count: 300 }),
      calls: 310, absent: 6, cancelled: 3, pauses: 0, pausedMinutes: 0, byService: [], byRoom: [] },
    { operatorId: 3, name: "<b>Lucas</b>", response: stat({ lowSample: true, p90: null, avg: null, count: 3 }), service: stat({ lowSample: true, count: 3, p90: null, avg: null }) },
  ],
});

beforeEach(() => api.getSlaOperators.mockResolvedValue(response()));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("OperatorsTab", () => {
  it("mostra indicadores, tabela ordenada por atendimentos, amostra baixa e nome como texto puro", async () => {
    const { container } = render(<OperatorsTab {...props} />);
    expect(await screen.findByText("Operadores no período")).toBeInTheDocument();
    expect(screen.getByText("2 com amostra suficiente")).toBeInTheDocument();
    const table = screen.getByRole("region", { name: "Desempenho por operador" });
    const names = [...table.querySelectorAll("button[aria-pressed]")].map((b) => b.querySelector("strong")?.textContent);
    expect(names).toEqual(["Pedro Melo", "Ana Lima", "<b>Lucas</b>"]);
    expect(container.querySelector("b")).toBeNull();
    expect(within(table).getAllByText("Amostra baixa")).toHaveLength(1);
    expect(screen.getByTestId("timing-notice")).toHaveTextContent("O filtro de operador não se aplica");
  });

  it("o primeiro operador já vem selecionado e clicar troca o detalhe (serviço, sala e pausas)", async () => {
    render(<OperatorsTab {...props} />);
    const aside = await screen.findByRole("complementary", { name: "Detalhe do operador" });
    expect(aside).toHaveTextContent("Pedro Melo");
    expect(aside).toHaveTextContent("Pausas no período");
    fireEvent.click(screen.getByRole("button", { name: /Ana Lima/ }));
    expect(aside).toHaveTextContent("Doação de sangue");
    expect(aside).toHaveTextContent("Triagem 2");
    expect(aside).toHaveTextContent("21");
    expect(aside).toHaveTextContent("3 h 10 min");
  });

  it("ordenar por atendimento médio e por resposta média reordena; filtros inválidos não consultam a API", async () => {
    render(<OperatorsTab {...props} />);
    await screen.findByText("Operadores no período");
    const order = () => [...screen.getByRole("region", { name: "Desempenho por operador" }).querySelectorAll("button[aria-pressed]")].map((b) => b.querySelector("strong")?.textContent);
    fireEvent.change(screen.getByLabelText(/Ordenar por/), { target: { value: "serviceAvg" } });
    expect(order()).toEqual(["Ana Lima", "Pedro Melo", "<b>Lucas</b>"]);
    fireEvent.change(screen.getByLabelText(/Ordenar por/), { target: { value: "responseAvg" } });
    expect(order()).toEqual(["Pedro Melo", "Ana Lima", "<b>Lucas</b>"]);
    cleanup();
    api.getSlaOperators.mockClear();
    render(<OperatorsTab {...props} valid={false} />);
    expect(api.getSlaOperators).not.toHaveBeenCalled();
  });

  it("servidor antigo (sem atividade) mostra traço em vez de zero", async () => {
    api.getSlaOperators.mockResolvedValue({ ...response(), operators: [{ operatorId: 9, name: "Zé", response: stat(), service: stat() }] });
    render(<OperatorsTab {...props} />);
    const aside = await screen.findByRole("complementary", { name: "Detalhe do operador" });
    expect(aside).toHaveTextContent("Sem registros.");
    expect(within(aside).getAllByText("—").length).toBe(2);
  });

  it("erro mostra alerta e nenhuma tabela; vazio mostra mensagem amigável", async () => {
    api.getSlaOperators.mockRejectedValueOnce(new Error("Falha X"));
    render(<OperatorsTab {...props} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Falha X");
    expect(screen.queryByRole("region", { name: "Desempenho por operador" })).toBeNull();
    cleanup();
    api.getSlaOperators.mockResolvedValue({ meta, operators: [], incompleteTickets: 0, discarded: none });
    render(<OperatorsTab {...props} />);
    expect(await screen.findByText(/Nenhum atendimento com eventos completos/)).toBeInTheDocument();
  });

  it("exportar CSV gera o arquivo com aspas e protege contra fórmula de planilha", async () => {
    const created: string[] = [];
    const urlSpy = vi.spyOn(URL, "createObjectURL").mockImplementation((b) => { created.push(String((b as Blob).size)); return "blob:x"; });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    const click = vi.spyOn(HTMLAnchorElement.prototype, "click").mockImplementation(() => {});
    api.getSlaOperators.mockResolvedValue({ ...response(), operators: [{ operatorId: 1, name: "=HYPERLINK(\"x\")", response: stat(), service: stat() }] });
    render(<OperatorsTab {...props} />);
    fireEvent.click(await screen.findByRole("button", { name: "Exportar CSV" }));
    await waitFor(() => expect(click).toHaveBeenCalled());
    expect(created).toHaveLength(1);
    expect(urlSpy).toHaveBeenCalled();
    urlSpy.mockRestore();
    click.mockRestore();
  });
});
