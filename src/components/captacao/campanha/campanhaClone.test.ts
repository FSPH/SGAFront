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
  it("metas e situações são copiadas sem os ids da campanha de origem", () => {
    const f = cloneToForm(makeCampanha());
    expect(f.customGoals.metas[0]).toMatchObject({ id: null, nome: "Tipo sanguíneo" });
    expect(f.customGoals.metas[0].opcoes.map((o) => [o.id, o.nome, o.meta])).toEqual([[null, "O-", "40"], [null, "A+", "60"], [null, "B+", ""]]);
    expect(f.customGoals.situacoes[0]).toMatchObject({ id: null, nome: "Primeira doação", meta: "50" });
  });
  it("trunca o nome no limite", () => {
    expect(cloneName("x".repeat(200))).toHaveLength(150);
  });
});
