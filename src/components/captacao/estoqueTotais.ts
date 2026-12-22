import { grupoAbo, type GrupoAbo } from "@/lib/bloodType";
import type { EstoqueItem } from "@/services/estoqueService";

const GRUPOS_GERAIS: readonly GrupoAbo[] = ["A", "B", "AB", "O"];

export interface TotalGrupo { grupo: GrupoAbo | "?"; positivo: number; negativo: number; total: number }

/** Soma as bolsas por grupo ABO (A, B, AB, O), separando Rh positivo e negativo. Grupo fora dos quatro só aparece ("?") se tiver bolsas. */
export function totaisPorGrupo(itens: Pick<EstoqueItem, "tipoSanguineo" | "quantidade">[]): TotalGrupo[] {
  const mapa = new Map<GrupoAbo | "?", { positivo: number; negativo: number }>(GRUPOS_GERAIS.map((g) => [g, { positivo: 0, negativo: 0 }]));
  for (const i of itens) {
    const g = grupoAbo(i.tipoSanguineo);
    const acc = mapa.get(g) ?? { positivo: 0, negativo: 0 };
    const q = Number(i.quantidade) || 0;
    if (i.tipoSanguineo.trim().endsWith("-")) acc.negativo += q;
    else acc.positivo += q;
    mapa.set(g, acc);
  }
  return [...mapa.entries()]
    .filter(([g, v]) => g !== "?" || v.positivo + v.negativo > 0)
    .map(([grupo, v]) => ({ grupo, ...v, total: v.positivo + v.negativo }));
}
