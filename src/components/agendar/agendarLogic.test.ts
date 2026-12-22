import { describe, it, expect } from "vitest";
import { ApiError } from "@/lib/apiClient";
import {
  addDays, ageOn, buildBookingInput, dayWindow, describeBookingError, donorPrefillPatch, emptyForm, hasNextWindow, needsGuardian, profileSaveStatus, slotAvailabilityLabel, isLowAvailability,
  todayInTz, validateForm, type FormState,
} from "./agendarLogic";
import { makePublicAgenda } from "./testFixtures";

const SLOT = "2026-11-20T13:00:00.000Z";
const DAY = "2026-11-20";
const filled = (p: Partial<FormState> = {}): FormState => ({ ...emptyForm(), name: "Maria da Silva", email: "maria@exemplo.com", consent: true, ...p });

describe("datas", () => {
  it("hoje no fuso da agenda (não no do navegador)", () => {
    // 02:00 UTC de 21/11 ainda é 20/11 em São Paulo (UTC-3)
    expect(todayInTz("America/Sao_Paulo", new Date("2026-11-21T02:00:00Z"))).toBe("2026-11-20");
    expect(todayInTz("Fuso/Invalido", new Date("2026-11-21T02:00:00Z"))).toBe("2026-11-21");
  });

  it("janelas de até 31 dias dentro de maxAdvanceDays", () => {
    expect(dayWindow("2026-11-01", 90, 0)).toEqual({ from: "2026-11-01", to: "2026-12-01" });
    expect(dayWindow("2026-11-01", 90, 1)).toEqual({ from: "2026-12-02", to: "2027-01-01" });
    expect(dayWindow("2026-11-01", 10, 0)).toEqual({ from: "2026-11-01", to: "2026-11-11" });
    expect(dayWindow("2026-11-01", 10, 1)).toBeNull();
    expect(hasNextWindow(10, 0)).toBe(false);
    expect(hasNextWindow(90, 0)).toBe(true);
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });

  it("idade em anos completos no dia do horário", () => {
    expect(ageOn("2008-11-21", "2026-11-20")).toBe(17);
    expect(ageOn("2008-11-20", "2026-11-20")).toBe(18);
    expect(ageOn("lixo", "2026-11-20")).toBeNull();
  });

  it("mostra 'restantes de total' com singular/plural e destaca poucas vagas", () => {
    expect(slotAvailabilityLabel(2, 5)).toBe("2 de 5 vagas");
    expect(slotAvailabilityLabel(1, 1)).toBe("1 de 1 vaga");
    expect(slotAvailabilityLabel(4, 3)).toBe("4 de 4 vagas");
    expect(isLowAvailability(1)).toBe(true);
    expect(isLowAvailability(3)).toBe(true);
    expect(isLowAvailability(4)).toBe(false);
    expect(isLowAvailability(0)).toBe(false);
  });

});

describe("validateForm: formulário por política da agenda", () => {
  it("e-mail REQUIRED exige e valida; OPTIONAL aceita vazio; OFF nem existe", () => {
    const req = makePublicAgenda();
    expect(validateForm(req, filled({ email: "" }), DAY, true).email).toBe("Informe seu e-mail");
    expect(validateForm(req, filled({ email: "x" }), DAY, true).email).toBe("E-mail inválido");
    const opt = makePublicAgenda({ fields: { name: "REQUIRED", email: "OPTIONAL", cpf: "REQUIRED" }, confirmation: "NOTIFY_ONLY" });
    expect(validateForm(opt, filled({ email: "", cpf: "529.982.247-25" }), DAY, true).email).toBeUndefined();
    expect(validateForm(opt, filled({ email: "invalido", cpf: "529.982.247-25" }), DAY, true).email).toBe("E-mail inválido");
    const off = makePublicAgenda({ fields: { name: "REQUIRED", email: "OFF", cpf: "REQUIRED" }, confirmation: "NOTIFY_ONLY" });
    expect(validateForm(off, filled({ email: "", cpf: "529.982.247-25" }), DAY, true)).toEqual({});
  });

  it("telefone, CPF e nascimento conforme requiredFields; CPF com dígito verificador", () => {
    const a = makePublicAgenda({ fields: { name: "REQUIRED", email: "REQUIRED", phone: "REQUIRED", cpf: "OPTIONAL", birthDate: "REQUIRED" } });
    const e = validateForm(a, filled(), DAY, true);
    expect(e.phone).toBe("Informe seu telefone");
    expect(e.birthDate).toBe("Informe sua data de nascimento");
    expect(e.cpf).toBeUndefined();
    expect(validateForm(a, filled({ cpf: "111.111.111-11", phone: "(11) 91234-5678", birthDate: "1990-01-01" }), DAY, true).cpf).toBe("CPF inválido");
    expect(validateForm(a, filled({ cpf: "529.982.247-25", phone: "(11) 91234-5678", birthDate: "1990-01-01" }), DAY, true)).toEqual({});
    expect(validateForm(a, filled({ phone: "123", birthDate: "1990-01-01" }), DAY, true).phone).toBe("Telefone inválido");
  });

  it("nome só com letras", () => {
    const a = makePublicAgenda();
    expect(validateForm(a, filled({ name: "R2D2" }), DAY, true).name).toBeTruthy();
    expect(validateForm(a, filled({ name: "A" }), DAY, true).name).toBeTruthy();
    expect(validateForm(a, filled({ name: "José d'Ávila-Neto" }), DAY, true).name).toBeUndefined();
  });

  it("consentimento do aviso, de saúde e do responsável", () => {
    const a = makePublicAgenda({
      requiresHealthConsent: true, healthConsentText: "Saúde", acceptsMinors: true, guardianConsentText: "Responsável", minAge: 16, maxAge: 69,
      fields: { name: "REQUIRED", email: "REQUIRED", birthDate: "REQUIRED" },
    });
    const e = validateForm(a, filled({ consent: false, birthDate: "2009-06-01" }), DAY, true);
    expect(e.consent).toBeTruthy();
    expect(e.healthConsent).toBeTruthy();
    expect(e.guardianConsent).toBeTruthy();
    expect(needsGuardian(a, "2009-06-01", DAY)).toBe(true);
    expect(needsGuardian(a, "1990-06-01", DAY)).toBe(false);
    // adulto não precisa do responsável
    expect(validateForm(a, filled({ birthDate: "1990-06-01", healthConsent: true }), DAY, true)).toEqual({});
  });

  it("faixa etária pública antecipa a inelegibilidade", () => {
    const a = makePublicAgenda({ minAge: 18, maxAge: 60, fields: { name: "REQUIRED", email: "REQUIRED", birthDate: "REQUIRED" } });
    expect(validateForm(a, filled({ birthDate: "2015-01-01" }), DAY, true).birthDate).toMatch(/faixa etária/);
    expect(validateForm(a, filled({ birthDate: "1950-01-01" }), DAY, true).birthDate).toMatch(/faixa etária/);
    expect(validateForm(a, filled({ birthDate: "1990-01-01" }), DAY, true).birthDate).toBeUndefined();
  });

  it("questionário: obrigatórias e tipos", () => {
    const a = makePublicAgenda({
      questionario: {
        version: 1, title: null,
        perguntas: [
          { key: "peso", text: "Peso", type: "NUMBER", required: true, opcoes: [] },
          { key: "jejum", text: "Em jejum?", type: "BOOLEAN", required: true, opcoes: [] },
          { key: "obs", text: "Observação", type: "TEXT", required: false, opcoes: [] },
        ],
      },
    });
    const e = validateForm(a, filled(), DAY, true);
    expect(e["q:peso"]).toBeTruthy();
    expect(e["q:jejum"]).toBeTruthy();
    expect(e["q:obs"]).toBeUndefined();
    expect(validateForm(a, filled({ answers: { peso: "abc", jejum: "false" } }), DAY, true)["q:peso"]).toBe("Informe um número");
  });

  it("CAPTCHA exigido enquanto não houver token", () => {
    const a = makePublicAgenda({ requiresCaptcha: true });
    expect(validateForm(a, filled(), DAY, false).captcha).toBeTruthy();
    expect(validateForm(a, filled(), DAY, true).captcha).toBeUndefined();
  });
});

describe("buildBookingInput", () => {
  it("só envia chaves que a agenda pede, em dígitos, e omite vazios", () => {
    const a = makePublicAgenda({ fields: { name: "REQUIRED", email: "OFF", cpf: "REQUIRED", phone: "OPTIONAL" }, confirmation: "NOTIFY_ONLY", requiresCaptcha: true });
    const body = buildBookingInput(a, filled({ email: "x@y.com", cpf: "529.982.247-25", phone: "" }), SLOT, DAY, "tok");
    expect(body.donor).toEqual({ name: "Maria da Silva", cpf: "52998224725" });
    expect(body.captchaToken).toBe("tok");
    expect(body.consent).toBe(true);
    expect(body.consentVersion).toBe("G-3");
    expect(body).not.toHaveProperty("contact_ref");
    expect(body).not.toHaveProperty("healthConsent");
    expect(body).not.toHaveProperty("guardianConsent");
  });

  it("tipa as respostas e inclui os consentimentos aplicáveis; honeypot só se preenchido", () => {
    const a = makePublicAgenda({
      requiresHealthConsent: true, acceptsMinors: true, fields: { name: "REQUIRED", email: "REQUIRED", birthDate: "REQUIRED" },
      questionario: {
        version: 1, title: null,
        perguntas: [
          { key: "peso", text: "Peso", type: "NUMBER", required: true, opcoes: [] },
          { key: "jejum", text: "Jejum", type: "BOOLEAN", required: true, opcoes: [] },
          { key: "multi", text: "Multi", type: "MULTI_CHOICE", required: false, opcoes: [{ value: "a", label: "A" }, { value: "b", label: "B" }] },
          { key: "vazia", text: "Vazia", type: "TEXT", required: false, opcoes: [] },
        ],
      },
    });
    const form = filled({ birthDate: "2009-06-01", healthConsent: true, guardianConsent: true, answers: { peso: "70.5", jejum: "true", multi: ["a"] } });
    const body = buildBookingInput(a, form, SLOT, DAY, null);
    expect(body.answers).toEqual({ peso: 70.5, jejum: true, multi: ["a"] });
    expect(body.healthConsent).toBe(true);
    expect(body.guardianConsent).toBe(true);
    expect(buildBookingInput(a, { ...form, contact_ref: "http://spam" }, SLOT, DAY, null).contact_ref).toBe("http://spam");
  });
});

describe("describeBookingError", () => {
  const api = (status: number, code?: string, fields?: Record<string, string>, retry?: number) => new ApiError("msg do servidor", status, code, fields, retry);

  it("mapeia cada código do back para uma ação do front", () => {
    expect(describeBookingError(api(409, "CONSENT_OUTDATED")).kind).toBe("consent");
    expect(describeBookingError(api(409, "ALREADY_BOOKED")).kind).toBe("booked");
    expect(describeBookingError(api(403, "CAPTCHA_FAILED")).kind).toBe("captcha");
    expect(describeBookingError(api(400, "CAPTCHA_FAILED")).kind).toBe("captcha");
    expect(describeBookingError(api(503, "CAPTCHA_UNAVAILABLE")).kind).toBe("captcha_unavailable");
    expect(describeBookingError(api(409, "AGENDA_CHANGED")).kind).toBe("agenda_changed");
    expect(describeBookingError(api(409, "SLOT_FULL")).kind).toBe("slot");
    expect(describeBookingError(api(400, "INVALID_SLOT", { slotStart: "x" })).kind).toBe("slot");
    expect(describeBookingError(api(422, "INELIGIBLE")).kind).toBe("ineligible");
    expect(describeBookingError(api(503, "SERVICE_UNAVAILABLE")).kind).toBe("unavailable");
    expect(describeBookingError(new TypeError("Failed to fetch")).kind).toBe("network");
  });

  it("429 mostra o tempo de espera do Retry-After", () => {
    expect(describeBookingError(api(429, "RATE_LIMITED", undefined, 90)).message).toContain("2 minutos");
    expect(describeBookingError(api(429, "RATE_LIMITED", undefined, 30)).message).toContain("30 segundos");
    expect(describeBookingError(api(429, "RATE_LIMITED")).message).toContain("alguns instantes");
  });

  it("400 com fields vira erros por campo do formulário", () => {
    const info = describeBookingError(api(400, "VALIDATION_ERROR", { "donor.cpf": "CPF inválido", "answers.peso": "Número", guardianConsent: "Menor" }));
    expect(info.kind).toBe("validation");
    expect(info.fields).toEqual({ cpf: "CPF inválido", "q:peso": "Número", guardianConsent: "Menor" });
  });

  it("não vaza a mensagem crua do servidor em erros desconhecidos", () => {
    expect(describeBookingError(api(500, "BOOM")).message).not.toContain("msg do servidor");
  });
});

describe("buildBookingInput: saveProfile", () => {
  const fields = { name: "REQUIRED", email: "REQUIRED", cpf: "OPTIONAL", birthDate: "OPTIONAL" } as const;
  const ag = makePublicAgenda({ donorProfileEnabled: true, fields });
  const f = { ...emptyForm(), name: "Ana Souza", email: "a@b.com", cpf: "529.982.247-25", birthDate: "1990-05-20", saveProfile: true };
  const build = (agenda: typeof ag, form: typeof f) => buildBookingInput(agenda, form, "2026-11-12T12:00:00Z", "2026-11-12", null);
  it("só envia quando elegível: flag, CPF, e-mail, nascimento e maior de 18", () => {
    expect(build(ag, f).saveProfile).toBe(true);
    expect("saveProfile" in build(ag, { ...f, saveProfile: false })).toBe(false);
    expect("saveProfile" in build(makePublicAgenda({ fields }), f)).toBe(false);
  });
  it.each([
    ["agenda sem nascimento", makePublicAgenda({ donorProfileEnabled: true, fields: { name: "REQUIRED", email: "REQUIRED", cpf: "OPTIONAL" } }), f, "no-birth-field"],
    ["sem data informada", ag, { ...f, birthDate: "" }, "need-birth"],
    ["menor de 18", ag, { ...f, birthDate: "2015-01-01" }, "minor"],
    ["sem CPF", ag, { ...f, cpf: "" }, "need-identity"],
    ["sem e-mail", ag, { ...f, email: "" }, "need-identity"],
    ["elegível", ag, f, "ok"],
  ])("profileSaveStatus: %s", (_n, agenda, form, status) => {
    expect(profileSaveStatus(agenda, form, "2026-11-12")).toBe(status);
    if (status !== "ok") expect("saveProfile" in build(agenda, form)).toBe(false);
  });
  it("emptyForm começa desmarcado", () => expect(emptyForm().saveProfile).toBe(false));
});

describe("donorPrefillPatch (cadastro recuperado / link da convocação)", () => {
  const completa = makePublicAgenda({ fields: { name: "REQUIRED", email: "REQUIRED", phone: "OPTIONAL", birthDate: "REQUIRED" } });

  it("nome aparado; telefone com DDI 55 vira nacional mascarado; nascimento YYYY-MM-DD", () => {
    expect(donorPrefillPatch(completa, { name: "  Ana  ", phone: "5579999887766", birthDate: "1990-01-02" }))
      .toEqual({ name: "Ana", phone: "(79) 99988-7766", birthDate: "1990-01-02" });
    expect(donorPrefillPatch(completa, { phone: "79999887766" })).toEqual({ phone: "(79) 99988-7766" });
  });

  it("só os campos que a agenda pede; vazio/inválido não entra", () => {
    expect(donorPrefillPatch(makePublicAgenda(), { name: "Ana", phone: "5579999887766", birthDate: "1990-01-02" })).toEqual({ name: "Ana" });
    expect(donorPrefillPatch(completa, { name: " ", phone: "", birthDate: "02/01/1990" })).toEqual({});
    expect(donorPrefillPatch(completa, { name: null, phone: null, birthDate: null })).toEqual({});
  });
});
