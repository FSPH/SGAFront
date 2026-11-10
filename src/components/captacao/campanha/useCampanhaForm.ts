import { useCallback, useState } from "react";
import type { CampaignDto } from "@/shared/captacaoCampanha";
import { slugify } from "../captacaoLogic";
import { clearedFieldErrors, suggestCode, toForm, type CampanhaForm } from "./campanhaLogic";

/**
 * Estado compartilhado do formulário da campanha (assistente e aba "Dados"): campos, erros por campo, `patch` que limpa o
 * erro do que foi alterado e a derivação de slug/código a partir do nome (só enquanto o usuário não os editou à mão).
 */
export function useCampanhaForm(initial: CampaignDto | null, defaults: { unitId?: number } = {}) {
  const [form, setForm] = useState<CampanhaForm>(() => toForm(initial, defaults));
  const [errors, setErrors] = useState<Record<string, string>>({});
  // Campanha já gravada: slug e código são identificadores publicados; não acompanham mais o nome.
  const [slugTouched, setSlugTouched] = useState(!!initial);
  const [codeTouched, setCodeTouched] = useState(!!initial);

  const patch = useCallback((changes: Partial<CampanhaForm>) => {
    setForm((f) => ({ ...f, ...changes }));
    setErrors((prev) => clearedFieldErrors(prev, changes));
  }, []);

  const setName = useCallback((name: string) => {
    patch({
      name,
      ...(slugTouched ? {} : { slug: slugify(name) }),
      ...(codeTouched ? {} : { campaignCode: suggestCode(name) }),
    });
  }, [patch, slugTouched, codeTouched]);

  const setSlug = useCallback((slug: string) => {
    setSlugTouched(true);
    patch({ slug: slug.toLowerCase() });
  }, [patch]);

  const setCode = useCallback((code: string) => {
    setCodeTouched(true);
    patch({ campaignCode: code.toUpperCase() });
  }, [patch]);

  return { form, setForm, errors, setErrors, patch, setName, setSlug, setCode };
}
