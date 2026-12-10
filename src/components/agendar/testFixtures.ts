import type { PublicAgenda, PublicAppointment, PublicBookingResponse } from "@/shared/captacao";
import type { PublicInviteResponse } from "@/shared/captacaoConvite";

// jsdom não implementa ResizeObserver (Radix Checkbox) nem scrollTo.
if (!("ResizeObserver" in globalThis)) {
  (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  };
}
if (typeof window !== "undefined") window.scrollTo = () => {};

export const TOKEN = "A".repeat(43);

/** Agenda pública padrão: e-mail obrigatório + confirmação por e-mail, sem CAPTCHA. */
export const makePublicAgenda = (p: Partial<PublicAgenda> = {}): PublicAgenda => ({
  slug: "doacao-centro",
  name: "Doação Centro",
  description: null,
  timezone: "America/Sao_Paulo",
  instructions: null,
  privacyNotice: "Aviso de privacidade: usamos seus dados apenas para agendar a doação.",
  consentVersion: "G-3",
  slotIntervalMinutes: 30,
  minAdvanceMinutes: 60,
  maxAdvanceDays: 30,
  confirmTtlMinutes: 30,
  fields: { name: "REQUIRED", email: "REQUIRED" },
  confirmation: "EMAIL_CONFIRM",
  requiresCaptcha: false,
  donorProfileEnabled: false,
  minAge: null,
  maxAge: null,
  acceptsMinors: false,
  guardianConsentText: null,
  requiresHealthConsent: false,
  healthConsentText: null,
  questionario: null,
  campaign: null,
  campaignQuestions: null,
  ...p,
});

export const makeAppointment = (p: Partial<PublicAppointment> = {}): PublicAppointment => ({
  status: "AGENDADO",
  slotStart: "2026-11-20T13:00:00.000Z",
  slotDate: "2026-11-20",
  confirmExpiresAt: null,
  confirmable: false,
  cancelable: true,
  agenda: { slug: "doacao-centro", name: "Doação Centro", timezone: "America/Sao_Paulo", instructions: null },
  ...p,
});

export const makeBooking = (p: Partial<PublicBookingResponse> = {}): PublicBookingResponse => ({
  appointment: makeAppointment(),
  emailStatus: "NONE",
  nextStep: "BOOKED",
  manageToken: TOKEN,
  ...p,
});

export const INVITE_TOKEN = "B".repeat(43);

/** Resposta OK do convite público (campanha fechada com parceiro e duas agendas). */
export const makeInviteOk = (p: Partial<Extract<PublicInviteResponse, { state: "OK" }>["campaign"]> = {}): Extract<PublicInviteResponse, { state: "OK" }> => ({
  state: "OK",
  campaign: {
    nome: "Doe com a Igreja Central", slug: "igreja-central", tipoAcao: "Mutirão",
    periodo: { startsOn: "2026-12-01", endsOn: "2026-12-12" },
    inscricaoAte: "2026-12-11T21:00:00.000Z",
    faixaEtaria: { min: 16, max: 69, acceptsMinors: true },
    textoPublico: "Venha doar sangue com a sua comunidade.",
    orientacoes: "Leve documento com foto e se alimente bem.",
    parceiro: { nome: "Igreja Central", logoUrl: null },
    ...p,
  },
  agendas: [
    { slug: "igreja-manha", name: "Salão paroquial", description: "Manhã", unit: { id: 1, name: "Hemocentro" }, service: { id: 2, name: "Doação de sangue" } },
    { slug: "igreja-tarde", name: "Pátio", description: null, unit: null, service: null },
  ],
});
