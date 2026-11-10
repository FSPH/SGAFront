import { useCallback, useMemo, useState } from "react";
import { globalConsentIssues, type Agenda } from "@/shared/captacao";
import { FIELD_ORDER, agePolicyOf, clearedFieldErrors, fieldId, toForm, validateAgendaForm, type FormState } from "./captacaoLogic";
import type { GlobalConsentState } from "./useGlobalConsent";

/** Foca o primeiro campo (na ordem visual) que tem erro. */
export function focusFirstError(errors: Record<string, string>) {
  const first = FIELD_ORDER.find((k) => errors[k]);
  if (first) setTimeout(() => document.getElementById(fieldId(first))?.focus(), 0);
}

/**
 * Estado compartilhado do formulário da agenda (wizard e aba "Dados"): campos, erros por campo, `patch` que limpa o
 * erro do que foi alterado e as regras de ativação (validação com situação ACTIVE + consentimento global).
 */
export function useAgendaForm(initialAgenda: Agenda | null, publishedQuestionnaireId: number | null, globalConsent: GlobalConsentState, defaultUnitId?: number, prefill?: Partial<FormState>) {
  const [form, setForm] = useState<FormState>(() => toForm(initialAgenda, defaultUnitId, prefill));
  const [errors, setErrors] = useState<Record<string, string>>({});

  const patch = useCallback((changes: Partial<FormState>) => {
    setForm((f) => ({ ...f, ...changes }));
    setErrors((prev) => clearedFieldErrors(prev, changes));
  }, []);

  const activationIssues = useMemo(() => Object.values(validateAgendaForm({ ...form, status: "ACTIVE" })), [form]);
  /** Consentimento GLOBAL insuficiente para ativar (só administrador consegue ler o global; os demais veem a recusa do back). */
  const consentIssues = useMemo(
    () => (globalConsent.consent ? globalConsentIssues(globalConsent.consent, { publishedQuestionnaireId, ...agePolicyOf(form) }) : []),
    [globalConsent.consent, publishedQuestionnaireId, form],
  );
  const consentBlocksActivation = consentIssues.length > 0 || globalConsent.loading;

  return { form, setForm, errors, setErrors, patch, activationIssues, consentIssues, consentBlocksActivation };
}
