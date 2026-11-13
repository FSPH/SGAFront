import { describe, it, expect } from "vitest";
import { arrivalNotice, formatMinutes } from "./arrivalTiming";

const slot = "2026-11-03T12:30:00.000Z";
const at = (iso: string) => new Date(iso);

describe("arrivalTiming", () => {
  it("formata minutos", () => {
    expect(formatMinutes(45)).toBe("45 min");
    expect(formatMinutes(90)).toBe("1h30");
    expect(formatMinutes(125)).toBe("2h05");
    expect(formatMinutes(120)).toBe("2h");
  });

  it("dentro da tolerância (até 60 min) não avisa, nos dois sentidos", () => {
    expect(arrivalNotice(slot, at("2026-11-03T12:30:00Z"))).toBeNull();
    expect(arrivalNotice(slot, at("2026-11-03T11:30:00Z"))).toBeNull();
    expect(arrivalNotice(slot, at("2026-11-03T13:30:00Z"))).toBeNull();
  });

  it("antes e depois da tolerância avisa com o tempo", () => {
    expect(arrivalNotice(slot, at("2026-11-03T11:00:00Z"))).toEqual({ kind: "early", text: "Chegou 1h30 antes do horário" });
    expect(arrivalNotice(slot, at("2026-11-03T13:31:00Z"))).toEqual({ kind: "late", text: "Chegou 1h01 depois do horário" });
  });

  it("data inválida não avisa", () => {
    expect(arrivalNotice("lixo", at("2026-11-03T11:00:00Z"))).toBeNull();
  });
});
