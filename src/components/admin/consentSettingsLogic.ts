/** Lógica pura da seção "Consentimento (LGPD)" de Admin > Configurações (sem React). */
import { CONSENT_FIELDS, LIMITS, type ConsentConfig, type ConsentConfigInput } from "@/shared/captacao";

export type ConsentKey = (typeof CONSENT_FIELDS)[number];
export type ConsentDraft = Record<ConsentKey, string>;
export type ConsentErrors = Partial<Record<ConsentKey, string>>;

export const CONSENT_FIELD_META: readonly { key: ConsentKey; label: string; hint: string; rows: number }[] = [
  {
    key: "privacyNotice",
    label: "Aviso de privacidade",
    hint: "O usuário precisa aceitar este texto para agendar. Sem ele (mínimo de caracteres abaixo), nenhuma agenda é oferecida ao público.",
    rows: 8,
  },
  {
    key: "healthConsentText",
    label: "Consentimento de dados de saúde",
    hint: "Aceite específico exibido junto ao questionário de triagem (dado sensível). Exigido por agendas ativas com questionário publicado.",
    rows: 5,
  },
  {
    key: "guardianConsentText",
    label: "Consentimento do responsável legal",
    hint: "Autorização exibida quando o usuário tem menos de 18 anos. Exigida por agendas ativas que aceitam menores.",
    rows: 5,
  },
];

/** Texto vazio/em branco = sem texto (null); fora isso vai exatamente como digitado (o sha256 da prova é do texto exato). */
export const normalizeConsentText = (text: string): string | null => (text.trim().length === 0 ? null : text);

export const toConsentDraft = (c: Pick<ConsentConfig, ConsentKey> | null): ConsentDraft => ({
  privacyNotice: c?.privacyNotice ?? "",
  healthConsentText: c?.healthConsentText ?? "",
  guardianConsentText: c?.guardianConsentText ?? "",
});

/** Há diferença entre o rascunho e o texto vigente (comparação já normalizada, como o back faz). */
export const isConsentDirty = (draft: ConsentDraft, c: Pick<ConsentConfig, ConsentKey> | null): boolean =>
  CONSENT_FIELDS.some((k) => normalizeConsentText(draft[k]) !== (c?.[k] ?? null));

/** Corpo do PUT: os três textos normalizados + a versão que o admin viu (null se o global estava vazio). */
export const toConsentInput = (draft: ConsentDraft, seenVersion: string | null, approvalRef = ""): ConsentConfigInput => {
  const ref = approvalRef.trim();
  return {
    privacyNotice: normalizeConsentText(draft.privacyNotice),
    healthConsentText: normalizeConsentText(draft.healthConsentText),
    guardianConsentText: normalizeConsentText(draft.guardianConsentText),
    ifVersion: seenVersion,
    ...(ref ? { approvalRef: ref } : {}),
  };
};

/** Erro da referência da aprovação jurídica (opcional; só o teto). */
export const validateApprovalRef = (approvalRef: string): string | null =>
  approvalRef.trim().length > LIMITS.approvalRefMax ? `Máximo de ${LIMITS.approvalRefMax} caracteres.` : null;

const SECONDARY_LABEL: Partial<Record<ConsentKey, string>> = {
  healthConsentText: "O consentimento de dados de saúde",
  guardianConsentText: "O consentimento do responsável legal",
};

/**
 * Validação local. O aviso, quando preenchido, precisa ter o mínimo (um aviso curto não deixaria nenhuma agenda
 * ser ativada); saúde e responsável, quando preenchidos, precisam de ao menos `LIMITS.consentSecondaryMin` caracteres
 * (após trim); os três respeitam o teto do back. Vazio é permitido (o back recusa se houver agenda ativa dependente).
 */
export function validateConsentDraft(
  draft: ConsentDraft,
  limits: Pick<ConsentConfig["limits"], "privacyNoticeMin" | "textMax"> = { privacyNoticeMin: LIMITS.privacyNoticeMin, textMax: LIMITS.consentTextMax },
): ConsentErrors {
  const errors: ConsentErrors = {};
  const notice = draft.privacyNotice.trim().length;
  if (notice > 0 && notice < limits.privacyNoticeMin) {
    errors.privacyNotice = `O aviso de privacidade deve ter ao menos ${limits.privacyNoticeMin} caracteres (tem ${notice}).`;
  }
  for (const k of ["healthConsentText", "guardianConsentText"] as const) {
    const n = draft[k].trim().length;
    if (n > 0 && n < LIMITS.consentSecondaryMin) {
      errors[k] = `${SECONDARY_LABEL[k]} deve ter ao menos ${LIMITS.consentSecondaryMin} caracteres (tem ${n}).`;
    }
  }
  for (const k of CONSENT_FIELDS) {
    if (draft[k].length > limits.textMax) errors[k] = `Máximo de ${limits.textMax} caracteres.`;
  }
  return errors;
}
