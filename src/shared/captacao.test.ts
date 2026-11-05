import { describe, it, expect } from "vitest";
import {
  agendaOfflineReasons, allowsMinors, consentTextErrors, effectiveAgeRange, globalConsentIssues, hasAgePolicy, isValidCpf, privacyNoticeError,
  AgendaRegraSchema, AgendaSchema, ConsentConfigSchema, type Agenda,
} from "./captacao";

const policy = (p: Partial<{ minAge: number | null; maxAge: number | null; acceptsMinors: boolean }> = {}) => ({
  minAge: null, maxAge: null, acceptsMinors: false, ...p,
});

const agenda = (p: Partial<Agenda> = {}): Agenda =>
  AgendaSchema.parse({
    id: 1, slug: "a", name: "A", description: null, unitId: 1, serviceId: 1, status: "ACTIVE", timezone: "America/Sao_Paulo",
    slotCapacity: 1, dailyCapacity: null, minAdvanceMinutes: 0, maxAdvanceDays: 30, instructions: null,
    requiredFields: {}, publishedQuestionnaireId: null, ...p,
  });

const NOTICE = "x".repeat(200);

describe("shared/captacao (espelho das regras do back)", () => {
  it("faixa etária: sem aceitar menores o mínimo é 18; minAge < 18 já aceita menores", () => {
    expect(hasAgePolicy(policy())).toBe(false);
    expect(effectiveAgeRange(policy({ maxAge: 60 }))).toEqual({ min: 18, max: 60 });
    expect(allowsMinors(policy({ minAge: 16 }))).toBe(true);
    expect(effectiveAgeRange(policy({ minAge: 16 }))).toEqual({ min: 16, max: null });
    expect(effectiveAgeRange(policy({ acceptsMinors: true }))).toEqual({ min: 0, max: null });
  });

  it("aviso de privacidade global: só ACTIVE exige, com mínimo de 200 caracteres", () => {
    expect(privacyNoticeError("DRAFT", null)).toBeNull();
    expect(privacyNoticeError("ACTIVE", "  ")).toBe("Agenda ativa exige o aviso de privacidade global (Admin > Configurações)");
    expect(privacyNoticeError("ACTIVE", "x".repeat(199))).toMatch(/ao menos 200/);
    expect(privacyNoticeError("ACTIVE", NOTICE)).toBeNull();
  });

  it("textos de consentimento global exigidos em ACTIVE", () => {
    const base = { status: "ACTIVE", publishedQuestionnaireId: 3, healthConsentText: null, guardianConsentText: null, ...policy({ acceptsMinors: true }) };
    expect(Object.keys(consentTextErrors(base))).toEqual(["healthConsentText", "guardianConsentText"]);
    expect(consentTextErrors(base).healthConsentText).toMatch(/Admin > Configurações/);
    expect(consentTextErrors({ ...base, status: "DRAFT" })).toEqual({});
    expect(consentTextErrors({ ...base, healthConsentText: "S", guardianConsentText: "R" })).toEqual({});
  });

  describe("globalConsentIssues (o que o consentimento global ainda precisa para ativar uma agenda)", () => {
    const empty = { privacyNotice: null, healthConsentText: null, guardianConsentText: null };

    it("global vazio: falta o aviso, qualquer que seja a agenda", () => {
      expect(globalConsentIssues(empty, { publishedQuestionnaireId: null, ...policy() })).toEqual([
        "Agenda ativa exige o aviso de privacidade global (Admin > Configurações)",
      ]);
    });

    it("aviso curto demais não basta", () => {
      expect(globalConsentIssues({ ...empty, privacyNotice: "curto" }, { publishedQuestionnaireId: null, ...policy() })[0]).toMatch(/ao menos 200/);
    });

    it("saúde só pesa com questionário publicado; responsável só se a agenda aceita menores", () => {
      const withNotice = { ...empty, privacyNotice: NOTICE };
      expect(globalConsentIssues(withNotice, { publishedQuestionnaireId: null, ...policy() })).toEqual([]);
      expect(globalConsentIssues(withNotice, { publishedQuestionnaireId: 4, ...policy() })).toHaveLength(1);
      expect(globalConsentIssues(withNotice, { publishedQuestionnaireId: null, ...policy({ minAge: 16 }) })).toHaveLength(1);
      expect(globalConsentIssues(withNotice, { publishedQuestionnaireId: 4, ...policy({ acceptsMinors: true }) })).toHaveLength(2);
    });

    it("global completo libera qualquer agenda", () => {
      const full = { privacyNotice: NOTICE, healthConsentText: "S", guardianConsentText: "R" };
      expect(globalConsentIssues(full, { publishedQuestionnaireId: 4, ...policy({ acceptsMinors: true }) })).toEqual([]);
    });
  });

  it("agendaOfflineReasons: agenda ACTIVE só é dada como fora do ar por falta de janelas (consentimento é global)", () => {
    expect(agendaOfflineReasons(agenda())).toEqual([]);
    expect(agendaOfflineReasons(agenda({ regras: [] }))).toEqual(["horários de atendimento"]);
    expect(agendaOfflineReasons(agenda({ status: "DRAFT", regras: [] }))).toEqual([]);
    const withRule = { kind: "WEEKLY" as const, weekday: 1, startTime: "08:00", endTime: "12:00", slotIntervalMinutes: 15 };
    expect(agendaOfflineReasons(agenda({ regras: [withRule] }))).toEqual([]);
  });

  it("AgendaSchema: sem intervalo nem textos de consentimento (campos antigos do back são ignorados)", () => {
    const parsed = AgendaSchema.parse({
      ...agenda(), slotIntervalMinutes: 15, privacyNotice: "x", consentVersion: "1", healthConsentText: "x", guardianConsentText: "x",
    });
    for (const k of ["slotIntervalMinutes", "privacyNotice", "consentVersion", "healthConsentText", "guardianConsentText"]) {
      expect(parsed).not.toHaveProperty(k);
    }
  });

  it("AgendaRegraSchema: o intervalo é obrigatório em toda regra", () => {
    const base = { kind: "WEEKLY", weekday: 1, startTime: "08:00", endTime: "12:00" };
    expect(AgendaRegraSchema.safeParse(base).success).toBe(false);
    expect(AgendaRegraSchema.safeParse({ ...base, slotIntervalMinutes: null }).success).toBe(false);
    expect(AgendaRegraSchema.safeParse({ ...base, slotIntervalMinutes: 15 }).success).toBe(true);
  });

  it("ConsentConfigSchema aceita o global vazio e o completo", () => {
    const limits = { privacyNoticeMin: 200, textMax: 20000 };
    const impact = { activeAgendas: 0, activeWithQuestionnaire: 0, activeAcceptingMinors: 0 };
    expect(ConsentConfigSchema.safeParse({
      consentVersion: null, privacyNotice: null, healthConsentText: null, guardianConsentText: null, updatedAt: null, updatedBy: null, impact, limits,
    }).success).toBe(true);
    expect(ConsentConfigSchema.safeParse({
      consentVersion: "G-2", privacyNotice: NOTICE, healthConsentText: "S", guardianConsentText: "R",
      updatedAt: "2026-11-01T12:00:00.000Z", updatedBy: { id: 7, name: "Maria" }, impact, limits,
    }).success).toBe(true);
    expect(ConsentConfigSchema.safeParse({ consentVersion: "G-2" }).success).toBe(false);
  });

  it("isValidCpf confere dígitos verificadores", () => {
    expect(isValidCpf("529.982.247-25")).toBe(true);
    expect(isValidCpf("52998224724")).toBe(false);
    expect(isValidCpf("00000000000")).toBe(false);
  });
});
