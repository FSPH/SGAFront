import { describe, it, expect } from "vitest";
import { elapsedSince, formatElapsed, parseServerDate } from "./serverTime";

describe("parseServerDate", () => {
  it("trata datas sem fuso como UTC e respeita ISO com Z", () => {
    expect(parseServerDate("2026-01-01 10:00:00")).toBe(Date.parse("2026-01-01T10:00:00Z"));
    expect(parseServerDate("2026-01-01T10:00:00Z")).toBe(Date.parse("2026-01-01T10:00:00Z"));
  });
});

describe("elapsedSince", () => {
  const base = Date.parse("2026-01-01T10:00:00Z");
  it("calcula a duração usando o offset do servidor", () => {
    expect(elapsedSince("2026-01-01T10:00:00Z", base + 60_000)).toBe(60_000);
    // relógio local 5s adiantado em relação ao servidor
    expect(elapsedSince("2026-01-01T10:00:00Z", base + 65_000, 5_000)).toBe(60_000);
  });
  it("nunca retorna negativo e trata ausência/data inválida", () => {
    expect(elapsedSince("2026-01-01T10:00:00Z", base - 10_000)).toBe(0);
    expect(elapsedSince(null, base)).toBeNull();
    expect(elapsedSince("lixo", base)).toBeNull();
  });
});

describe("formatElapsed", () => {
  it("formata em s, min e h", () => {
    expect(formatElapsed(-5)).toBe("agora");
    expect(formatElapsed(2_000)).toBe("agora");
    expect(formatElapsed(12_000)).toBe("12s");
    expect(formatElapsed(5 * 60_000)).toBe("5 min");
    expect(formatElapsed(125 * 60_000)).toBe("2h 05min");
  });
});
