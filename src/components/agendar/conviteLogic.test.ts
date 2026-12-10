import { describe, it, expect } from "vitest";
import { formatInviteAges, formatInviteDeadline, formatInvitePeriod, initialsOf } from "./conviteLogic";

describe("conviteLogic", () => {
  it("período: mesmo mês, meses/anos diferentes, dia único e inválido", () => {
    expect(formatInvitePeriod("2026-12-01", "2026-12-12")).toBe("01 a 12/12/2026");
    expect(formatInvitePeriod("2026-11-20", "2026-12-12")).toBe("20/11/2026 a 12/12/2026");
    expect(formatInvitePeriod("2026-12-20", "2027-01-05")).toBe("20/12/2026 a 05/01/2027");
    expect(formatInvitePeriod("2026-12-05", "2026-12-05")).toBe("05/12/2026");
    expect(formatInvitePeriod("x", "2026-12-05")).toBe("—");
  });
  it("prazo em Brasília; null/inválido => null", () => {
    expect(formatInviteDeadline("2026-12-11T21:00:00.000Z")).toBe("11/12 às 18:00");
    expect(formatInviteDeadline(null)).toBeNull();
    expect(formatInviteDeadline("lixo")).toBeNull();
  });
  it("idade", () => {
    expect(formatInviteAges({ min: 16, max: 69, acceptsMinors: true })).toBe("De 16 a 69 anos");
    expect(formatInviteAges({ min: 18, max: null, acceptsMinors: false })).toBe("A partir de 18 anos");
    expect(formatInviteAges(null)).toBe("Sem limite de idade");
  });
  it("iniciais", () => {
    expect(initialsOf("Igreja Central")).toBe("IC");
    expect(initialsOf("Paróquia")).toBe("PA");
    expect(initialsOf("Associação dos Amigos do Bairro")).toBe("AB");
    expect(initialsOf("  ")).toBe("?");
  });
});
