import type { Agenda } from "@/shared/captacao";

// jsdom não implementa ResizeObserver, usado por Checkbox/RadioGroup do Radix.
if (!("ResizeObserver" in globalThis)) {
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}

/** Aviso com o mínimo exigido para agenda ACTIVE (LIMITS.privacyNoticeMin = 200). */
export const PRIVACY_NOTICE =
  "Seus dados (nome, e-mail e telefone) são usados só para agendar e confirmar a doação, pela instituição, " +
  "com base no seu consentimento. Ficam guardados pelo tempo necessário ao atendimento e depois são apagados. " +
  "Você pode pedir acesso, correção ou exclusão pelo canal do encarregado.";

/** Agenda mínima válida para os testes dos componentes da Captação. */
export const makeAgenda = (p: Partial<Agenda> = {}): Agenda => ({
  id: 7,
  slug: "doacao-centro",
  name: "Doação Centro",
  description: null,
  unitId: 1,
  serviceId: 10,
  status: "ACTIVE",
  timezone: "America/Sao_Paulo",
  slotIntervalMinutes: 15,
  slotCapacity: 2,
  dailyCapacity: null,
  minAdvanceMinutes: 60,
  maxAdvanceDays: 30,
  instructions: null,
  requiredFields: { phone: "REQUIRED" },
  privacyNotice: PRIVACY_NOTICE,
  consentVersion: "1",
  minAge: null,
  maxAge: null,
  acceptsMinors: false,
  healthConsentText: null,
  guardianConsentText: null,
  publishedQuestionnaireId: null,
  regras: [],
  bloqueios: [],
  ...p,
});

export const units = [{ id: 1, name: "Hemocentro" }, { id: 2, name: "Unidade Norte" }];
export const services = [
  { id: 10, name: "Coleta", prefix: "C", color: "#000000", sla_minutes: 10, priority_criteria: null, unit_id: 1, allow_normal: true, is_active: 1 },
  { id: 20, name: "Triagem Norte", prefix: "T", color: "#000000", sla_minutes: 10, priority_criteria: null, unit_id: 2, allow_normal: true, is_active: 1 },
];
