import { describe, it, expect } from "vitest";
import {
  agendaOfflineReasons, allowsMinors, consentTextErrors, effectiveAgeRange, globalConsentIssues, hasAgePolicy, isValidCpf, privacyNoticeError,
  CONFIRMATION_MODES, CONFIRMATION_MODE_LABEL, DEFAULT_DELIVERY_POLICY, DONOR_EMAIL_MODES, DONOR_EMAIL_MODE_LABEL, cpfRequiredByEmailMode, deliveryPolicyErrors, isValidDeliveryCombination,
  EMAIL_HIDDEN_CHARS_RE, EMAIL_LITERAL_URL_RE, EMAIL_TEMPLATE_LIMITS, EMAIL_TEMPLATE_VARS, unknownVars, AgendaRegraSchema, AgendaSchema, ConsentConfigSchema, type Agenda,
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

  describe("política de e-mail", () => {
    const base = {
      id: 1, slug: "a", name: "A", description: null, unitId: 1, serviceId: 1, status: "DRAFT", timezone: "America/Sao_Paulo",
      slotCapacity: 1, dailyCapacity: null, minAdvanceMinutes: 0, maxAdvanceDays: 30, instructions: null, requiredFields: {},
      publishedQuestionnaireId: null,
    };

    it("AgendaSchema assume REQUIRED + EMAIL_CONFIRM quando o back não envia os campos", () => {
      const a = AgendaSchema.parse(base);
      expect(a.donorEmailMode).toBe("REQUIRED");
      expect(a.confirmationMode).toBe("EMAIL_CONFIRM");
      expect(a.deliveryPolicyChange).toBeUndefined();
    });

    it("AgendaSchema lê a política e o deliveryPolicyChange do PUT; rejeita valor desconhecido", () => {
      const from = { donorEmailMode: "REQUIRED", confirmationMode: "EMAIL_CONFIRM" };
      const to = { donorEmailMode: "OFF", confirmationMode: "NOTIFY_ONLY" };
      const a = AgendaSchema.parse({ ...base, ...to, deliveryPolicyChange: { from, to, pendingConfirmations: 3 } });
      expect(a).toMatchObject({ donorEmailMode: "OFF", confirmationMode: "NOTIFY_ONLY" });
      expect(a.deliveryPolicyChange?.pendingConfirmations).toBe(3);
      expect(AgendaSchema.safeParse({ ...base, donorEmailMode: "MAYBE" }).success).toBe(false);
    });

    it("combinações: EMAIL_CONFIRM só com e-mail obrigatório", () => {
      expect(isValidDeliveryCombination({ donorEmailMode: "REQUIRED", confirmationMode: "EMAIL_CONFIRM" })).toBe(true);
      expect(isValidDeliveryCombination({ donorEmailMode: "REQUIRED", confirmationMode: "NOTIFY_ONLY" })).toBe(true);
      expect(isValidDeliveryCombination({ donorEmailMode: "OPTIONAL", confirmationMode: "NOTIFY_ONLY" })).toBe(true);
      expect(isValidDeliveryCombination({ donorEmailMode: "OFF", confirmationMode: "NOTIFY_ONLY" })).toBe(true);
      expect(isValidDeliveryCombination({ donorEmailMode: "OPTIONAL", confirmationMode: "EMAIL_CONFIRM" })).toBe(false);
      expect(isValidDeliveryCombination({ donorEmailMode: "OFF", confirmationMode: "EMAIL_CONFIRM" })).toBe(false);
    });

    it("deliveryPolicyErrors usa as chaves do back (confirmationMode, requiredFields.cpf)", () => {
      expect(deliveryPolicyErrors(DEFAULT_DELIVERY_POLICY, undefined)).toEqual({});
      expect(deliveryPolicyErrors({ donorEmailMode: "OFF", confirmationMode: "NOTIFY_ONLY" }, "REQUIRED")).toEqual({});
      expect(Object.keys(deliveryPolicyErrors({ donorEmailMode: "OPTIONAL", confirmationMode: "NOTIFY_ONLY" }, "OPTIONAL"))).toEqual(["requiredFields.cpf"]);
      expect(Object.keys(deliveryPolicyErrors({ donorEmailMode: "OFF", confirmationMode: "EMAIL_CONFIRM" }, undefined)).sort())
        .toEqual(["confirmationMode", "requiredFields.cpf"]);
      expect(cpfRequiredByEmailMode("REQUIRED")).toBe(false);
      expect(cpfRequiredByEmailMode("OPTIONAL")).toBe(true);
      expect(cpfRequiredByEmailMode("OFF")).toBe(true);
    });

    it("AgendaSchema lê os 4 textos de e-mail (null quando o back não envia)", () => {
      expect(AgendaSchema.parse(base)).toMatchObject({ confirmRequestSubject: null, confirmRequestBody: null, confirmedSubject: null, confirmedBody: null });
      const a = AgendaSchema.parse({ ...base, confirmRequestSubject: "Confirme {agenda}", confirmedBody: "Olá {nome}" });
      expect(a).toMatchObject({ confirmRequestSubject: "Confirme {agenda}", confirmRequestBody: null, confirmedBody: "Olá {nome}" });
    });

    it("EMAIL_TEMPLATE_VARS separa assunto e corpo; {nome} não existe no pedido; {link} só no corpo", () => {
      expect(EMAIL_TEMPLATE_VARS.confirmRequest.subject).toEqual(["agenda", "data_hora", "prazo"]);
      expect(EMAIL_TEMPLATE_VARS.confirmRequest.body).toEqual(["agenda", "data_hora", "prazo", "link"]);
      expect(EMAIL_TEMPLATE_VARS.confirmed.subject).toEqual(["nome", "agenda", "data_hora"]);
      expect(EMAIL_TEMPLATE_VARS.confirmed.body).toEqual(["nome", "agenda", "data_hora", "link"]);
      expect(EMAIL_TEMPLATE_LIMITS).toEqual({ subjectMax: 150, bodyMax: 5000, confirmRequestBodyMax: 1000 });
    });

    it("unknownVars: só {identificador} é variável; {} e {{x}} são literais; devolve únicas na ordem", () => {
      const body = EMAIL_TEMPLATE_VARS.confirmRequest.body;
      expect(unknownVars("Olá {agenda} {data_hora} {prazo} {link}", body)).toEqual([]);
      expect(unknownVars("Oi {nome} {nome} {Agenda} {} {{x}}", body)).toEqual(["{nome}", "{Agenda}"]);
      expect(unknownVars("Oi {nome}, {prazo}", EMAIL_TEMPLATE_VARS.confirmed.body)).toEqual(["{prazo}"]);
      expect(unknownVars("{link}", EMAIL_TEMPLATE_VARS.confirmed.subject)).toEqual(["{link}"]);
      expect(unknownVars("sem variáveis", body)).toEqual([]);
    });

    it("regex de URL literal e de caracteres ocultos", () => {
      for (const t of ["http://a", "https://a", "WWW.a.com", "mailto:x", "tel:1"]) expect(EMAIL_LITERAL_URL_RE.test(t)).toBe(true);
      for (const t of ["http", "www", "telefone: 1", "{link}"]) expect(EMAIL_LITERAL_URL_RE.test(t)).toBe(false);
      for (const t of ["\u200B", "\u200F", "\u202A", "\u202E", "\u2060", "\u2066", "\u2069", "\uFEFF"]) expect(EMAIL_HIDDEN_CHARS_RE.test(t)).toBe(true);
      expect(EMAIL_HIDDEN_CHARS_RE.test("texto normal áé")).toBe(false);
    });

    it("todo modo tem rótulo pt-BR", () => {
      for (const m of DONOR_EMAIL_MODES) expect(DONOR_EMAIL_MODE_LABEL[m]).toBeTruthy();
      for (const m of CONFIRMATION_MODES) expect(CONFIRMATION_MODE_LABEL[m]).toBeTruthy();
    });
  });

  it("isValidCpf confere dígitos verificadores", () => {
    expect(isValidCpf("529.982.247-25")).toBe(true);
    expect(isValidCpf("52998224724")).toBe(false);
    expect(isValidCpf("00000000000")).toBe(false);
  });
});

describe("cadastro de doador (schemas)", () => {
  it("pedido de código é strict e exige CPF com 11 dígitos", async () => {
    const { DonorCodeRequestSchema, DonorCodeVerifySchema, DonorVerifyResponseSchema } = await import("./captacao");
    expect(DonorCodeRequestSchema.safeParse({ cpf: "52998224725", email: "a@b.com", purpose: "ERASE" }).success).toBe(true);
    expect(DonorCodeRequestSchema.safeParse({ cpf: "529.982.247-25", email: "a@b.com", purpose: "ERASE" }).success).toBe(false);
    expect(DonorCodeRequestSchema.safeParse({ cpf: "52998224725", email: "a@b.com", purpose: "X" }).success).toBe(false);
    expect(DonorCodeRequestSchema.safeParse({ cpf: "52998224725", email: "a@b.com", purpose: "PREFILL", extra: 1 }).success).toBe(false);
    expect(DonorCodeRequestSchema.safeParse({ cpf: "52998224725", email: "a@b.com", purpose: "ERASE", captchaToken: "x".repeat(2048) }).success).toBe(true);
    expect(DonorCodeRequestSchema.safeParse({ cpf: "52998224725", email: "a@b.com", purpose: "ERASE", captchaToken: "x".repeat(2049) }).success).toBe(false);
    expect(DonorCodeVerifySchema.safeParse({ cpf: "52998224725", email: "a@b.com", code: "12345" }).success).toBe(false);
    expect(DonorVerifyResponseSchema.safeParse({ donor: { name: "A", phone: null, birthDate: null } }).success).toBe(true);
  });
});
