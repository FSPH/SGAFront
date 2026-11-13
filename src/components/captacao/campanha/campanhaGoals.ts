/** Metas da campanha (puro): coerência entre a meta de doadores e a soma das metas por tipo sanguíneo. */
import { BLOOD_TYPES } from "@/shared/captacaoCampanha";
import { parseInt0, type CampanhaForm } from "./campanhaLogic";

/** Sugestão de percentual de doadores de primeira vez. */
export const FIRST_TIME_PCT_SUGGESTION = 30;

type GoalsForm = Pick<CampanhaForm, "goalDonors" | "goalByBloodType">;

/** Soma das metas por tipo sanguíneo preenchidas (inválidas contam 0). */
export const bloodGoalsSum = (form: Pick<CampanhaForm, "goalByBloodType">): number =>
  BLOOD_TYPES.reduce((n, t) => n + (parseInt0(form.goalByBloodType[t]) || 0), 0);

/** Soma por tipo maior que a meta de doadores (aviso, nunca bloqueio); null quando coerente ou sem meta válida. */
export function bloodGoalsExceedDonors(form: GoalsForm): { sum: number; goal: number } | null {
  const goal = parseInt0(form.goalDonors);
  if (goal === null || Number.isNaN(goal) || goal < 1) return null;
  const sum = bloodGoalsSum(form);
  return sum > goal ? { sum, goal } : null;
}
