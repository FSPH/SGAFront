import type { Kpi } from "@/shared/types";

export type VariationTone = "good" | "bad" | "neutral";

/** Classifica a variação pela polaridade do KPI (menor/maior é melhor). */
export function variationTone(polarity: Kpi["polarity"], variation: number | null | undefined): VariationTone {
  if (variation == null || !Number.isFinite(variation) || variation === 0 || polarity === "neutral") return "neutral";
  const improved = polarity === "lower_better" ? variation < 0 : variation > 0;
  return improved ? "good" : "bad";
}

export const TONE_LABEL: Record<VariationTone, string> = {
  good: "melhora",
  bad: "piora",
  neutral: "sem juízo de valor",
};
