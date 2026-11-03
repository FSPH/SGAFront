import { describe, it, expect } from "vitest";
import {
  agendaOfflineReasons, allowsMinors, consentTextErrors, effectiveAgeRange, hasAgePolicy, isValidCpf, privacyNoticeError,
  AgendaSchema, type Agenda,
} from "./captacao";

const policy = (p: Partial<{ minAge: number | null; maxAge: number | null; acceptsMinors: boolean }> = {}) => ({
  minAge: null, maxAge: null, acceptsMinors: false, ...p,
});

const agenda = (p: Partial<Agenda> = {}): Agenda =>
  AgendaSchema.parse({
    id: 1, slug: "a", name: "A", description: null, unitId: 1, serviceId: 1, status: "ACTIVE", timezone: "America/Sao_Paulo",
    slotIntervalMinutes: 15, slotCapacity: 1, dailyCapacity: null, minAdvanceMinutes: 0, maxAdvanceDays: 30, instructions: null,
    requiredFields: {}, privacyNotice: "x".repeat(200), consentVersion: "1", publishedQuestionnaireId: null, ...p,
  });

describe("shared/captacao (espelho das regras do back)", () => {
  it("faixa etária: sem aceitar menores o mínimo é 18; minAge < 18 já aceita menores", () => {
    expect(hasAgePolicy(policy())).toBe(false);
    expect(effectiveAgeRange(policy({ maxAge: 60 }))).toEqual({ min: 18, max: 60 });
    expect(allowsMinors(policy({ minAge: 16 }))).toBe(true);
    expect(effectiveAgeRange(policy({ minAge: 16 }))).toEqual({ min: 16, max: null });
    expect(effectiveAgeRange(policy({ acceptsMinors: true }))).toEqual({ min: 0, max: null });
  });

  it("aviso de privacidade: só ACTIVE exige, com mínimo de 200 caracteres", () => {
    expect(privacyNoticeError("DRAFT", null)).toBeNull();
    expect(privacyNoticeError("ACTIVE", "  ")).toBe("Agenda ativa exige aviso de privacidade");
    expect(privacyNoticeError("ACTIVE", "x".repeat(199))).toMatch(/ao menos 200/);
    expect(privacyNoticeError("ACTIVE", "x".repeat(200))).toBeNull();
  });

  it("textos de consentimento exigidos em ACTIVE", () => {
    const base = { status: "ACTIVE", publishedQuestionnaireId: 3, healthConsentText: null, guardianConsentText: null, ...policy({ acceptsMinors: true }) };
    expect(Object.keys(consentTextErrors(base))).toEqual(["healthConsentText", "guardianConsentText"]);
    expect(consentTextErrors({ ...base, status: "DRAFT" })).toEqual({});
    expect(consentTextErrors({ ...base, healthConsentText: "S", guardianConsentText: "R" })).toEqual({});
  });

  it("agendaOfflineReasons: ACTIVE sem textos exigidos fica fora do ar no site", () => {
    expect(agendaOfflineReasons(agenda())).toEqual([]);
    expect(agendaOfflineReasons(agenda({ status: "DRAFT", privacyNotice: null }))).toEqual([]);
    expect(agendaOfflineReasons(agenda({ privacyNotice: null, publishedQuestionnaireId: 2, minAge: 16 }))).toEqual([
      "aviso de privacidade", "texto do consentimento de dados de saúde", "texto de autorização do responsável",
    ]);
  });

  it("isValidCpf confere dígitos verificadores", () => {
    expect(isValidCpf("529.982.247-25")).toBe(true);
    expect(isValidCpf("52998224724")).toBe(false);
    expect(isValidCpf("00000000000")).toBe(false);
  });
});
