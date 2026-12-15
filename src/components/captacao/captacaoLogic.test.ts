import { describe, it, expect } from "vitest";
import { ApiError } from "@/lib/apiClient";
import { makeAgenda } from "./testFixtures";
import {
  FIELD_ORDER, WIZARD_STEP_FIELDS, emailTemplateErrors, emailTemplatesShown, ageSummary, agePolicyOf, appointmentActions, effectiveChoice, effectivePolicy, consentErrorMessage, draftToInput, formatTime, pickStepErrors, stepOfField, toForm, toPayload, todayKey, validateAgendaForm,
  emptyRuleRow, expandRows, expandedCount, findOverlaps, groupRegras, keyFromText, ruleRowLabel, rowToRegraInputs, maskCpf, moveItem, parseRuleValue, personSearchError,
  questionnaireToDraft, slugify, toPersonSearchInput, validateBlockRow, validateQuestionnaire, validateRuleRow, type QuestionDraft, type RuleDraft,
  blockRowDays, bloqueiosToRows, countBloqueios, rowsToBloqueioInputs, type BlockRow,
} from "./captacaoLogic";
import type { Bloqueio, Questionario } from "@/shared/captacao";

const q =(p: Partial<QuestionDraft>): QuestionDraft => ({ uid: "q1", key: "peso", text: "Peso", helpText: "", type: "NUMBER", required: true, opcoes: [], ...p });
const r = (p: Partial<RuleDraft>): RuleDraft => ({ uid: "r1", questionUid: "q1", operator: "LT", value: "50", values: [], description: "", action: "INELIGIBLE", ...p });

describe("captacaoLogic", () => {
  it("slugify e keyFromText normalizam acentos e símbolos", () => {
    expect(slugify("Doação de Sangue — Centro!")).toBe("doacao-de-sangue-centro");
    expect(keyFromText("Pesa mais de 50 kg?")).toBe("pesa_mais_de_50_kg");
    expect(keyFromText("18 anos?")).toBe("p_18_anos");
  });

  describe("janelas de atendimento (um conjunto de dias por janela)", () => {
    type Regra = Parameters<typeof groupRegras>[0][number];
    const rule = (weekday: number, p: Partial<Regra> = {}): Regra =>
      ({ kind: "WEEKLY", weekday, date: null, startTime: "08:00", endTime: "12:00", slotIntervalMinutes: 15, slotCapacity: null, dailyCapacity: null, ...p });

    it("emptyRuleRow: semanal nasce Seg–Sex com intervalo 15; data específica não tem dias", () => {
      expect(emptyRuleRow()).toMatchObject({ kind: "WEEKLY", weekdays: [1, 2, 3, 4, 5], slotIntervalMinutes: "15" });
      expect(emptyRuleRow("WEEKLY", [6])).toMatchObject({ weekdays: [6] });
      expect(emptyRuleRow("DATE")).toMatchObject({ kind: "DATE", weekdays: [], slotIntervalMinutes: "15" });
    });

    it("groupRegras junta regras semanais iguais (exceto o dia) numa janela e mantém as diferentes separadas", () => {
      const rows = groupRegras([
        rule(1), rule(3), rule(5),
        rule(2, { startTime: "13:00", endTime: "17:00" }),
        rule(4, { slotIntervalMinutes: 30 }),
        rule(0, { slotCapacity: 3 }),
      ]);
      expect(rows.map((r) => r.weekdays)).toEqual([[1, 3, 5], [2], [4], [0]]);
      expect(rows[0]).toMatchObject({ kind: "WEEKLY", startTime: "08:00", endTime: "12:00", slotIntervalMinutes: "15", slotCapacity: "", dailyCapacity: "" });
      expect(rows[3].slotCapacity).toBe("3");
    });

    it("groupRegras ordena os dias da janela e não repete dia; datas específicas ficam uma por janela", () => {
      const rows = groupRegras([
        rule(5), rule(1), rule(1),
        rule(0, { kind: "DATE", weekday: null, date: "2026-11-02" }),
        rule(0, { kind: "DATE", weekday: null, date: "2026-11-03" }),
      ]);
      expect(rows).toHaveLength(3);
      expect(rows[0].weekdays).toEqual([1, 5]);
      expect(rows.slice(1).map((r) => [r.kind, r.date, r.weekdays])).toEqual([["DATE", "2026-11-02", []], ["DATE", "2026-11-03", []]]);
    });

    it("rowToRegraInputs/expandRows geram 1 regra por dia (ordenadas) com os mesmos horários, intervalo e vagas", () => {
      const row = { ...emptyRuleRow("WEEKLY", [5, 1, 3]), slotIntervalMinutes: "20", slotCapacity: "4" };
      expect(rowToRegraInputs(row)).toEqual([1, 3, 5].map((weekday) => (
        { kind: "WEEKLY", weekday, startTime: "08:00", endTime: "12:00", slotIntervalMinutes: 20, slotCapacity: 4, dailyCapacity: null }
      )));
      const date = { ...emptyRuleRow("DATE"), date: "2026-11-02" };
      expect(expandRows([row, date])).toHaveLength(4);
      expect(rowToRegraInputs(date)).toEqual([
        { kind: "DATE", date: "2026-11-02", startTime: "08:00", endTime: "12:00", slotIntervalMinutes: 15, slotCapacity: null, dailyCapacity: null },
      ]);
      expect(expandedCount([row, date])).toBe(4);
    });

    it("carregar e salvar é uma ida e volta estável (mesmas regras, mesma janela)", () => {
      const regras = [rule(1), rule(2), rule(3, { startTime: "14:00", endTime: "18:00", slotIntervalMinutes: 10 })];
      const back = expandRows(groupRegras(regras));
      expect(back).toEqual(regras.map((r) => ({
        kind: "WEEKLY", weekday: r.weekday, startTime: r.startTime, endTime: r.endTime,
        slotIntervalMinutes: r.slotIntervalMinutes, slotCapacity: null, dailyCapacity: null,
      })));
    });

    it("findOverlaps avalia por dia expandido: janelas de vários dias colidem se compartilham algum dia e se cruzam", () => {
      const rows = [
        { ...emptyRuleRow("WEEKLY", [1, 2, 3]), startTime: "08:00", endTime: "12:00" },
        { ...emptyRuleRow("WEEKLY", [3, 4]), startTime: "11:00", endTime: "13:00" },
        { ...emptyRuleRow("WEEKLY", [4, 5]), startTime: "08:00", endTime: "12:00" },
        { ...emptyRuleRow("WEEKLY", [1]), startTime: "12:00", endTime: "14:00" },
        { ...emptyRuleRow("DATE"), date: "2026-11-02", startTime: "08:00", endTime: "12:00" },
        { ...emptyRuleRow("DATE"), date: "2026-11-02", startTime: "09:00", endTime: "10:00" },
      ];
      // 0 x 1 compartilham a quarta e se cruzam (11–12); 1 x 2 compartilham a quinta e se cruzam (11–12);
      // 0 x 3 (segunda) só encostam em 12:00; semanal nunca colide com data; datas iguais colidem (4 x 5).
      expect([...findOverlaps(rows)].sort()).toEqual([0, 1, 2, 4, 5]);
    });

    it("findOverlaps ignora janela sem dias, sem data ou com horário inválido", () => {
      const rows = [
        { ...emptyRuleRow("WEEKLY", []), startTime: "08:00", endTime: "12:00" },
        { ...emptyRuleRow("WEEKLY", [1]), startTime: "08:00", endTime: "12:00" },
        { ...emptyRuleRow("DATE"), date: "", startTime: "08:00", endTime: "12:00" },
        { ...emptyRuleRow("DATE"), date: "", startTime: "08:00", endTime: "12:00" },
        { ...emptyRuleRow("WEEKLY", [1]), startTime: "10:00", endTime: "09:00" },
      ];
      expect(findOverlaps(rows).size).toBe(0);
    });

    it("ruleRowLabel descreve os dias da janela ou a data", () => {
      expect(ruleRowLabel(emptyRuleRow("WEEKLY", [1, 3]))).toBe("semanal de Segunda-feira, Quarta-feira");
      expect(ruleRowLabel(emptyRuleRow("WEEKLY", []))).toBe("semanal de nenhum dia");
      expect(ruleRowLabel({ ...emptyRuleRow("DATE"), date: "2026-11-02" })).toBe("da data 2026-11-02");
      expect(ruleRowLabel(emptyRuleRow("DATE"))).toBe("da data sem data");
    });
  });

  it("validateRuleRow e validateBlockRow checam dias, horários e o intervalo obrigatório", () => {
    expect(validateRuleRow({ ...emptyRuleRow(), startTime: "10:00", endTime: "09:00" }).endTime).toMatch(/depois do início/);
    expect(validateRuleRow({ ...emptyRuleRow(), slotIntervalMinutes: "2" }).slotIntervalMinutes).toBeDefined();
    expect(validateRuleRow({ ...emptyRuleRow(), slotIntervalMinutes: "721" }).slotIntervalMinutes).toBe("Entre 5 e 720");
    expect(validateRuleRow({ ...emptyRuleRow(), slotIntervalMinutes: "" }).slotIntervalMinutes).toBe("Informe o intervalo");
    expect(validateRuleRow({ ...emptyRuleRow(), slotIntervalMinutes: "5" }).slotIntervalMinutes).toBeUndefined();
    expect(validateRuleRow({ ...emptyRuleRow("WEEKLY", []) }).weekdays).toBe("Marque ao menos um dia");
    expect(validateRuleRow(emptyRuleRow())).toEqual({});
    expect(validateRuleRow({ ...emptyRuleRow("DATE") }).date).toBeDefined();
    expect(validateBlockRow({ date: "2026-12-25", allDay: true, startTime: "", endTime: "", reason: "" })).toEqual({});
    expect(validateBlockRow({ date: "2026-12-25", allDay: false, startTime: "", endTime: "10:00", reason: "" }).startTime).toBeDefined();
  });

  describe("bloqueios com intervalo de datas (DDSGA-30)", () => {
    const row = (p: Partial<BlockRow> = {}): BlockRow => ({ date: "2026-12-24", endDate: "", allDay: true, startTime: "", endTime: "", reason: "", ...p });

    it("blockRowDays conta 1 dia sem data final e os dias inclusivos com ela", () => {
      expect(blockRowDays(row())).toBe(1);
      expect(blockRowDays(row({ endDate: "2026-12-24" }))).toBe(1);
      expect(blockRowDays(row({ endDate: "2026-12-26" }))).toBe(3);
      expect(blockRowDays(row({ date: "", endDate: "2026-12-26" }))).toBe(0);
      expect(blockRowDays(row({ endDate: "2026-12-20" }))).toBe(0);
    });

    it("rowsToBloqueioInputs expande o período em um bloqueio por dia, atravessando mês e ano", () => {
      const out = rowsToBloqueioInputs([row({ date: "2026-12-30", endDate: "2027-01-02", reason: " Recesso " })]);
      expect(out.map((b) => b.date)).toEqual(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-02"]);
      expect(out.every((b) => b.startTime === null && b.endTime === null && b.reason === "Recesso")).toBe(true);
    });

    it("rowsToBloqueioInputs mantém a faixa de horário em todos os dias e não muda linhas de um dia", () => {
      const out = rowsToBloqueioInputs([row({ endDate: "2026-12-25", allDay: false, startTime: "08:00", endTime: "12:00" }), row({ date: "2026-03-08" })]);
      expect(out).toHaveLength(3);
      expect(out[0]).toMatchObject({ date: "2026-12-24", startTime: "08:00", endTime: "12:00" });
      expect(out[2]).toMatchObject({ date: "2026-03-08", startTime: null });
    });

    it("a expansão não pula nem repete dia na virada do horário de verão", () => {
      const dias = rowsToBloqueioInputs([row({ date: "2026-10-30", endDate: "2026-11-03" })]).map((b) => b.date);
      expect(dias).toEqual(["2026-10-30", "2026-10-31", "2026-11-01", "2026-11-02", "2026-11-03"]);
    });

    it("bloqueiosToRows reagrupa dias consecutivos iguais e separa quando muda horário, motivo ou há lacuna", () => {
      const b = (date: string, extra: Partial<Bloqueio> = {}): Bloqueio => ({ date, startTime: null, endTime: null, reason: "Recesso", ...extra } as Bloqueio);
      const rows = bloqueiosToRows([
        b("2026-12-26"), b("2026-12-24"), b("2026-12-25"),
        b("2026-12-28"),
        b("2026-12-29", { reason: "Outro" }),
        b("2026-12-30", { startTime: "08:00", endTime: "10:00" }),
      ]);
      expect(rows.map((r) => [r.date, r.endDate])).toEqual([
        ["2026-12-24", "2026-12-26"], ["2026-12-28", ""], ["2026-12-29", ""], ["2026-12-30", ""],
      ]);
    });

    it("salvar e recarregar preserva o período (ida e volta)", () => {
      const original = [row({ date: "2026-12-24", endDate: "2026-12-26", reason: "Recesso" })];
      const apiShape = rowsToBloqueioInputs(original) as unknown as Bloqueio[];
      expect(bloqueiosToRows(apiShape).map((r) => [r.date, r.endDate, r.reason])).toEqual([["2026-12-24", "2026-12-26", "Recesso"]]);
    });

    it("validateBlockRow recusa data final anterior, inválida ou período maior que o teto", () => {
      expect(validateBlockRow(row({ endDate: "2026-12-26" }))).toEqual({});
      expect(validateBlockRow(row({ endDate: "2026-12-20" })).endDate).toMatch(/igual ou depois/);
      expect(validateBlockRow(row({ endDate: "26/12/2026" })).endDate).toBe("Data final inválida");
      expect(validateBlockRow(row({ date: "2026-01-01", endDate: "2030-01-01" })).endDate).toMatch(/no máximo/);
    });

    it("countBloqueios soma os dias de todas as linhas (é o que conta no teto da API)", () => {
      expect(countBloqueios([row({ endDate: "2026-12-26" }), row({ date: "2027-01-05" })])).toBe(4);
    });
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

  describe("ação da regra: inelegível ou alerta (DDSGA-32)", () => {
    const questionario = (regras: Questionario["regras"]): Questionario => ({
      id: 1, version: 2, status: "PUBLISHED", title: null, publishedAt: null,
      perguntas: [{ key: "peso", text: "Peso", helpText: null, type: "NUMBER", required: true, opcoes: [] }],
      regras,
    });

    it("regra sem `action` (antiga ou de backend sem suporte) é lida como INELIGIBLE e o corpo não ganha o campo", () => {
      const draft = questionnaireToDraft(questionario([{ perguntaKey: "peso", operator: "LT", value: 50, description: null }]));
      expect(draft.rules[0].action).toBe("INELIGIBLE");
      expect(draftToInput(draft).regras[0]).not.toHaveProperty("action");
    });

    it("regra ALERT faz a ida e volta e envia `action: ALERT`", () => {
      const draft = questionnaireToDraft(questionario([{ perguntaKey: "peso", operator: "LT", value: 50, description: "atenção", action: "ALERT" }]));
      expect(draft.rules[0].action).toBe("ALERT");
      expect(draftToInput(draft).regras).toEqual([{ perguntaKey: "peso", operator: "LT", value: 50, description: "atenção", action: "ALERT" }]);
    });

    it("regras com ações diferentes convivem no mesmo questionário", () => {
      const draft = questionnaireToDraft(questionario([
        { perguntaKey: "peso", operator: "LT", value: 50, description: null, action: "INELIGIBLE" },
        { perguntaKey: "peso", operator: "GT", value: 150, description: null, action: "ALERT" },
      ]));
      expect(draftToInput(draft).regras.map((x) => x.action)).toEqual([undefined, "ALERT"]);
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

    it("política de e-mail: default histórico, round-trip e payload com os dois campos", () => {
      const f = toForm(agenda);
      expect(f).toMatchObject({ donorEmailMode: "REQUIRED", confirmationMode: "EMAIL_CONFIRM" });
      expect(toForm(null)).toMatchObject({ donorEmailMode: "REQUIRED", confirmationMode: "EMAIL_CONFIRM" });
      expect(toPayload(f)).toMatchObject({ donorEmailMode: "REQUIRED", confirmationMode: "EMAIL_CONFIRM" });
      const off = toForm(makeAgenda({ donorEmailMode: "OFF", confirmationMode: "NOTIFY_ONLY", requiredFields: { cpf: "REQUIRED" } }));
      expect(toPayload(off)).toMatchObject({ donorEmailMode: "OFF", confirmationMode: "NOTIFY_ONLY", requiredFields: { cpf: "REQUIRED" } });
    });

    it.each([
      ["REQUIRED", "EMAIL_CONFIRM", "EMAIL_CONFIRM", false],
      ["REQUIRED", "NOTIFY_ONLY", "NOTIFY_ONLY", false],
      ["OPTIONAL", "NOTIFY_ONLY", "NOTIFY_ONLY", true],
      ["OPTIONAL", "EMAIL_CONFIRM", "NOTIFY_ONLY", true],
      ["OFF", "NOTIFY_ONLY", "NOTIFY_ONLY", true],
      ["OFF", "EMAIL_CONFIRM", "NOTIFY_ONLY", true],
    ] as const)("e-mail %s + %s => confirmação efetiva %s; CPF forçado obrigatório: %s", (email, confirm, effective, cpfForced) => {
      const f = { ...toForm(agenda), donorEmailMode: email, confirmationMode: confirm, requiredFields: { ...toForm(agenda).requiredFields, cpf: "OFF" as const } };
      expect(effectivePolicy(f)).toEqual({ donorEmailMode: email, confirmationMode: effective });
      const payload = toPayload(f);
      expect(payload.confirmationMode).toBe(effective);
      expect(payload.requiredFields.cpf).toBe(cpfForced ? "REQUIRED" : undefined);
      expect(effectiveChoice(f, "cpf")).toBe(cpfForced ? "REQUIRED" : "OFF");
    });

    it("sem e-mail obrigatório o CPF não fica opcional nem some do payload, mesmo marcado como opcional", () => {
      const f = { ...toForm(agenda), donorEmailMode: "OPTIONAL" as const, confirmationMode: "NOTIFY_ONLY" as const, requiredFields: { ...toForm(agenda).requiredFields, cpf: "OPTIONAL" as const } };
      expect(toPayload(f).requiredFields.cpf).toBe("REQUIRED");
      expect(validateAgendaForm({ ...f, status: "ACTIVE" })).toEqual({});
    });

    it("validateAgendaForm acusa EMAIL_CONFIRM sem e-mail obrigatório (estado inconsistente) em confirmationMode", () => {
      const bad = { ...toForm(agenda), donorEmailMode: "OPTIONAL" as const, confirmationMode: "EMAIL_CONFIRM" as const };
      expect(validateAgendaForm(bad).confirmationMode).toMatch(/exige o e-mail/);
      expect(validateAgendaForm({ ...bad, donorEmailMode: "REQUIRED" })).not.toHaveProperty("confirmationMode");
    });

    it("valida os campos da agenda (sem intervalo nem textos de consentimento: não são mais da agenda)", () => {
      const f = { ...toForm(agenda), name: "", slotCapacity: "0", minAge: "30", maxAge: "20" };
      expect(Object.keys(validateAgendaForm(f))).toEqual(expect.arrayContaining(["name", "slotCapacity", "maxAge"]));
      expect(validateAgendaForm({ ...toForm(agenda), status: "ACTIVE" })).toEqual({});
    });

    it("formulário e payload não têm mais intervalo geral nem campos de consentimento", () => {
      const form = toForm(agenda);
      const payload = toPayload(form);
      for (const k of ["slotIntervalMinutes", "privacyNotice", "consentVersion", "healthConsentText", "guardianConsentText"]) {
        expect(form).not.toHaveProperty(k);
        expect(payload).not.toHaveProperty(k);
        expect(FIELD_ORDER).not.toContain(k);
        expect(stepOfField(k)).toBeUndefined();
      }
      expect(Object.keys(payload).sort()).toEqual([
        "acceptsMinors", "confirmRequestBody", "confirmRequestSubject", "confirmationMode", "confirmedBody", "confirmedSubject", "dailyCapacity", "description",
        "donorEmailMode", "instructions", "maxAdvanceDays", "maxAge", "minAdvanceMinutes", "minAge",
        "name", "requiredFields", "serviceId", "slotCapacity", "slug", "status", "timezone", "unitId",
      ]);
    });

    describe("textos de e-mail por agenda", () => {
      const NULLS = { confirmRequestSubject: null, confirmRequestBody: null, confirmedSubject: null, confirmedBody: null };

      it("toForm: null vira vazio; payload: vazio/espaços vira null, texto vai com trim", () => {
        expect(toForm(null)).toMatchObject({ confirmRequestSubject: "", confirmRequestBody: "", confirmedSubject: "", confirmedBody: "" });
        expect(toPayload(toForm(agenda))).toMatchObject(NULLS);
        const f = { ...toForm(agenda), confirmRequestSubject: "  Confirme {agenda}  ", confirmRequestBody: "   ", confirmedBody: "Olá {nome}" };
        expect(toPayload(f)).toMatchObject({ confirmRequestSubject: "Confirme {agenda}", confirmRequestBody: null, confirmedSubject: null, confirmedBody: "Olá {nome}" });
        const round = toForm(makeAgenda({ confirmedSubject: "Ok {agenda}" }));
        expect(round.confirmedSubject).toBe("Ok {agenda}");
      });

      it("e-mail que a política não envia vai null e não é validado (A só com EMAIL_CONFIRM; B só se o e-mail é coletado)", () => {
        const texts = { confirmRequestBody: "Oi {nome}", confirmedBody: "Oi {prazo}" };
        const notify = { ...toForm(agenda), ...texts, donorEmailMode: "OPTIONAL" as const, confirmationMode: "NOTIFY_ONLY" as const };
        expect(emailTemplatesShown(notify)).toEqual({ confirmRequest: false, confirmed: true });
        expect(Object.keys(emailTemplateErrors(notify))).toEqual(["confirmedBody"]);
        expect(toPayload(notify)).toMatchObject({ confirmRequestBody: null, confirmedBody: "Oi {prazo}" });
        const off = { ...notify, donorEmailMode: "OFF" as const };
        expect(emailTemplatesShown(off)).toEqual({ confirmRequest: false, confirmed: false });
        expect(emailTemplateErrors(off)).toEqual({});
        expect(toPayload(off)).toMatchObject(NULLS);
      });

      it("variável desconhecida e tamanho acusam erro no campo; {nome} é inválido no pedido; {link} é inválido no assunto", () => {
        const f = { ...toForm(agenda), confirmRequestBody: "Olá {nome}, veja {link}", confirmedBody: "Olá {nome} {agenda} {data_hora} {link}" };
        const errs = validateAgendaForm(f);
        expect(errs.confirmRequestBody).toMatch(/\{nome\}/);
        expect(errs).not.toHaveProperty("confirmedBody");
        expect(validateAgendaForm({ ...f, confirmRequestBody: "Veja {prazo} {link}" })).toEqual({});
        expect(validateAgendaForm({ ...f, confirmRequestBody: "", confirmRequestSubject: "Veja {link}" }).confirmRequestSubject).toMatch(/\{link\}/);
        expect(validateAgendaForm({ ...f, confirmRequestBody: "", confirmedSubject: "Oi {nome} {agenda} {data_hora}" })).toEqual({});
        // {} e {{x}} são literais (mesma tokenização do back).
        expect(validateAgendaForm({ ...f, confirmRequestBody: "{} {{nome}}" })).toEqual({});
        expect(validateAgendaForm({ ...f, confirmRequestBody: "", confirmedSubject: "x".repeat(151) }).confirmedSubject).toBe("Até 150 caracteres");
        expect(validateAgendaForm({ ...f, confirmRequestBody: "x".repeat(1001) }).confirmRequestBody).toBe("Até 1000 caracteres");
        expect(validateAgendaForm({ ...f, confirmRequestBody: "", confirmedBody: "x".repeat(5000) })).toEqual({});
        expect(validateAgendaForm({ ...f, confirmRequestBody: "", confirmedBody: "x".repeat(5001) }).confirmedBody).toBe("Até 5000 caracteres");
      });

      it.each(["http://a.com", "HTTPS://a.com", "veja www.a.com", "mailto:a@b.c", "TEL:123"])("URL literal %j é recusada em assunto e corpo", (text) => {
        const errs = validateAgendaForm({ ...toForm(agenda), confirmRequestSubject: text, confirmedBody: text });
        expect(errs.confirmRequestSubject).toMatch(/Não escreva endereços/);
        expect(errs.confirmedBody).toMatch(/use \{link\}/);
        expect(validateAgendaForm({ ...toForm(agenda), confirmedBody: "Acesse {link} (www sem ponto, http sem barras)" })).toEqual({});
      });

      it.each(["\u200B", "\u200F", "\u202A", "\u202E", "\u2060", "\u2066", "\u2069", "\uFEFF"])("caractere invisível %j é recusado", (ch) => {
        const errs = validateAgendaForm({ ...toForm(agenda), confirmRequestSubject: `Oi${ch}x`, confirmedBody: `a${ch}b` });
        expect(errs.confirmRequestSubject).toMatch(/invisíveis/);
        expect(errs.confirmedBody).toMatch(/invisíveis/);
      });

      it("quebra de linha no assunto é recusada; no corpo é permitida", () => {
        const errs = validateAgendaForm({ ...toForm(agenda), confirmedSubject: "a\nb", confirmedBody: "a\nb" });
        expect(errs.confirmedSubject).toMatch(/quebra de linha/);
        expect(errs).not.toHaveProperty("confirmedBody");
      });

      it("os 4 campos pertencem à etapa 5 e estão em FIELD_ORDER", () => {
        for (const k of ["confirmRequestSubject", "confirmRequestBody", "confirmedSubject", "confirmedBody"]) {
          expect(stepOfField(k)).toBe(4);
          expect(FIELD_ORDER).toContain(k);
        }
      });
    });

    it("mapeia campo -> etapa e filtra erros da etapa; todo campo de etapa está em FIELD_ORDER", () => {
      expect(stepOfField("slug")).toBe(0);
      expect(stepOfField("instructions")).toBe(0);
      expect(stepOfField("maxAdvanceDays")).toBe(1);
      expect(stepOfField("requiredFields.cpf")).toBe(4);
      expect(stepOfField("donorEmailMode")).toBe(4);
      expect(stepOfField("confirmationMode")).toBe(4);
      expect(stepOfField("status")).toBe(6);
      expect(stepOfField("nada")).toBeUndefined();
      expect(pickStepErrors({ name: "x", slotCapacity: "y" }, 0)).toEqual({ name: "x" });
      for (const fields of Object.values(WIZARD_STEP_FIELDS)) for (const k of fields) expect(FIELD_ORDER).toContain(k);
    });
  });

  describe("consentErrorMessage", () => {
    it("ativação recusada por consentimento global: junta as mensagens dos campos e manda para Admin > Configurações", () => {
      const e = new ApiError("Dados inválidos", 400, "VALIDATION_ERROR", {
        privacyNotice: "Agenda ativa exige o aviso de privacidade global (Admin > Configurações)",
        healthConsentText: "Agenda ativa com questionário exige o consentimento de dados de saúde global (Admin > Configurações)",
      });
      const msg = consentErrorMessage(e);
      expect(msg).toMatch(/aviso de privacidade global/);
      expect(msg).toMatch(/consentimento de dados de saúde global/);
      expect(msg).toMatch(/somente administrador/);
    });

    it("CONSENT_OUTDATED, 409 e 422 do PUT global têm mensagem própria; outros erros devolvem null", () => {
      expect(consentErrorMessage(new ApiError("x", 409, "CONSENT_OUTDATED"))).toMatch(/atualizado por um administrador/);
      expect(consentErrorMessage(new ApiError("x", 409, "CONSENT_CONFIG_CONFLICT"))).toMatch(/rascunho local é mantido/);
      expect(consentErrorMessage(new ApiError("Há agendas ativas que dependem destes textos", 422, "CONSENT_REQUIRED_BY_ACTIVE_AGENDAS")))
        .toMatch(/Há agendas ativas que dependem destes textos\. Configure/);
      expect(consentErrorMessage(new ApiError("Já existe", 409, "SLUG_TAKEN", { slug: "Em uso" }))).toBeNull();
      expect(consentErrorMessage(new Error("rede"))).toBeNull();
    });

    it("403 OPERATOR_NOT_IDENTIFIED e 503 CONSENT_MIGRATION_PENDING têm mensagem clara; 503 genérico não", () => {
      expect(consentErrorMessage(new ApiError("x", 403, "OPERATOR_NOT_IDENTIFIED"))).toMatch(/identificar o operador.*entre novamente/);
      expect(consentErrorMessage(new ApiError("x", 503, "CONSENT_MIGRATION_PENDING"))).toMatch(/sendo migrado/);
      expect(consentErrorMessage(new ApiError("x", 503))).toBeNull();
    });
  });

  it("todayKey/formatTime usam o fuso informado", () => {
    const now = new Date("2026-11-03T01:30:00Z");
    expect(todayKey(now, "America/Sao_Paulo")).toBe("2026-11-02");
    expect(todayKey(now, "UTC")).toBe("2026-11-03");
    expect(formatTime("2026-11-03T12:30:00Z", "America/Sao_Paulo")).toBe("09:30");
  });
});
