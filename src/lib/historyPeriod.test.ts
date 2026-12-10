import { describe, it, expect } from "vitest";
import { customRange, periodRange } from "./historyPeriod";

const NOW = new Date(2026, 11, 2, 13, 0, 0);

describe("periodRange", () => {
  it("hoje começa à meia-noite local e termina agora", () => {
    const r = periodRange("hoje", NOW);
    expect(new Date(r.from)).toEqual(new Date(2026, 11, 2, 0, 0, 0, 0));
    expect(r.to).toBe(NOW.toISOString());
  });
  it("semana, mês e semestre voltam 7 dias, 1 mês e 6 meses", () => {
    expect(new Date(periodRange("semana", NOW).from)).toEqual(new Date(2026, 11, 2 - 7, 13, 0, 0));
    expect(new Date(periodRange("mes", NOW).from)).toEqual(new Date(2026, 10, 2, 13, 0, 0));
    expect(new Date(periodRange("semestre", NOW).from)).toEqual(new Date(2026, 5, 2, 13, 0, 0));
  });
});

describe("customRange", () => {
  it("monta ISO com data e hora; hora vazia vira o dia inteiro", () => {
    const r = customRange("2026-12-01", "07:00", "2026-12-02", "13:00");
    expect(new Date(r!.from)).toEqual(new Date(2026, 11, 1, 7, 0, 0));
    expect(new Date(r!.to)).toEqual(new Date(2026, 11, 2, 13, 0, 59));
    const full = customRange("2026-12-01", "", "2026-12-01", "");
    expect(new Date(full!.from)).toEqual(new Date(2026, 11, 1, 0, 0, 0));
    expect(new Date(full!.to)).toEqual(new Date(2026, 11, 1, 23, 59, 59));
  });
  it("incompleto ou invertido não vale", () => {
    expect(customRange("", "", "2026-12-02", "")).toBeNull();
    expect(customRange("2026-12-02", "10:00", "2026-12-02", "09:00")).toBeNull();
    expect(customRange("x", "", "y", "")).toBeNull();
  });
});
