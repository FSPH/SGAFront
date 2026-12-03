import type { SlaOperator } from "@/shared/types";

export type OperatorSort = "count" | "serviceAvg" | "responseAvg";

export const OPERATOR_SORTS: [OperatorSort, string][] = [
  ["count", "Atendimentos"],
  ["serviceAvg", "Atendimento médio"],
  ["responseAvg", "Resposta média"],
];

/** Iniciais (primeira e última palavra) do nome do operador. */
export function initialsOf(name: string): string {
  const words = name.split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  return (words[0][0] + (words.length > 1 ? words[words.length - 1][0] : "")).toUpperCase();
}

/** Ordena sem alterar a lista: atendimentos (mais primeiro) ou médias (mais lenta primeiro; sem dado por último). */
export function sortOperators(list: SlaOperator[], by: OperatorSort): SlaOperator[] {
  const value = (o: SlaOperator): number | null =>
    by === "count" ? o.service.count : by === "serviceAvg" ? o.service.avg : o.response.avg;
  return [...list].sort((a, b) => {
    const x = value(a);
    const y = value(b);
    if (x === null && y === null) return a.name.localeCompare(b.name, "pt-BR");
    if (x === null) return 1;
    if (y === null) return -1;
    return y - x || a.name.localeCompare(b.name, "pt-BR");
  });
}

export interface OperatorTotals {
  operators: number;
  withSample: number;
  avgPerOperator: number;
  /** Médias ponderadas pelo número de atendimentos/chamadas de cada operador; null sem amostras. */
  serviceAvg: number | null;
  serviceP90: number | null;
  responseAvg: number | null;
}

const weighted = (items: { n: number; v: number | null }[]): number | null => {
  const valid = items.filter((i) => i.v !== null && i.n > 0);
  const total = valid.reduce((s, i) => s + i.n, 0);
  return total === 0 ? null : valid.reduce((s, i) => s + (i.v as number) * i.n, 0) / total;
};

/** Indicadores do topo da aba Operadores. P90 é o maior P90 entre os operadores (limite superior, não um P90 agregado). */
export function operatorTotals(list: SlaOperator[]): OperatorTotals {
  const count = list.reduce((s, o) => s + o.service.count, 0);
  const p90s = list.map((o) => o.service.p90).filter((v): v is number => v !== null);
  return {
    operators: list.length,
    withSample: list.filter((o) => !o.service.lowSample).length,
    avgPerOperator: list.length ? Math.round(count / list.length) : 0,
    serviceAvg: weighted(list.map((o) => ({ n: o.service.count, v: o.service.avg }))),
    serviceP90: p90s.length ? Math.max(...p90s) : null,
    responseAvg: weighted(list.map((o) => ({ n: o.response.count, v: o.response.avg }))),
  };
}
