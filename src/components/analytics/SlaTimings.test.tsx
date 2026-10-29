import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import type { AnalyticsMeta, SlaOperatorsResponse, SlaResponse, SlaStepsResponse } from "@/shared/types";

const api = vi.hoisted(() => ({ getSla: vi.fn(), getSlaSteps: vi.fn(), getSlaOperators: vi.fn() }));
vi.mock("@/services/analyticsService", () => ({ analyticsService: api }));
// Recharts não renderiza em jsdom sem layout; o foco aqui são as tabelas.
vi.mock("recharts", () => {
  const Box = ({ children }: { children?: React.ReactNode }) => <div>{children}</div>;
  return { BarChart: Box, Bar: Box, LineChart: Box, Line: Box, XAxis: Box, YAxis: Box, CartesianGrid: Box, Tooltip: Box, ResponsiveContainer: Box };
});

import { SlaStepsSection } from "./SlaStepsSection";
import { SlaOperatorsSection } from "./SlaOperatorsSection";
import { SlaTab } from "./SlaTab";

const meta: AnalyticsMeta = {
  timezone: "America/Sao_Paulo",
  period: { from: "2026-10-19", to: "2026-10-19" },
  cohort: "emissao",
  source: "events",
  eventsSince: "2026-10-20T03:00:00.000Z",
  generatedAt: "2026-10-21T12:00:00.000Z",
  filtersApplied: {},
} as AnalyticsMeta;

const props = { params: { from: "2026-10-19", to: "2026-10-19" }, paramsKey: "k", valid: true };
const stat = (over = {}) => ({ count: 8, avg: 10, median: 9, p90: 15, lowSample: false, ...over });

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("SlaStepsSection", () => {
  it("lista etapas com badges 'Mais lenta' e 'Amostra baixa', notas e dados incompletos", async () => {
    const res: SlaStepsResponse = {
      meta,
      steps: [
        { workflowId: 4, workflowName: "Fluxo X", stepOrder: 1, stepName: "Triagem", samples: 9, avg: 5, median: 4, p90: 8, lowSample: false, slowest: false },
        { workflowId: 4, workflowName: "Fluxo X", stepOrder: 2, stepName: "Caixa", samples: 2, avg: 30, median: 30, p90: null, lowSample: true, slowest: true },
      ],
      incompleteTickets: 3,
      discarded: { negative: 1, outlier: 1 },
    };
    api.getSlaSteps.mockResolvedValue(res);
    render(<SlaStepsSection {...props} />);
    expect(await screen.findByText(/2\. Caixa/)).toBeInTheDocument();
    expect(screen.getByText("Mais lenta")).toBeInTheDocument();
    expect(screen.getByText("Amostra baixa")).toBeInTheDocument();
    expect(screen.getByRole("table", { name: /Espera por etapa do fluxo/ })).toBeInTheDocument();
    const note = screen.getByTestId("timing-notice");
    expect(note).toHaveTextContent(/apenas senhas com eventos registrados \(desde/);
    expect(note).toHaveTextContent("3 senha(s) com dados incompletos");
    expect(note).toHaveTextContent("2 duração(ões) descartada(s)");
    expect(api.getSlaSteps).toHaveBeenCalledWith(props.params, expect.any(AbortSignal));
  });

  it("vazio: mensagem amigável; erro: alerta", async () => {
    api.getSlaSteps.mockResolvedValueOnce({ meta, steps: [], incompleteTickets: 0, discarded: { negative: 0, outlier: 0 } });
    render(<SlaStepsSection {...props} />);
    expect(await screen.findByText(/Nenhuma senha com eventos completos/)).toBeInTheDocument();
    cleanup();
    api.getSlaSteps.mockRejectedValueOnce(new Error("Falha de rede"));
    render(<SlaStepsSection {...props} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Falha de rede");
  });
});

describe("SlaOperatorsSection", () => {
  it("mostra nome (texto puro), amostra baixa e a nota de que o filtro de operador não se aplica", async () => {
    const res: SlaOperatorsResponse = {
      meta,
      operators: [
        { operatorId: 1, name: "<b>Ana</b>", response: stat({ lowSample: true, p90: null }), service: stat({ avg: 40 }) },
        { operatorId: 2, name: "Operador #2", response: stat(), service: stat({ avg: 12 }) },
      ],
      incompleteTickets: 0,
      discarded: { negative: 0, outlier: 0 },
    };
    api.getSlaOperators.mockResolvedValue(res);
    const { container } = render(<SlaOperatorsSection {...props} />);
    expect(await screen.findByText("<b>Ana</b>")).toBeInTheDocument();
    expect(container.querySelector("b")).toBeNull(); // nada de HTML injetado
    expect(screen.getByText("Operador #2")).toBeInTheDocument();
    expect(screen.getAllByText("Amostra baixa")).toHaveLength(1);
    expect(screen.getByTestId("timing-notice")).toHaveTextContent("O filtro de operador não se aplica");
    expect(screen.getByRole("table", { name: /por operador/ })).toBeInTheDocument();
  });

  it("sem eventsSince usa a nota genérica; vazio mostra mensagem", async () => {
    api.getSlaOperators.mockResolvedValue({ meta: { ...meta, eventsSince: null }, operators: [], incompleteTickets: 2, discarded: { negative: 0, outlier: 0 } });
    render(<SlaOperatorsSection {...props} />);
    await waitFor(() => expect(screen.getByTestId("timing-notice")).toHaveTextContent("Entram apenas senhas com eventos registrados;"));
    expect(screen.getByText("Nenhum operador com amostras válidas.")).toBeInTheDocument();
  });

  it("filtros inválidos não consultam a API", () => {
    render(<SlaOperatorsSection {...props} valid={false} />);
    expect(api.getSlaOperators).not.toHaveBeenCalled();
  });
});

describe("SlaTab: coluna Cliente e seções novas", () => {
  const worst = (customerName?: string | null) => ({
    ticketId: 1, ticketNumber: "A001", serviceName: "Consulta", isPriority: false, createdAt: "2026-10-19T13:00:00.000Z",
    calledAt: "2026-10-19T13:40:00.000Z", waitMinutes: 40, targetMinutes: 10, excessMinutes: 30, ...(customerName === undefined ? {} : { customerName }),
  });
  const sla = (items: unknown[]): SlaResponse => ({
    meta,
    summary: { evaluated: 1, within: 0, breached: 1, withoutTarget: 0, withinPct: 0 },
    byService: [], byUnit: [], evolution: [], distribution: [],
    worst: { page: 1, pageSize: 10, total: items.length, items },
  } as SlaResponse);

  beforeEach(() => {
    api.getSlaSteps.mockResolvedValue({ meta, steps: [], incompleteTickets: 0, discarded: { negative: 0, outlier: 0 } });
    api.getSlaOperators.mockResolvedValue({ meta, operators: [], incompleteTickets: 0, discarded: { negative: 0, outlier: 0 } });
  });

  it("exibe o nome do cliente como texto e '—' quando vazio", async () => {
    api.getSla.mockResolvedValue(sla([worst("Maria <i>Souza</i>"), { ...worst(null), ticketId: 2, ticketNumber: "A002" }, { ...worst(), ticketId: 3, ticketNumber: "A003" }]));
    const { container } = render(<SlaTab {...props} />);
    expect(await screen.findByText("Maria <i>Souza</i>")).toBeInTheDocument();
    expect(container.querySelector("i")).toBeNull();
    expect(screen.getByRole("columnheader", { name: /Cliente/ })).toBeInTheDocument();
    const rows = screen.getAllByRole("row");
    const dashRows = rows.filter((r) => r.textContent?.includes("A002") || r.textContent?.includes("A003"));
    expect(dashRows).toHaveLength(2);
    for (const r of dashRows) expect(r).toHaveTextContent("—");
    await waitFor(() => expect(api.getSlaSteps).toHaveBeenCalled());
    expect(api.getSlaOperators).toHaveBeenCalled();
  });
});
