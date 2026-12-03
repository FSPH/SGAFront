import type { PublicAgenda, PublicAppointment, PublicBookingResponse } from "@/shared/captacao";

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
