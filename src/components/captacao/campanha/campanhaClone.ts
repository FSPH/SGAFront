/** Duplicar campanha (puro): pré-preenche o assistente; as datas ficam vazias para o usuário informar. */
import { CAMPAIGN_LIMITS as L, type CampaignDetail } from "@/shared/captacaoCampanha";
import { slugify } from "../captacaoLogic";
import { withoutGoalIds } from "./campanhaGoals";
import { suggestCode, toForm, type CampanhaForm } from "./campanhaLogic";

const PREFIX = "Cópia de ";

/** "Cópia de X" truncado ao limite do nome (sem espaço sobrando no fim). */
export const cloneName = (name: string): string => `${PREFIX}${name}`.slice(0, L.name.max).trimEnd();

/**
 * Formulário da cópia: mesmos dados, nome "Cópia de X", slug/código novos derivados do nome (a unicidade é conferida pelo
 * servidor ao criar; o erro volta por campo), período e janela de inscrição vazios. Agendas não são copiadas; metas e situações são copiadas sem os ids.
 */
export function cloneToForm(src: CampaignDetail): CampanhaForm {
  const name = cloneName(src.name);
  const base = toForm(src);
  return {
    ...base,
    name,
    slug: slugify(name),
    campaignCode: suggestCode(name),
    customGoals: withoutGoalIds(base.customGoals),
    internalNotes: "", budgetPlanned: "", budgetActual: "",
    startsOn: "", endsOn: "", bookingOpensAt: "", bookingClosesAt: "",
  };
}
