import { describe, it, expect } from "vitest";
import { AnalyticsMetaSchema, SlaOperatorsResponseSchema, SlaStepsResponseSchema, SlaWorstItemSchema, StatSchema } from "@/shared/types";

// Formato real devolvido pelo backend (AnalyticsService.meta): discarded é objeto.
const backendMeta = {
  timezone: "America/Sao_Paulo",
  period: { from: "2026-10-01", to: "2026-10-07" },
  previousPeriod: null,
  cohort: "emissao",
  source: "mixed",
  eventsSince: "2026-10-20T03:00:00.000Z",
  generatedAt: "2026-10-21T12:00:00.000Z",
  filtersApplied: { unitId: 1 },
  discarded: { negative: 2, nullValues: 1 },
  excludedMultiStep: 3,
  truncated: true,
};

describe("contrato front/back: meta de analytics", () => {
  it("aceita o payload real do backend (discarded objeto e truncated)", () => {
    const r = AnalyticsMetaSchema.safeParse(backendMeta);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.discarded).toEqual({ negative: 2, nullValues: 1 });
      expect(r.data.truncated).toBe(true);
    }
  });

  it("rejeita discarded no formato antigo (número), evitando '[object Object]' silencioso", () => {
    expect(AnalyticsMetaSchema.safeParse({ ...backendMeta, discarded: 3 }).success).toBe(false);
  });

  it("meta mínima sem campos opcionais continua válida", () => {
    const { discarded, excludedMultiStep, truncated, ...min } = backendMeta;
    void discarded; void excludedMultiStep; void truncated;
    expect(AnalyticsMetaSchema.safeParse(min).success).toBe(true);
  });
});

describe("contrato front/back: /sla/steps e /sla/operators", () => {
  const meta = { timezone: "America/Sao_Paulo", period: { from: "2026-10-01", to: "2026-10-07" }, cohort: "emissao", source: "events", eventsSince: null, generatedAt: "2026-10-21T12:00:00.000Z", filtersApplied: {} };
  const discarded = { negative: 0, outlier: 1 };

  it("steps: aceita o payload do backend (workflowId null para etapa única)", () => {
    const body = {
      meta,
      steps: [{ workflowId: null, workflowName: "Etapa única", stepOrder: 1, stepName: "Etapa única", samples: 3, avg: 2.5, median: 2, p90: null, lowSample: true, slowest: false }],
      incompleteTickets: 2,
      discarded,
    };
    expect(SlaStepsResponseSchema.safeParse(body).success).toBe(true);
    expect(SlaStepsResponseSchema.safeParse({ ...body, steps: [{ ...body.steps[0], lowSample: undefined }] }).success).toBe(false);
  });

  it("operators: aceita Stat com nulos e rejeita contagem ausente", () => {
    const stat = { count: 0, avg: null, median: null, p90: null, lowSample: true };
    const body = { meta, operators: [{ operatorId: 7, name: "Operador #7", response: stat, service: stat }], incompleteTickets: 0, discarded };
    expect(SlaOperatorsResponseSchema.safeParse(body).success).toBe(true);
    expect(SlaOperatorsResponseSchema.safeParse({ ...body, operators: [{ ...body.operators[0], service: { ...stat, count: undefined } }] }).success).toBe(false);
    expect(StatSchema.safeParse(stat).success).toBe(true);
  });

  it("piores do /sla: customerName é opcional e anulável (CSV nunca o tem)", () => {
    const item = { ticketId: 1, ticketNumber: "A1", createdAt: "x", waitMinutes: 1, targetMinutes: 1, excessMinutes: 0 };
    expect(SlaWorstItemSchema.safeParse(item).success).toBe(true);
    expect(SlaWorstItemSchema.safeParse({ ...item, customerName: null }).success).toBe(true);
    expect(SlaWorstItemSchema.safeParse({ ...item, customerName: "Ana" }).success).toBe(true);
    expect(SlaWorstItemSchema.safeParse({ ...item, customerName: 5 }).success).toBe(false);
  });
});
