import { describe, it, expect, vi, beforeEach } from "vitest";

const apiClient = vi.hoisted(() => vi.fn());
vi.mock("@/lib/apiClient", () => ({ apiClient, API_FALLBACK: "http://localhost:3001" }));

import { analyticsService } from "./analyticsService";

const meta = { timezone: "America/Sao_Paulo", period: { from: "2026-10-19", to: "2026-10-19" }, cohort: "emissao", source: "events", eventsSince: null, generatedAt: "x", filtersApplied: {} };
const f = { from: "2026-10-19", to: "2026-10-19", unitId: 2 };

beforeEach(() => vi.clearAllMocks());

describe("analyticsService: sla/steps e sla/operators", () => {
  it("getSlaSteps chama o endpoint com os mesmos filtros e valida o contrato", async () => {
    apiClient.mockResolvedValue({ meta, steps: [], incompleteTickets: 0, discarded: { negative: 0, outlier: 0 } });
    const r = await analyticsService.getSlaSteps(f);
    expect(apiClient.mock.calls[0][0]).toBe("/api/analytics/sla/steps?from=2026-10-19&to=2026-10-19&unitId=2");
    expect(r.steps).toEqual([]);
  });

  it("getSlaOperators chama o endpoint e rejeita resposta fora do contrato", async () => {
    apiClient.mockResolvedValue({ meta, operators: [], incompleteTickets: 0, discarded: { negative: 0, outlier: 0 } });
    await analyticsService.getSlaOperators(f);
    expect(apiClient.mock.calls[0][0]).toBe("/api/analytics/sla/operators?from=2026-10-19&to=2026-10-19&unitId=2");
    vi.spyOn(console, "error").mockImplementation(() => {});
    apiClient.mockResolvedValue({ operators: "x" });
    await expect(analyticsService.getSlaOperators(f)).rejects.toThrow(/formato esperado/);
  });
});
