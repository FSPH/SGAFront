import { describe, it, expect } from "vitest";
import { makeAgenda } from "./testFixtures";
import {
  FIELD_ORDER, WIZARD_STEP_FIELDS, ageSummary, agePolicyOf, appointmentActions, draftToInput, formatTime, pickStepErrors, stepOfField, toForm, toPayload, todayKey, validateAgendaForm,
  emptyRuleRow, findOverlaps, keyFromText, maskCpf, moveItem, parseRuleValue, personSearchError,
  questionnaireToDraft, slugify, toPersonSearchInput, validateBlockRow, validateQuestionnaire, validateRuleRow, type QuestionDraft, type RuleDraft,
} from "./captacaoLogic";

const q = (p: Partial<QuestionDraft>): QuestionDraft => ({ uid: "q1", key: "peso", text: "Peso", helpText: "", type: "NUMBER", required: true, opcoes: [], ...p });
const r = (p: Partial<RuleDraft>): RuleDraft => ({ uid: "r1", questionUid: "q1", operator: "LT", value: "50", values: [], description: "", ...p });

describe("captacaoLogic", () => {
  it("slugify e keyFromText normalizam acentos e símbolos", () => {
    expect(slugify("Doação de Sangue — Centro!")).toBe("doacao-de-sangue-centro");
    expect(keyFromText("Pesa mais de 50 kg?")).toBe("pesa_mais_de_50_kg");
    expect(keyFromText("18 anos?")).toBe("p_18_anos");
  });

  it("findOverlaps acusa só janelas do mesmo dia que se cruzam", () => {
    const rows = [
      { ...emptyRuleRow("WEEKLY", 1), startTime: "08:00", endTime: "12:00" },
      { ...emptyRuleRow("WEEKLY", 1), startTime: "11:00", endTime: "13:00" },
      { ...emptyRuleRow("WEEKLY", 2), startTime: "08:00", endTime: "12:00" },
      { ...emptyRuleRow("WEEKLY", 1), startTime: "12:00", endTime: "14:00" },
      { ...emptyRuleRow("DATE"), date: "2026-11-02", startTime: "08:00", endTime: "12:00" },
    ];
    expect([...findOverlaps(rows)].sort()).toEqual([0, 1, 3]);
  });

  it("validateRuleRow e validateBlockRow checam horários e limites", () => {
    expect(validateRuleRow({ ...emptyRuleRow(), startTime: "10:00", endTime: "09:00" }).endTime).toMatch(/depois do início/);
    expect(validateRuleRow({ ...emptyRuleRow(), slotIntervalMinutes: "2" }).slotIntervalMinutes).toBeDefined();
    expect(validateRuleRow({ ...emptyRuleRow("DATE") }).date).toBeDefined();
    expect(validateBlockRow({ date: "2026-12-25", allDay: true, startTime: "", endTime: "", reason: "" })).toEqual({});
    expect(validateBlockRow({ date: "2026-12-25", allDay: false, startTime: "", endTime: "10:00", reason: "" }).startTime).toBeDefined();
  });

  it("parseRuleValue converte conforme tipo e operador", () => {
    expect(parseRuleValue(r({}), q({}))).toEqual({ ok: true, value: 50 });
    expect(parseRuleValue(r({ operator: "IN", value: "1, 2" }), q({}))).toEqual({ ok: true, value: [1, 2] });
    expect(parseRuleValue(r({ operator: "EQ", value: "true" }), q({ type: "BOOLEAN" }))).toEqual({ ok: true, value: true });
    const choice = q({ type: "SINGLE_CHOICE", opcoes: [{ value: "a", label: "A" }, { value: "b", label: "B" }] });
    expect(parseRuleValue(r({ operator: "IN", values: [] }), choice).ok).toBe(false);
    expect(parseRuleValue(r({ operator: "IN", values: ["a"] }), choice)).toEqual({ ok: true, value: ["a"] });
    expect(parseRuleValue(r({ operator: "EQ", value: "x" }), choice).ok).toBe(false);
  });

  it("validateQuestionnaire usa os mesmos caminhos do back", () => {
    const errs = validateQuestionnaire({
      title: "",
      questions: [q({ key: "Peso" }), q({ uid: "q2", key: "cor", type: "SINGLE_CHOICE", opcoes: [{ value: "a", label: "A" }] })],
      rules: [r({ operator: "GT", value: "" })],
    });
    expect(errs["perguntas.0.key"]).toBeDefined();
    expect(errs["perguntas.1.opcoes"]).toMatch(/2 opções/);
    expect(errs["regras.0.value"]).toBeDefined();
  });

  it("questionnaireToDraft/draftToInput fazem ida e volta preservando regras por chave", () => {
    const draft = questionnaireToDraft({
      id: 1, version: 2, status: "PUBLISHED", title: "Triagem", publishedAt: null,
      perguntas: [{ key: "peso", text: "Peso", helpText: null, type: "NUMBER", required: true, opcoes: [] }],
      regras: [{ perguntaKey: "peso", operator: "LT", value: 50, description: "mínimo" }],
    });
    expect(draftToInput(draft)).toEqual({
      title: "Triagem",
      perguntas: [{ key: "peso", text: "Peso", helpText: null, type: "NUMBER", required: true, opcoes: [] }],
      regras: [{ perguntaKey: "peso", operator: "LT", value: 50, description: "mínimo" }],
    });
  });

  it("moveItem respeita os limites e maskCpf esconde as pontas", () => {
    expect(moveItem([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
    expect(moveItem([1, 2, 3], 0, 1)).toEqual([2, 1, 3]);
    expect(maskCpf("52998224725")).toBe("***.982.247-**");
    expect(maskCpf("***.982.247-**")).toBe("***.982.247-**");
    expect(maskCpf(null)).toBe("—");
  });

  describe("appointmentActions (espelha as transições do back)", () => {
    const now = new Date("2026-11-01T12:00:00.000Z");
    const base = { slotStart: "2026-11-03T11:00:00.000Z", confirmExpiresAt: null, anonymized: false };

    it("AGENDADO futuro: presença e cancelar; anonimizar bloqueado (CANCEL_FIRST)", () => {
      const a = appointmentActions({ ...base, status: "AGENDADO" }, now);
      expect(a).toMatchObject({ canAttend: true, canCancel: true, canAnonymize: true });
      expect(a.anonymizeBlockedReason).toMatch(/Cancele/);
    });

    it("AGENDADO passado: anonimizar liberado", () => {
      expect(appointmentActions({ ...base, slotStart: "2026-10-30T11:00:00.000Z", status: "AGENDADO" }, now).anonymizeBlockedReason).toBeNull();
    });

    it("PENDENTE no prazo: sem presença (INVALID_TRANSITION), cancela, anonimizar bloqueado", () => {
      const a = appointmentActions({ ...base, status: "PENDENTE_CONFIRMACAO", confirmExpiresAt: "2026-11-01T12:30:00.000Z" }, now);
      expect(a).toMatchObject({ canAttend: false, canCancel: true });
      expect(a.anonymizeBlockedReason).not.toBeNull();
    });

    it("PENDENTE com prazo vencido (ainda não varrido) se comporta como expirado", () => {
      const a = appointmentActions({ ...base, status: "PENDENTE_CONFIRMACAO", confirmExpiresAt: "2026-11-01T11:59:00.000Z" }, now);
      expect(a).toMatchObject({ canAttend: false, canCancel: false, anonymizeBlockedReason: null });
    });

    it("EXPIRADO e CANCELADO: sem presença nem cancelar; COMPARECEU/FALTOU: presença, sem cancelar", () => {
      for (const status of ["EXPIRADO", "CANCELADO"] as const) {
        expect(appointmentActions({ ...base, status }, now)).toMatchObject({ canAttend: false, canCancel: false, anonymizeBlockedReason: null });
      }
      for (const status of ["COMPARECEU", "FALTOU"] as const) {
        expect(appointmentActions({ ...base, status }, now)).toMatchObject({ canAttend: true, canCancel: false, anonymizeBlockedReason: null });
      }
    });

    it("anonimizado: nenhuma ação", () => {
      expect(appointmentActions({ ...base, status: "AGENDADO", anonymized: true }, now))
        .toEqual({ canAttend: false, canCancel: false, canAnonymize: false, anonymizeBlockedReason: null });
    });
  });

  it("busca por titular: valida CPF/e-mail e monta o corpo só com o campo escolhido", () => {
    expect(personSearchError("cpf", "")).toBe("Informe o CPF");
    expect(personSearchError("cpf", "111.111.111-11")).toBe("CPF inválido");
    expect(personSearchError("cpf", "529.982.247-25")).toBeNull();
    expect(personSearchError("email", "maria@")).toBe("E-mail inválido");
    expect(personSearchError("email", " maria@example.com ")).toBeNull();
    expect(toPersonSearchInput("cpf", "529.982.247-25")).toEqual({ cpf: "52998224725" });
    expect(toPersonSearchInput("email", " Maria@Example.com ")).toEqual({ email: "maria@example.com" });
  });

  describe("formulário da agenda", () => {
    const agenda = makeAgenda({ status: "DRAFT" });

    it("toForm/toPayload fazem o round-trip e omitem campos do doador não pedidos", () => {
      const payload = toPayload(toForm(agenda));
      expect(payload).toMatchObject({ name: "Doação Centro", slug: "doacao-centro", unitId: 1, serviceId: 10, requiredFields: { phone: "REQUIRED" } });
      expect(payload.requiredFields).not.toHaveProperty("cpf");
      expect(toForm(null, 3).unitId).toBe("3");
    });

    it("com política de idade a data de nascimento vira obrigatória", () => {
      const f = { ...toForm(agenda), minAge: "18" };
      expect(toPayload(f).requiredFields.birthDate).toBe("REQUIRED");
      expect(ageSummary(agePolicyOf(f))).toMatch(/18 anos ou mais/);
      expect(ageSummary(agePolicyOf(toForm(agenda)))).toBe("Sem checagem de idade.");
    });

    it("valida campos e as regras de ACTIVE", () => {
      const f = { ...toForm(agenda), name: "", slotIntervalMinutes: "2", minAge: "30", maxAge: "20" };
      expect(Object.keys(validateAgendaForm(f, null))).toEqual(expect.arrayContaining(["name", "slotIntervalMinutes", "maxAge"]));
      const active = validateAgendaForm({ ...toForm(makeAgenda({ privacyNotice: "curto" })), status: "ACTIVE" }, 5);
      expect(active).toHaveProperty("privacyNotice");
      expect(active).toHaveProperty("healthConsentText");
    });

    it("mapeia campo -> etapa e filtra erros da etapa; todo campo de etapa está em FIELD_ORDER", () => {
      expect(stepOfField("slug")).toBe(0);
      expect(stepOfField("maxAdvanceDays")).toBe(1);
      expect(stepOfField("requiredFields.cpf")).toBe(4);
      expect(stepOfField("privacyNotice")).toBe(5);
      expect(stepOfField("nada")).toBeUndefined();
      expect(pickStepErrors({ name: "x", slotCapacity: "y" }, 0)).toEqual({ name: "x" });
      for (const fields of Object.values(WIZARD_STEP_FIELDS)) for (const k of fields) expect(FIELD_ORDER).toContain(k);
    });
  });

  it("todayKey/formatTime usam o fuso informado", () => {
    const now = new Date("2026-11-03T01:30:00Z");
    expect(todayKey(now, "America/Sao_Paulo")).toBe("2026-11-02");
    expect(todayKey(now, "UTC")).toBe("2026-11-03");
    expect(formatTime("2026-11-03T12:30:00Z", "America/Sao_Paulo")).toBe("09:30");
  });
});
