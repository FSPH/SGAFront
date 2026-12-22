import { describe, expect, it } from "vitest";
import { totaisPorGrupo } from "./estoqueTotais";

const it_ = (tipoSanguineo: string, quantidade: number) => ({ tipoSanguineo, quantidade });

describe("totaisPorGrupo", () => {
  it("soma Rh+ e Rh- em A, B, AB e O, sempre nessa ordem (grupo sem bolsas aparece com 0)", () => {
    const r = totaisPorGrupo([it_("O-", 10), it_("A+", 40), it_("O+", 100), it_("A-", 6), it_("AB+", 3)]);
    expect(r.map((x) => x.grupo)).toEqual(["A", "B", "AB", "O"]);
    expect(r[0]).toEqual({ grupo: "A", positivo: 40, negativo: 6, total: 46 });
    expect(r[1]).toEqual({ grupo: "B", positivo: 0, negativo: 0, total: 0 });
    expect(r[2]).toEqual({ grupo: "AB", positivo: 3, negativo: 0, total: 3 });
    expect(r[3]).toEqual({ grupo: "O", positivo: 100, negativo: 10, total: 110 });
  });

  it("a soma dos grupos bate com a soma dos tipos; quantidade inválida conta 0; tipo desconhecido vira Outros", () => {
    const itens = [it_("A+", 5), it_("B-", 2), it_("??", 4), it_("O+", Number.NaN)];
    const r = totaisPorGrupo(itens);
    expect(r.reduce((s, x) => s + x.total, 0)).toBe(11);
    expect(r.at(-1)).toMatchObject({ grupo: "?", total: 4 });
  });

  it("lista vazia: os quatro grupos zerados, sem Outros", () => {
    expect(totaisPorGrupo([]).map((x) => [x.grupo, x.total])).toEqual([["A", 0], ["B", 0], ["AB", 0], ["O", 0]]);
  });
});
