import { describe, it, expect } from "vitest";
import { HISTORY_PERIODS, customRange, periodRange } from "./historyPeriod";
import { presetRange, toISODate } from "./periodPresets";

const NOW = new Date(2026, 11, 2, 13, 0, 0);

/** Dias locais (AAAA-MM-DD) cobertos pela janela [from, to] do histórico. */
const days = (r: { from: string; to: string }) => ({ from: toISODate(new Date(r.from)), to: toISODate(new Date(r.to)) });

describe("HISTORY_PERIODS", () => {
  it("usa os rótulos dos presets do Analytics, mais Semestre", () => {
    expect(HISTORY_PERIODS).toEqual([
      { key: "today", label: "Hoje" },
      { key: "7d", label: "7 dias" },
      { key: "30d", label: "30 dias" },
      { key: "month", label: "Este mês" },
      { key: "semester", label: "Semestre" },
      { key: "custom", label: "Personalizado" },
    ]);
  });
});

describe("periodRange", () => {
  it("hoje começa à meia-noite local e termina agora", () => {
    const r = periodRange("today", NOW);
    expect(new Date(r.from)).toEqual(new Date(2026, 11, 2, 0, 0, 0, 0));
    expect(r.to).toBe(NOW.toISOString());
  });

  it("7 dias, 30 dias e Este mês começam à meia-noite do primeiro dia do preset e terminam agora", () => {
    expect(new Date(periodRange("7d", NOW).from)).toEqual(new Date(2026, 10, 26, 0, 0, 0));
    expect(new Date(periodRange("30d", NOW).from)).toEqual(new Date(2026, 10, 3, 0, 0, 0));
    expect(new Date(periodRange("month", NOW).from)).toEqual(new Date(2026, 11, 1, 0, 0, 0));
    expect(periodRange("7d", NOW).to).toBe(NOW.toISOString());
  });

  it("semestre (extensão do histórico) volta 6 meses a partir de agora", () => {
    expect(new Date(periodRange("semester", NOW).from)).toEqual(new Date(2026, 5, 2, 13, 0, 0));
  });

  // Mesma janela de dias que o Analytics, inclusive em virada de mês (31, fevereiro, ano bissexto, virada de ano).
  const cases: [string, Date][] = [
    ["meio do mês", NOW],
    ["dia 31", new Date(2026, 9, 31, 8, 30)],
    ["1º de março (fevereiro de 28 dias)", new Date(2026, 2, 1, 23, 59)],
    ["5 de março em ano bissexto", new Date(2028, 2, 5, 0, 1)],
    ["31 de março (30 dias volta para fevereiro)", new Date(2026, 2, 31, 12, 0)],
    ["2 de janeiro (volta ao ano anterior)", new Date(2027, 0, 2, 9, 0)],
  ];
  it.each(cases)("Histórico e Analytics cobrem os mesmos dias: %s", (_n, now) => {
    for (const p of ["today", "7d", "30d", "month"] as const) {
      expect(days(periodRange(p, now)), p).toEqual(presetRange(p, now));
    }
  });
});

// Valores absolutos: o it.each acima compara periodRange com presetRange (que periodRange usa por dentro), então
// sozinho não pegaria um erro de calendário comum aos dois.
describe("periodRange — datas absolutas em virada de ano e ano bissexto", () => {
  const startDay = (p: Parameters<typeof periodRange>[0], now: Date) => toISODate(new Date(periodRange(p, now).from));

  it("virada de ano: 1º/jan e 2/jan voltam ao ano anterior; Este mês começa em 1º/jan", () => {
    const jan1 = new Date(2026, 0, 1, 8, 0);
    expect(startDay("today", jan1)).toBe("2026-01-01");
    expect(startDay("7d", jan1)).toBe("2025-12-26");
    expect(startDay("30d", jan1)).toBe("2025-12-03");
    expect(startDay("month", jan1)).toBe("2026-01-01");
    const jan2 = new Date(2027, 0, 2, 9, 0);
    expect(startDay("7d", jan2)).toBe("2026-12-27");
    expect(startDay("30d", jan2)).toBe("2026-12-04");
  });

  it("ano bissexto conta o 29/fev; ano comum não", () => {
    // 2028 é bissexto
    expect(startDay("7d", new Date(2028, 2, 5, 0, 1))).toBe("2028-02-28");
    expect(startDay("30d", new Date(2028, 2, 5, 0, 1))).toBe("2028-02-05");
    expect(startDay("7d", new Date(2028, 2, 1, 12, 0))).toBe("2028-02-24");
    expect(startDay("today", new Date(2028, 1, 29, 12, 0))).toBe("2028-02-29");
    expect(startDay("month", new Date(2028, 1, 29, 12, 0))).toBe("2028-02-01");
    // 2026 é comum
    expect(startDay("7d", new Date(2026, 2, 5, 0, 1))).toBe("2026-02-27");
    expect(startDay("30d", new Date(2026, 2, 5, 0, 1))).toBe("2026-02-04");
  });

  it("semestre cruza a virada de ano", () => {
    const now = new Date(2027, 0, 15, 13, 0);
    expect(new Date(periodRange("semester", now).from)).toEqual(new Date(2026, 6, 15, 13, 0));
    expect(periodRange("semester", now).to).toBe(now.toISOString());
  });

  it("semestre em dia que não existe no mês de destino usa o último dia dele (não rola para março)", () => {
    expect(new Date(periodRange("semester", new Date(2026, 7, 31, 10, 15)).from)).toEqual(new Date(2026, 1, 28, 10, 15));
    expect(new Date(periodRange("semester", new Date(2028, 7, 31, 10, 15)).from)).toEqual(new Date(2028, 1, 29, 10, 15));
    expect(new Date(periodRange("semester", new Date(2026, 11, 31, 23, 59, 59)).from)).toEqual(new Date(2026, 5, 30, 23, 59, 59));
  });

  it("semestre sem estouro de mês mantém o dia (15/08 -> 15/02)", () => {
    expect(new Date(periodRange("semester", new Date(2026, 7, 15, 9, 0)).from)).toEqual(new Date(2026, 1, 15, 9, 0));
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
    expect(customRange("2026-12-03", "", "2026-12-02", "")).toBeNull();
    expect(customRange("2026-12-02", "10:00", "2026-12-02", "09:00")).toBeNull();
    expect(customRange("x", "", "y", "")).toBeNull();
  });
});
