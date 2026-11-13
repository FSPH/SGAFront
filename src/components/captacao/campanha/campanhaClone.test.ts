import { describe, expect, it } from "vitest";
import { cloneName, cloneToForm } from "./campanhaClone";
import { makeCampanha } from "./testFixtures";

describe("campanhaClone", () => {
  it("renomeia, gera slug/código e limpa datas", () => {
    const f = cloneToForm(makeCampanha());
    expect(f.name).toBe("Cópia de Mutirão de Verão");
    expect(f.slug).toBe("copia-de-mutirao-de-verao");
    expect(f.campaignCode).toBe("COPIA-DE-MUTIRAO-DE" /* limite do código: 20 */);
    expect([f.startsOn, f.endsOn, f.bookingOpensAt, f.bookingClosesAt]).toEqual(["", "", "", ""]);
    expect(f.goalDonors).toBe("300");
    expect(f.unitId).toBe("1");
    expect([f.internalNotes, f.budgetPlanned, f.budgetActual]).toEqual(["", "", ""]);
  });
  it("trunca o nome no limite", () => {
    expect(cloneName("x".repeat(200))).toHaveLength(150);
  });
});
