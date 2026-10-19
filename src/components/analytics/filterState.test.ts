import { describe, it, expect } from "vitest";
import {
  presetRange, defaultFilters, validateFilters, activeChips, removeChip, clearFilters, toApiParams,
} from "./filterState";
import { buildAnalyticsQuery } from "@/services/analyticsService";

const NOW = new Date(2026, 9, 19, 15, 0, 0); // 19/10/2026 local

describe("presetRange", () => {
  it("hoje/ontem", () => {
    expect(presetRange("today", NOW)).toEqual({ from: "2026-10-19", to: "2026-10-19" });
    expect(presetRange("yesterday", NOW)).toEqual({ from: "2026-10-18", to: "2026-10-18" });
  });
  it("7d e 30d são inclusivos", () => {
    expect(presetRange("7d", NOW)).toEqual({ from: "2026-10-13", to: "2026-10-19" });
    expect(presetRange("30d", NOW)).toEqual({ from: "2026-09-20", to: "2026-10-19" });
  });
  it("mês", () => expect(presetRange("month", NOW)).toEqual({ from: "2026-10-01", to: "2026-10-19" }));
});

describe("validateFilters", () => {
  it("válido por padrão", () => expect(validateFilters(defaultFilters(NOW))).toEqual([]));
  it("from > to", () => {
    expect(validateFilters({ ...defaultFilters(NOW), from: "2026-10-20", to: "2026-10-19" })).toHaveLength(1);
  });
  it("janela > 366 dias", () => {
    expect(validateFilters({ ...defaultFilters(NOW), from: "2025-01-01", to: "2026-10-19" })[0]).toMatch(/366/);
  });
  it("faixa de horário que cruza meia-noite é rejeitada", () => {
    expect(validateFilters({ ...defaultFilters(NOW), hourFrom: 22, hourTo: 2 })[0]).toMatch(/meia-noite/);
  });
  it("faixa incompleta é rejeitada", () => {
    expect(validateFilters({ ...defaultFilters(NOW), hourFrom: 8 })).toHaveLength(1);
  });
});

describe("chips e limpar", () => {
  const f = {
    ...defaultFilters(NOW), unitId: 2, serviceId: 5, priority: "priority" as const,
    status: ["finished", "absent"], hourFrom: 8, hourTo: 17, compare: "previous" as const,
  };
  it("gera um chip por filtro ativo, usando nomes", () => {
    const chips = activeChips(f, { units: [{ id: 2, name: "Central" }], services: [{ id: 5, name: "Consulta" }] });
    expect(chips.map((c) => c.key)).toEqual(["unit", "service", "priority", "status", "hours", "compare"]);
    expect(chips[0].label).toBe("Unidade: Central");
    expect(chips[3].label).toBe("Status: Concluído, Não compareceu");
  });
  it("sem filtros ativos não há chips", () => expect(activeChips(defaultFilters(NOW))).toEqual([]));
  it("remover chip afeta só aquele filtro", () => {
    const r = removeChip(f, "hours");
    expect(r.hourFrom).toBeUndefined();
    expect(r.unitId).toBe(2);
  });
  it("limpar mantém o período", () => {
    const c = clearFilters(f);
    expect(activeChips(c)).toEqual([]);
    expect(c.from).toBe(f.from);
    expect(c.to).toBe(f.to);
  });
});

describe("buildAnalyticsQuery", () => {
  it("omite padrões e inclui filtros ativos", () => {
    expect(buildAnalyticsQuery(toApiParams(defaultFilters(NOW)))).toBe("from=2026-10-13&to=2026-10-19");
    const q = new URLSearchParams(buildAnalyticsQuery(toApiParams({
      ...defaultFilters(NOW), unitId: 2, priority: "normal", status: ["finished", "absent"], hourFrom: 8, hourTo: 17, compare: "previous",
    }), { granularity: "day" }));
    expect(q.get("unitId")).toBe("2");
    expect(q.get("priority")).toBe("normal");
    expect(q.get("status")).toBe("finished,absent");
    expect(q.get("hourFrom")).toBe("8");
    expect(q.get("hourTo")).toBe("17");
    expect(q.get("compare")).toBe("previous");
    expect(q.get("granularity")).toBe("day");
  });
});
