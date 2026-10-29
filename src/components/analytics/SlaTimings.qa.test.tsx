import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { AnalyticsMeta, SlaOperatorsResponse, SlaStepsResponse } from "@/shared/types";

const api = vi.hoisted(() => ({ getSla: vi.fn(), getSlaSteps: vi.fn(), getSlaOperators: vi.fn() }));
vi.mock("@/services/analyticsService", () => ({ analyticsService: api }));

import { SlaStepsSection } from "./SlaStepsSection";
import { SlaOperatorsSection } from "./SlaOperatorsSection";
import { TimingNotice } from "./TimingNotice";

const meta = {
  timezone: "America/Sao_Paulo", period: { from: "2026-10-19", to: "2026-10-19" }, cohort: "emissao", source: "events",
  eventsSince: null, generatedAt: "2026-10-21T12:00:00.000Z", filtersApplied: {},
} as unknown as AnalyticsMeta;
const props = { params: { from: "2026-10-19", to: "2026-10-19" }, paramsKey: "k", valid: true };
const none = { negative: 0, outlier: 0 };
const stat = (over = {}) => ({ count: 8, avg: 10, median: 9, p90: 15, lowSample: false, ...over });

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

const rowsOf = (table: HTMLElement) => within(table).getAllByRole("row").slice(1);

describe("TimingNotice", () => {
  it("dados limpos: só a nota de método (sem incompletos/descartes/extra)", () => {
    render(<TimingNotice meta={meta} incompleteTickets={0} discarded={none} />);
    expect(screen.getByTestId("timing-notice").querySelectorAll("p")).toHaveLength(1);
  });

  it("soma negativos + outliers e inclui o extra", () => {
    render(<TimingNotice meta={meta} incompleteTickets={1} discarded={{ negative: 2, outlier: 3 }} extra="Nota X" />);
    const n = screen.getByTestId("timing-notice");
    expect(n).toHaveTextContent("5 duração(ões) descartada(s)");
    expect(n).toHaveTextContent("1 senha(s) com dados incompletos");
    expect(n).toHaveTextContent("Nota X");
    expect(n.querySelectorAll("p")).toHaveLength(4);
  });

  it("sem props opcionais não quebra", () => {
    render(<TimingNotice />);
    expect(screen.getByTestId("timing-notice")).toHaveTextContent("Entram apenas senhas com eventos registrados;");
  });
});

describe("SlaStepsSection: valores renderizados", () => {
  const res = (steps: SlaStepsResponse["steps"], incompleteTickets = 0): SlaStepsResponse => ({ meta, steps, incompleteTickets, discarded: none });

  it("células mostram os valores exatos e '—' para P90 nulo; ordem da API é preservada", async () => {
    api.getSlaSteps.mockResolvedValue(res([
      { workflowId: null, workflowName: "Etapa única", stepOrder: 1, stepName: "Etapa única", samples: 2, avg: 7, median: 7, p90: null, lowSample: true, slowest: false },
      { workflowId: 4, workflowName: "Fluxo X", stepOrder: 1, stepName: "Triagem", samples: 12, avg: 5, median: 4, p90: 90, lowSample: false, slowest: true },
    ]));
    render(<SlaStepsSection {...props} />);
    const table = await screen.findByRole("table", { name: /Espera por etapa/ });
    const [r1, r2] = rowsOf(table);
    expect(r1).toHaveTextContent("Etapa única");
    expect(r1).toHaveTextContent("7,0 min");
    expect(r1).toHaveTextContent("—");
    expect(r1).toHaveTextContent("Amostra baixa");
    expect(r1).not.toHaveTextContent("Mais lenta");
    expect(r2).toHaveTextContent("Fluxo X");
    expect(r2).toHaveTextContent("1. Triagem");
    expect(r2).toHaveTextContent("12");
    expect(r2).toHaveTextContent("5,0 min");
    expect(r2).toHaveTextContent("1 h 30 min");
    expect(r2).toHaveTextContent("Mais lenta");
    expect(r2).not.toHaveTextContent("Amostra baixa");
  });

  it("sem etapas válidas mas com tickets incompletos: não mostra 'vazio', mostra a nota e a tabela vazia", async () => {
    api.getSlaSteps.mockResolvedValue(res([], 4));
    render(<SlaStepsSection {...props} />);
    expect(await screen.findByText("Nenhuma etapa com amostras válidas.")).toBeInTheDocument();
    expect(screen.queryByText(/Nenhuma senha com eventos completos/)).toBeNull();
    expect(screen.getByTestId("timing-notice")).toHaveTextContent("4 senha(s) com dados incompletos");
  });

  it("filtros inválidos não consultam a API", () => {
    render(<SlaStepsSection {...props} valid={false} />);
    expect(api.getSlaSteps).not.toHaveBeenCalled();
  });
});

describe("SlaOperatorsSection: valores e ordem", () => {
  it("renderiza na ordem da API com médias, P90 nulo como '—' e contagens", async () => {
    const r: SlaOperatorsResponse = {
      meta, incompleteTickets: 0, discarded: none,
      operators: [
        { operatorId: 8, name: "Ana", response: stat({ avg: 1.5, count: 3, lowSample: true, p90: null }), service: stat({ avg: 40, count: 6, p90: 55 }) },
        { operatorId: 7, name: "Operador #7", response: stat({ avg: 2, count: 9 }), service: stat({ avg: 10, count: 9, p90: 12 }) },
      ],
    };
    api.getSlaOperators.mockResolvedValue(r);
    render(<SlaOperatorsSection {...props} />);
    const table = await screen.findByRole("table", { name: /por operador/ });
    const [a, b] = rowsOf(table);
    expect(a).toHaveTextContent("Ana");
    expect(a).toHaveTextContent("40,0 min");
    expect(a).toHaveTextContent("55,0 min");
    expect(a).toHaveTextContent("1,5 min");
    expect(a).toHaveTextContent("—"); // resp. P90 nulo
    expect(a).toHaveTextContent("Amostra baixa");
    expect(b).toHaveTextContent("Operador #7");
    expect(b).toHaveTextContent("10,0 min");
    expect(b).not.toHaveTextContent("Amostra baixa");
  });

  it("erro da API mostra alerta e nenhuma tabela", async () => {
    api.getSlaOperators.mockRejectedValue(new Error("Falha X"));
    render(<SlaOperatorsSection {...props} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Falha X");
    expect(screen.queryByRole("table")).toBeNull();
  });

  it("vazio sem incompletos: mensagem amigável e sem tabela", async () => {
    api.getSlaOperators.mockResolvedValue({ meta, operators: [], incompleteTickets: 0, discarded: none });
    render(<SlaOperatorsSection {...props} />);
    expect(await screen.findByText(/Nenhum atendimento com eventos completos/)).toBeInTheDocument();
    expect(screen.queryByRole("table")).toBeNull();
  });
});
