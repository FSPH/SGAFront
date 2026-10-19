import { describe, it, expect } from "vitest";
import { validateTargets, type OverrideRow } from "./targetsLogic";

const row = (o: Partial<OverrideRow> = {}): OverrideRow => ({ serviceId: 1, unitId: null, priority: null, waitMinutes: 15, ...o });

describe("validateTargets", () => {
  it("aceita metas válidas e padrão nulo", () => {
    expect(validateTargets(null, [row()])).toEqual([]);
    expect(validateTargets(30, [])).toEqual([]);
  });
  it("rejeita fora de 1..1440 e não inteiro", () => {
    expect(validateTargets(0, [])).toHaveLength(1);
    expect(validateTargets(1441, [])).toHaveLength(1);
    expect(validateTargets(null, [row({ waitMinutes: 2.5 })])).toHaveLength(1);
    expect(validateTargets(null, [row({ waitMinutes: null })])).toHaveLength(1);
  });
  it("rejeita escopo duplicado", () => {
    expect(validateTargets(null, [row(), row()])[0]).toMatch(/duplica/);
  });
  it("limita a 200 overrides", () => {
    const rows = Array.from({ length: 201 }, (_, i) => row({ serviceId: i + 1 }));
    expect(validateTargets(null, rows).some((e) => e.includes("200"))).toBe(true);
  });
});
