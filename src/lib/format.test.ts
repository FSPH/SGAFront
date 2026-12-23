import { describe, it, expect } from "vitest";
import { formatNumber, formatPercent, formatMinutes, formatVariation, formatKpiValue, formatDateISO, EMPTY } from "./format";

const nbsp = (s: string) => s.split(String.fromCharCode(160)).join(" ");

describe("format pt-BR", () => {
  it("usa vírgula decimal e ponto de milhar", () => {
    expect(formatNumber(1234.5, 1)).toBe("1.234,5");
  });
  it("nulo/NaN nunca vira 0", () => {
    expect(formatNumber(null)).toBe(EMPTY);
    expect(formatPercent(undefined)).toBe(EMPTY);
    expect(formatMinutes(NaN)).toBe(EMPTY);
    expect(formatKpiValue(null, "min")).toBe(EMPTY);
  });
  it("zero legítimo é exibido", () => {
    expect(formatNumber(0)).toBe("0");
  });
  it("percentual", () => expect(nbsp(formatPercent(87.54))).toBe("87,5%"));
  it("minutos", () => {
    expect(formatMinutes(0.5)).toBe("30 s");
    expect(formatMinutes(12.5)).toBe("12,5 min");
    expect(formatMinutes(65)).toBe("1 h 05 min");
    expect(formatMinutes(119.9)).toBe("2 h 00 min");
  });
  it("variação com sinal e p.p. para taxas", () => {
    expect(formatVariation(12.34, "min")).toBe("+12,3%");
    expect(formatVariation(-4, "count")).toBe("-4,0%");
    expect(formatVariation(2, "pct")).toBe("+2,0 p.p.");
    expect(formatVariation(null, "pct")).toBe(EMPTY);
  });
  it("data ISO", () => {
    expect(formatDateISO("2026-10-19")).toBe("19/10/2026");
    expect(formatDateISO("")).toBe(EMPTY);
  });
});

import { formatBucketLabel } from "./format";
describe("formatBucketLabel (QA F08)", () => {
  it("converte dia e mês ISO para o padrão brasileiro e preserva outros textos", () => {
    expect(formatBucketLabel("2026-11-24")).toBe("24/11/2026");
    expect(formatBucketLabel("2026-11")).toBe("11/2026");
    expect(formatBucketLabel("Semana 3")).toBe("Semana 3");
  });
});
