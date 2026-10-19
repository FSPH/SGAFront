import { describe, it, expect } from "vitest";
import { AnalyticsMetaSchema } from "@/shared/types";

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
