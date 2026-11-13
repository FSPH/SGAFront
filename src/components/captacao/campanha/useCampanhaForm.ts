import { useCallback, useState } from "react";
import type { CampaignDto } from "@/shared/captacaoCampanha";
import { slugify } from "../captacaoLogic";
import { clearedFieldErrors, suggestCode, toForm, type CampanhaForm } from "./campanhaLogic";

/**
 * Estado compartilhado do formulário da campanha (assistente e aba "Dados"): campos, erros por campo, `patch` que limpa o
 * erro do que foi alterado e a derivação de slug/código a partir do nome (só enquanto o usuário não os editou à mão).
 */
export function useCampanhaForm(initial: CampaignDto | null, defaults: { unitId?: number } = {}, initialForm?: CampanhaForm) {
  const [form, setForm] = useState<CampanhaForm>(() => initialForm ?? toForm(initial, defaults));
  const [errors, setErrors] = useState<Record<string, string>>({});
  // Campanha já gravada: slug e código são identificadores publicados; não acompanham mais o nome.
  const [slugTouched, setSlugTouched] = useState(!!initial || !!initialForm?.slug);
  const [codeTouched, setCodeTouched] = useState(!!initial || !!initialForm?.campaignCode);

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

  /** Troca o formulário inteiro (retomar rascunho): limpa erros e trata slug/código preenchidos como editados à mão. */
  const replaceForm = useCallback((next: CampanhaForm) => {
    setForm(next);
    setErrors({});
    setSlugTouched(!!next.slug);
    setCodeTouched(!!next.campaignCode);
  }, []);

  return { form, setForm, replaceForm, errors, setErrors, patch, setName, setSlug, setCode };
}
