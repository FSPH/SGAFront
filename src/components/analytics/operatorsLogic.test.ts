import { describe, it, expect } from "vitest";
import { initialsOf, operatorTotals, sortOperators } from "./operatorsLogic";
import type { SlaOperator } from "@/shared/types";

const stat = (count: number, avg: number | null, p90: number | null = null, lowSample = false) => ({ count, avg, median: avg, p90, lowSample });
const op = (id: number, name: string, service: ReturnType<typeof stat>, response: ReturnType<typeof stat>): SlaOperator => ({ operatorId: id, name, service, response });

const list = [
  op(1, "Ana Lima", stat(100, 6, 12), stat(100, 1, 3)),
  op(2, "Pedro Melo", stat(300, 4, 8), stat(300, 2, 4)),
  op(3, "Lucas Freitas", stat(10, null, null, true), stat(10, null, null, true)),
];

describe("operatorsLogic", () => {
  it("iniciais: primeira e última palavra; nome vazio vira ?", () => {
    expect(initialsOf("Ana Lima")).toBe("AL");
    expect(initialsOf("maria das graças souza")).toBe("MS");
    expect(initialsOf("Roque")).toBe("R");
    expect(initialsOf("   ")).toBe("?");
  });

  it("ordena por atendimentos, atendimento médio e resposta média sem mutar a lista; sem dado vai por último", () => {
    const copy = [...list];
    expect(sortOperators(list, "count").map((o) => o.operatorId)).toEqual([2, 1, 3]);
    expect(sortOperators(list, "serviceAvg").map((o) => o.operatorId)).toEqual([1, 2, 3]);
    expect(sortOperators(list, "responseAvg").map((o) => o.operatorId)).toEqual([2, 1, 3]);
    expect(list).toEqual(copy);
  });

  it("empate desempata pelo nome e dois sem dado também", () => {
    const tie = [op(1, "Bia", stat(5, 3), stat(5, 1)), op(2, "Ana", stat(5, 3), stat(5, 1)), op(3, "Zed", stat(0, null, null, true), stat(0, null, null, true)), op(4, "Cris", stat(0, null, null, true), stat(0, null, null, true))];
    expect(sortOperators(tie, "serviceAvg").map((o) => o.name)).toEqual(["Ana", "Bia", "Cris", "Zed"]);
  });

  it("totais: ponderados pelo volume, P90 máximo e contagem com amostra suficiente", () => {
    const t = operatorTotals(list);
    expect(t).toMatchObject({ operators: 3, withSample: 2, avgPerOperator: 137 });
    expect(t.serviceAvg).toBeCloseTo((6 * 100 + 4 * 300) / 400);
    expect(t.responseAvg).toBeCloseTo((1 * 100 + 2 * 300) / 400);
    expect(t.serviceP90).toBe(12);
  });

  it("sem operadores nada é inventado", () => {
    expect(operatorTotals([])).toEqual({ operators: 0, withSample: 0, avgPerOperator: 0, serviceAvg: null, serviceP90: null, responseAvg: null });
  });
});
