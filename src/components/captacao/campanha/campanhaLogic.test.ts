import { describe, it, expect } from "vitest";
import { ApiError } from "@/lib/apiClient";
import { toForm as toAgendaForm } from "../captacaoLogic";
import { describeCepFill, formatZip, mergeCepAddress } from "../addressLogic";
import { services, units } from "../testFixtures";
import {
  aggregateIndicators, barWidth, campanhaActionError, campanhaHref, clearedFieldErrors, diffPayload, errorsOfStep, errorsUpToStep, fieldId, firstErrorStep,
  addressPartsOf, GOALS_IN_USE_MESSAGE, HEALTH_CONSENT_REQUIRED_MESSAGE, isoToZonedLocal, offerNotice, periodLabel, parseCampanhaId, parseDecimal, parseInt0, prefillToAgendaForm, reviewWarnings, splitServerError, splitUrls,
  stepOfField, stepsWithErrors, clearPartnerPatch, currentInheritedAddress, inheritableAddress, locationTypePatch, selectPartnerPatch, unitAddressValues, unitPatch, withInheritedAddress, CAMPANHA_STEP_FIELDS, statusActions, suggestCode, summarizeForm, toForm, toPayload, validateCampanhaForm, zonedLocalToIso, type CampanhaForm,
} from "./campanhaLogic";
import { makeCampanha, makeListItem } from "./testFixtures";

const valid = (p: Partial<CampanhaForm> = {}): CampanhaForm => ({ ...toForm(makeCampanha()), ...p });

describe("conversão fuso <-> datetime-local", () => {
  it("hora de parede de São Paulo (UTC-3) vira o ISO UTC e volta", () => {
    expect(zonedLocalToIso("2026-11-01T08:00", "America/Sao_Paulo")).toBe("2026-11-01T11:00:00.000Z");
    expect(isoToZonedLocal("2026-11-01T11:00:00.000Z", "America/Sao_Paulo")).toBe("2026-11-01T08:00");
  });
  it("respeita o fuso informado (Manaus UTC-4; UTC)", () => {
    expect(zonedLocalToIso("2026-11-01T08:00", "America/Manaus")).toBe("2026-11-01T12:00:00.000Z");
    expect(zonedLocalToIso("2026-11-01T08:00", "UTC")).toBe("2026-11-01T08:00:00.000Z");
  });
  it("entradas inválidas devolvem null/vazio", () => {
    expect(zonedLocalToIso("", "UTC")).toBeNull();
    expect(zonedLocalToIso("2026-02-30T10:00", "UTC")).toBeNull();
    expect(zonedLocalToIso("2026-11-01T25:00", "UTC")).toBeNull();
    expect(zonedLocalToIso("2026-11-01T08:00", "Nao/Existe")).toBeNull();
    expect(isoToZonedLocal(null, "UTC")).toBe("");
    expect(isoToZonedLocal("lixo", "UTC")).toBe("");
    // fuso inválido não derruba a tela de edição: cai no padrão
    expect(isoToZonedLocal("2026-11-01T11:00:00.000Z", "Nao/Existe")).toBe("2026-11-01T08:00");
  });
});

describe("parsers", () => {
  it("parseInt0: vazio -> null, dígitos -> número, resto -> NaN", () => {
    expect(parseInt0("")).toBeNull();
    expect(parseInt0(" 12 ")).toBe(12);
    expect(parseInt0("1.5")).toBeNaN();
    expect(parseInt0("-3")).toBeNaN();
  });
  it("parseDecimal aceita vírgula pt-BR e ponto", () => {
    expect(parseDecimal("1.234,50")).toBe(1234.5);
    expect(parseDecimal("1234.5")).toBe(1234.5);
    expect(parseDecimal("-23,55")).toBe(-23.55);
    expect(parseDecimal("")).toBeNull();
    expect(parseDecimal("abc")).toBeNaN();
  });
  it("suggestCode, formatZip, splitUrls, parseCampanhaId, barWidth", () => {
    expect(suggestCode("Mutirão de Verão")).toBe("MUTIRAO-DE-VERAO");
    expect(suggestCode("ab")).toBe("");
    expect(suggestCode("a".repeat(40))).toHaveLength(20);
    expect(formatZip("01001000")).toBe("01001-000");
    expect(formatZip("0100")).toBe("0100");
    expect(splitUrls("https://a.org\n\n  https://b.org  \r\n")).toEqual(["https://a.org", "https://b.org"]);
    expect(parseCampanhaId("12")).toBe(12);
    expect(parseCampanhaId("0")).toBeNull();
    expect(parseCampanhaId("abc")).toBeNull();
    expect(parseCampanhaId(undefined)).toBeNull();
    expect(barWidth(150)).toBe(100);
    expect(barWidth(-4)).toBe(0);
    expect(barWidth(null)).toBe(0);
    expect(campanhaHref(5)).toBe("#/captacao/campanhas/5");
    expect(fieldId("customGoals.metas.0.opcoes.1.nome")).toBe("campanha-customGoals_metas_0_opcoes_1_nome");
  });
});

describe("toForm / toPayload", () => {
  it("campanha nova: padrões do formulário", () => {
    const f = toForm(null, { unitId: 4 });
    expect(f).toMatchObject({ name: "", actionTypeId: "", actionTypeName: "", locationType: "UNIDADE_FIXA", audienceKind: "ABERTO", timezone: "America/Sao_Paulo", unitId: "4", acceptsMinors: false });
    expect(f.customGoals).toEqual({ metas: [], situacoes: [] });
  });

  it("round-trip: campanha -> formulário -> corpo mantém os valores (fuso, CEP, metas personalizadas, URLs)", () => {
    const c = makeCampanha();
    const f = toForm(c);
    expect(f).toMatchObject({ zip: "01001-000", bookingOpensAt: "2026-11-01T08:00", goalDonors: "300", materialUrls: "https://exemplo.org/cartaz.pdf" });
    const p = toPayload(f);
    expect(p).toMatchObject({
      name: "Mutirão de Verão", campaignCode: "MUTIRAO-VERAO", zip: "01001000", bookingOpensAt: "2026-11-01T11:00:00.000Z", bookingClosesAt: null,
      unitId: 1, serviceId: 10, goalByBloodType: null, priorityBloodTypes: [], budgetPlanned: 1500.5, budgetActual: null,
      materialUrls: ["https://exemplo.org/cartaz.pdf"]
    });
    expect(p.customGoals.metas[0]).toMatchObject({ id: 7, nome: "Tipo sanguíneo", tipoResposta: "LISTA" });
    expect(p.customGoals.situacoes).toEqual([{ id: 9, nome: "Primeira doação", meta: 50, perguntar: false, perguntaTexto: null }]);
    expect(validateCampanhaForm(f)).toEqual({});
  });

  it("vazios viram null; colunas legadas de tipo sanguíneo sempre neutras; UF e código em maiúsculas", () => {
    const p = toPayload(valid({
      description: "  ", goalFirstTimePct: "", state: "sp", campaignCode: " abc-1 ",
      zip: "", addressComplement: "  ",
    }));
    expect(p).toMatchObject({ description: null, goalFirstTimePct: null, state: "SP", campaignCode: "ABC-1", goalByBloodType: null, addressComplement: null, zip: null });
  });

  it("dados pedidos ao doador: padrão na campanha nova/legada; presente ausente=OFF; payload sempre envia a escolha efetiva", () => {
    const padrao = { phone: "REQUIRED", cpf: "OFF", birthDate: "OFF" };
    expect(toForm(null).requiredFields).toEqual(padrao);
    expect(toForm(makeCampanha({ requiredFields: null })).requiredFields).toEqual(padrao);
    expect(toForm(makeCampanha({ requiredFields: undefined })).requiredFields).toEqual(padrao);
    expect(toForm(makeCampanha({ requiredFields: { cpf: "OPTIONAL" } })).requiredFields).toEqual({ phone: "OFF", cpf: "OPTIONAL", birthDate: "OFF" });
    // ordem de CONFIGURABLE_DONOR_FIELDS e OFF omitido
    const semIdade = valid({ minAge: "", maxAge: "", requiredFields: { phone: "OFF", cpf: "OPTIONAL", birthDate: "OPTIONAL" } });
    expect(JSON.stringify(toPayload(semIdade).requiredFields)).toBe('{"cpf":"OPTIONAL","birthDate":"OPTIONAL"}');
    // com faixa etária (ou menores) a data de nascimento sai obrigatória
    expect(toPayload({ ...semIdade, maxAge: "60" }).requiredFields).toEqual({ cpf: "OPTIONAL", birthDate: "REQUIRED" });
    expect(toPayload({ ...semIdade, acceptsMinors: true }).requiredFields).toEqual({ cpf: "OPTIONAL", birthDate: "REQUIRED" });
    expect(toPayload(valid({ requiredFields: { phone: "OFF", cpf: "OFF", birthDate: "OFF" }, minAge: "", maxAge: "" })).requiredFields).toEqual({});
    // campanha legada (null) não tocada: diff vazio; mudar a escolha envia só requiredFields
    const legada = toForm(makeCampanha({ requiredFields: null, minAge: null, maxAge: null }));
    expect(diffPayload(toPayload(legada), toPayload(legada))).toEqual({});
    expect(diffPayload(toPayload(legada), toPayload({ ...legada, requiredFields: { ...legada.requiredFields, cpf: "REQUIRED" } }))).toEqual({ requiredFields: { phone: "REQUIRED", cpf: "REQUIRED" } });
  });

  it("diffPayload envia só o que mudou (e null para limpar)", () => {
    const base = toPayload(valid());
    const next = toPayload(valid({ name: "Novo nome", publicText: "", goalFirstTimePct: "45" }));
    expect(diffPayload(base, next)).toEqual({ name: "Novo nome", publicText: null, goalFirstTimePct: 45 });
    expect(diffPayload(base, base)).toEqual({});
  });
});

describe("validateCampanhaForm (espelha o zod e as invariantes do back)", () => {
  it("formulário válido não tem erros; vazio acusa os obrigatórios", () => {
    expect(validateCampanhaForm(valid())).toEqual({});
    const e = validateCampanhaForm(toForm(null));
    expect(Object.keys(e)).toEqual(expect.arrayContaining(["name", "slug", "campaignCode", "actionTypeId", "startsOn", "endsOn", "unitId", "serviceId", "goalDonors"]));
  });

  it("fim anterior ao início", () => {
    expect(validateCampanhaForm(valid({ startsOn: "2026-12-01", endsOn: "2026-11-30" })).endsOn).toBe("O fim deve ser igual ou posterior ao início");
    expect(validateCampanhaForm(valid({ startsOn: "2026-11-30", endsOn: "2026-11-30" })).endsOn).toBeUndefined();
  });

  it("complemento: até 100 caracteres; não existe mais validação de coordenadas", () => {
    expect(validateCampanhaForm(valid({ addressComplement: "x".repeat(101) })).addressComplement).toBeDefined();
    expect(validateCampanhaForm(valid({ addressComplement: "Sala 2" }))).toEqual({});
    expect(toPayload(valid())).not.toHaveProperty("latitude");
  });

  it("URLs só https e sem credenciais (logo e materiais, apontando a linha)", () => {
    expect(validateCampanhaForm(valid({ materialUrls: "http://x.org/l.png" })).materialUrls).toBe("Linha 1: informe uma URL https válida");
    expect(validateCampanhaForm(valid({ materialUrls: "https://u:p@x.org/l.png" })).materialUrls).toBe("Linha 1: informe uma URL https válida");
    expect(validateCampanhaForm(valid({ materialUrls: "https://x.org/l.png" })).materialUrls).toBeUndefined();
    expect(validateCampanhaForm(valid({ materialUrls: "https://a.org\nftp://b.org" })).materialUrls).toBe("Linha 2: informe uma URL https válida");
    expect(validateCampanhaForm(valid({ materialUrls: Array.from({ length: 21 }, (_, i) => `https://a.org/${i}`).join("\n") })).materialUrls).toMatch(/No máximo 20/);
  });

  it("UF entre as 27 siglas (minúscula aceita e normalizada), CEP com 8 dígitos", () => {
    expect(validateCampanhaForm(valid({ state: "SPP" })).state).toBeDefined();
    expect(validateCampanhaForm(valid({ state: "ZZ" })).state).toBe("Informe uma UF válida (ex.: SP, SE)");
    expect(validateCampanhaForm(valid({ state: "se" })).state).toBeUndefined();
    expect(toPayload(valid({ state: "se" })).state).toBe("SE");
    expect(validateCampanhaForm(valid({ state: "" })).state).toBeUndefined();
    expect(validateCampanhaForm(valid({ zip: "123" })).zip).toBe("CEP deve ter 8 dígitos");
    expect(validateCampanhaForm(valid({ zip: "12345-678" })).zip).toBeUndefined();
  });

  it("código, slug e fuso", () => {
    expect(validateCampanhaForm(valid({ campaignCode: "-AB" })).campaignCode).toBeDefined();
    expect(validateCampanhaForm(valid({ campaignCode: "ab" })).campaignCode).toBeDefined();
    expect(validateCampanhaForm(valid({ campaignCode: "ok-2026" })).campaignCode).toBeUndefined();
    expect(validateCampanhaForm(valid({ slug: "Com Espaço" })).slug).toBeDefined();
    expect(validateCampanhaForm(valid({ timezone: "Nao/Existe" })).timezone).toBeDefined();
  });

  it("inscrições: fechamento posterior à abertura (informativo)", () => {
    const e = validateCampanhaForm(valid({ bookingOpensAt: "2026-11-10T10:00", bookingClosesAt: "2026-11-10T09:00" }));
    expect(e.bookingClosesAt).toBe("O fechamento das inscrições deve ser posterior à abertura");
    expect(validateCampanhaForm(valid({ bookingOpensAt: "2026-11-10T10:00", bookingClosesAt: "2026-11-10T10:01" }))).toEqual({});
  });

  it("idades: mínima <= máxima; abaixo de 18 exige aceitar menores", () => {
    expect(validateCampanhaForm(valid({ minAge: "40", maxAge: "30" })).maxAge).toBe("Idade mínima deve ser menor ou igual à máxima");
    expect(validateCampanhaForm(valid({ minAge: "16", acceptsMinors: false })).acceptsMinors).toBe("Idade mínima abaixo de 18 anos exige aceitar menores");
    expect(validateCampanhaForm(valid({ minAge: "16", acceptsMinors: true })).acceptsMinors).toBeUndefined();
    expect(validateCampanhaForm(valid({ minAge: "121" })).minAge).toBeDefined();
  });

  it("público fechado e local de parceiro exigem o parceiro cadastrado (partnerId)", () => {
    const partner = { id: 5, name: "Escola X", active: true };
    expect(validateCampanhaForm(valid({ audienceKind: "FECHADO_PARCEIRO", partner: null })).partnerId).toBe("Público fechado exige um parceiro");
    expect(validateCampanhaForm(valid({ audienceKind: "FECHADO_PARCEIRO", partner })).partnerId).toBeUndefined();
    expect(validateCampanhaForm(valid({ locationType: "PARCEIRO", partner: null })).partnerId).toBe("Local parceiro exige um parceiro");
    expect(validateCampanhaForm(valid({ locationType: "PARCEIRO", partner })).partnerId).toBeUndefined();
    // público fechado tem a mensagem prioritária
    expect(validateCampanhaForm(valid({ locationType: "PARCEIRO", audienceKind: "FECHADO_PARCEIRO", partner: null })).partnerId).toBe("Público fechado exige um parceiro");
  });

  it("metas: participantes 1..1.000.000; percentual 0..100; metas personalizadas entram na validação", () => {
    expect(validateCampanhaForm(valid({ goalDonors: "0" })).goalDonors).toBeDefined();
    expect(validateCampanhaForm(valid({ goalDonors: "1000001" })).goalDonors).toBeDefined();
    expect(validateCampanhaForm(valid({ goalFirstTimePct: "101" })).goalFirstTimePct).toBeDefined();
    expect(validateCampanhaForm(valid({ goalDonors: "" })).goalDonors).toBe("Informe a meta de participantes");
    const f = valid();
    const metas = f.customGoals.metas.map((m, i) => (i === 0 ? { ...m, nome: "" } : m));
    expect(validateCampanhaForm({ ...f, customGoals: { ...f.customGoals, metas } })["customGoals.metas.0.nome"]).toBe("Informe o nome do campo");
  });

  it("orçamento: 0..máx, no máximo 2 casas", () => {
    expect(validateCampanhaForm(valid({ budgetPlanned: "10,999" })).budgetPlanned).toBe("No máximo 2 casas decimais");
    expect(validateCampanhaForm(valid({ budgetPlanned: "-1" })).budgetPlanned).toBeDefined();
    expect(validateCampanhaForm(valid({ budgetPlanned: "abc" })).budgetPlanned).toBeDefined();
    expect(validateCampanhaForm(valid({ budgetActual: "1.234,56" }))).toEqual({});
  });

  it("limites de texto e peso mínimo", () => {
    expect(validateCampanhaForm(valid({ description: "x".repeat(2001) })).description).toBe("Até 2000 caracteres");
    expect(validateCampanhaForm(valid({ minWeightKg: "301" })).minWeightKg).toBeDefined();
    expect(validateCampanhaForm(valid({ name: "A" })).name).toBeDefined();
  });
});

describe("etapas e erros", () => {
  it("stepOfField mapeia campos e subcampos; desconhecidos não têm etapa", () => {
    expect(stepOfField("name")).toBe(0);
    expect(stepOfField("endsOn")).toBe(1);
    expect(stepOfField("zip")).toBe(2);
    expect(stepOfField("customGoals.metas.0.opcoes.1.nome")).toBe(3);
    expect(stepOfField("materialUrls.2")).toBe(5);
    expect(stepOfField("budgetActual")).toBe(6);
    // o parceiro fica no Local (local de parceiro) ou em Público (público fechado)
    expect(stepOfField("partnerId", { locationType: "PARCEIRO" })).toBe(2);
    expect(stepOfField("partnerId", { locationType: "UNIDADE_FIXA" })).toBe(4);
    expect(stepOfField("status")).toBeUndefined();
  });

  it("filtros por etapa e primeira etapa com erro", () => {
    const errs = { name: "a", endsOn: "b", zip: "c" };
    expect(errorsUpToStep(errs, 1)).toEqual({ name: "a", endsOn: "b" });
    expect(errorsOfStep(errs, 2)).toEqual({ zip: "c" });
    expect(firstErrorStep(errs)).toBe(0);
    expect(firstErrorStep({})).toBeNull();
    expect(firstErrorStep({ status: "x" })).toBeNull();
  });

  it("clearedFieldErrors limpa o campo alterado e seus subcampos", () => {
    expect(clearedFieldErrors({ customGoals: "x", "customGoals.metas.0.nome": "y", name: "z" }, { customGoals: toForm(null).customGoals })).toEqual({ name: "z" });
  });
});

describe("splitServerError", () => {
  it("separa campos conhecidos dos desconhecidos", () => {
    const r = splitServerError(new ApiError("Dados inválidos", 400, "VALIDATION_ERROR", { slug: "Em uso", status: "Algo", "materialUrls.1": "URL inválida" }));
    expect(r.known).toEqual({ slug: "Em uso", "materialUrls.1": "URL inválida" });
    expect(r.unknown).toEqual(["Algo"]);
    expect(r.summary).toBe("Algo");
  });
  it("campos conhecidos sem resumo extra pedem revisão", () => {
    expect(splitServerError(new ApiError("Conflito", 409, "CAMPAIGN_CONFLICT", { campaignCode: "Em uso" })).summary).toBe("Revise os campos destacados.");
  });
  it("conflito de período mostra a mensagem do servidor (traz a contagem)", () => {
    const r = splitServerError(new ApiError("3 agendamento(s) existente(s) ficariam fora do novo período; reagende ou cancele-os antes", 409, "APPOINTMENTS_OUTSIDE_PERIOD",
      { startsOn: "Há agendamentos fora do período", endsOn: "Há agendamentos fora do período" }));
    expect(r.summary).toMatch(/3 agendamento/);
    expect(Object.keys(r.known)).toEqual(["startsOn", "endsOn"]);
    expect(r.code).toBe("APPOINTMENTS_OUTSIDE_PERIOD");
  });
  it("campos travados por agendas vinculadas mostram a mensagem do servidor", () => {
    const r = splitServerError(new ApiError("Com agendas vinculadas não é possível alterar: unidade, fuso", 409, "CAMPAIGN_LOCKED_FIELDS",
      { unitId: "Travado: a campanha tem agendas vinculadas", timezone: "Travado: a campanha tem agendas vinculadas" }));
    expect(r.summary).toMatch(/unidade, fuso/);
    expect(Object.keys(r.known)).toEqual(["unitId", "timezone"]);
  });
  it("metas em uso (409): resumo orienta a desligar 'Perguntar'; erros por campo das metas são conhecidos", () => {
    const r = splitServerError(new ApiError("Há respostas", 409, "CUSTOM_GOALS_IN_USE", { "customGoals.metas.0.opcoes": "Em uso" }));
    expect(r.summary).toBe(GOALS_IN_USE_MESSAGE);
    expect(r.summary).toMatch(/desligue "Perguntar no agendamento"/);
    expect(Object.keys(r.known)).toEqual(["customGoals.metas.0.opcoes"]);
  });
  it("400 em customGoals.*.perguntar (sem consentimento de saúde vigente): mensagem fixa no campo, nome do back ignorado", () => {
    const r = splitServerError(new ApiError("x", 400, "VALIDATION_ERROR", {
      "customGoals.metas.0.perguntar": "texto do back", "customGoals.situacoes.1.perguntar": "outro", "customGoals.metas.0.nome": "Nome inválido",
    }));
    expect(r.known["customGoals.metas.0.perguntar"]).toBe(HEALTH_CONSENT_REQUIRED_MESSAGE);
    expect(r.known["customGoals.situacoes.1.perguntar"]).toBe(HEALTH_CONSENT_REQUIRED_MESSAGE);
    expect(r.known["customGoals.metas.0.nome"]).toBe("Nome inválido");
    expect(HEALTH_CONSENT_REQUIRED_MESSAGE).toBe("Para perguntar no agendamento é preciso ter o consentimento de saúde publicado em Configurações.");
  });
  it("conflito de nome nas metas mostra a mensagem do servidor", () => {
    const r = splitServerError(new ApiError("Nome já usado por outra meta", 409, "CUSTOM_GOALS_NAME_CONFLICT", { "customGoals.metas.1.nome": "Nome repetido" }));
    expect(r.summary).toBe("Nome já usado por outra meta");
    expect(Object.keys(r.known)).toEqual(["customGoals.metas.1.nome"]);
  });
  it("erro sem campos usa a mensagem; erro de rede também", () => {
    expect(splitServerError(new ApiError("Fora do ar", 500)).summary).toBe("Fora do ar");
    expect(splitServerError(new Error("offline")).summary).toBe("offline");
    expect(splitServerError("?").summary).toBe("Não foi possível concluir a operação.");
  });
  it("campanhaActionError traduz HAS_GOAL_ANSWERS (excluir campanha com respostas de metas)", () => {
    expect(campanhaActionError(new ApiError("x", 409, "HAS_GOAL_ANSWERS"))).toMatch(/respostas de metas.*cancele a campanha/);
  });
  it("campanhaActionError traduz HAS_AGENDAS e INVALID_TRANSITION e usa fields.status", () => {
    expect(campanhaActionError(new ApiError("x", 409, "HAS_AGENDAS"))).toMatch(/agendas vinculadas/);
    expect(campanhaActionError(new ApiError("x", 409, "INVALID_TRANSITION"))).toMatch(/não é permitida/);
    expect(campanhaActionError(new ApiError("Dados inválidos", 400, "VALIDATION_ERROR", { status: "O período já terminou; ajuste a data de fim antes de ativar" }))).toMatch(/período já terminou/);
    expect(campanhaActionError(new ApiError("Falhou", 500))).toBe("Falhou");
  });
});

describe("periodLabel", () => {
  it("mesmo ano mostra o ano só no fim; anos diferentes mostram tudo", () => {
    expect(periodLabel("2026-12-01", "2026-12-12")).toBe("01/12 a 12/12/2026");
    expect(periodLabel("2026-11-01T00:00:00.000Z", "2026-11-30")).toBe("01/11 a 30/11/2026");
    expect(periodLabel("2026-12-20", "2027-01-10")).toBe("20/12/2026 a 10/01/2027");
  });
});

describe("offerNotice (campanha fora do período / não ativa fecha as agendas)", () => {
  const at = (iso: string) => new Date(iso);
  const base = { startsOn: "2026-11-10", endsOn: "2026-11-20", timezone: "America/Sao_Paulo" };

  it("ativa dentro do período: no ar", () => {
    const n = offerNotice({ ...base, effectiveStatus: "ACTIVE" }, at("2026-11-12T15:00:00Z"));
    expect(n.tone).toBe("live");
    expect(n.text).toMatch(/10\/11\/2026 a 20\/11\/2026/);
  });
  it("ativa ainda não iniciada: aviso de fechada ao público", () => {
    const n = offerNotice({ ...base, effectiveStatus: "ACTIVE" }, at("2026-11-05T15:00:00Z"));
    expect(n.tone).toBe("warn");
    expect(n.title).toMatch(/ainda não iniciada/);
    expect(n.text).toMatch(/fechadas ao público/);
  });
  it("usa a data local do fuso da campanha (23h em SP ainda é o dia anterior ao início)", () => {
    expect(offerNotice({ ...base, effectiveStatus: "ACTIVE" }, at("2026-11-10T01:00:00Z")).tone).toBe("warn");
    expect(offerNotice({ ...base, effectiveStatus: "ACTIVE" }, at("2026-11-10T03:00:00Z")).tone).toBe("live");
  });
  it.each(["DRAFT", "PAUSED", "ENDED", "CANCELLED"] as const)("%s: fora do ar", (s) => {
    expect(offerNotice({ ...base, effectiveStatus: s }, at("2026-11-12T15:00:00Z")).tone).toBe("closed");
  });
  it("janela de inscrição: antes de abrir (aviso) e depois de fechar (fechada), no fuso da campanha", () => {
    const win = { ...base, effectiveStatus: "ACTIVE" as const, bookingOpensAt: "2026-11-12T15:00:00.000Z", bookingClosesAt: "2026-11-15T15:00:00.000Z" };
    const before = offerNotice(win, at("2026-11-12T14:59:59.999Z"));
    expect(before).toMatchObject({ tone: "warn" });
    expect(before.title).toMatch(/inscrições ainda não abriram/);
    expect(before.text).toMatch(/12\/11\/2026 12:00/);
    expect(offerNotice(win, at("2026-11-12T15:00:00.000Z")).tone).toBe("live");
    expect(offerNotice(win, at("2026-11-15T15:00:00.000Z")).tone).toBe("live");
    const after = offerNotice(win, at("2026-11-15T15:00:00.001Z"));
    expect(after).toMatchObject({ tone: "closed", title: "Inscrições encerradas" });
    expect(after.text).toMatch(/15\/11\/2026 12:00/);
  });
  it("a janela não pré-abre antes do início: fora do período vale o aviso de não iniciada", () => {
    const n = offerNotice({ ...base, effectiveStatus: "ACTIVE", bookingOpensAt: "2026-11-01T00:00:00.000Z" }, at("2026-11-05T15:00:00Z"));
    expect(n.title).toMatch(/ainda não iniciada/);
  });
  it("fuso inválido não quebra (usa o padrão)", () => {
    expect(offerNotice({ ...base, timezone: "Nao/Existe", effectiveStatus: "ACTIVE" }, at("2026-11-12T15:00:00Z")).tone).toBe("live");
  });
});

describe("statusActions (transições do back)", () => {
  const labels = (s: Parameters<typeof statusActions>[0]) => statusActions(s).map((a) => `${a.to}:${a.label}`);
  it("rascunho ativa ou cancela; ativa pausa/encerra/cancela; pausada retoma/encerra/cancela; terminais sem ação", () => {
    expect(labels("DRAFT")).toEqual(["ACTIVE:Ativar", "CANCELLED:Cancelar campanha"]);
    expect(labels("ACTIVE")).toEqual(["PAUSED:Pausar", "ENDED:Encerrar", "CANCELLED:Cancelar campanha"]);
    expect(labels("PAUSED")).toEqual(["ACTIVE:Retomar", "ENDED:Encerrar", "CANCELLED:Cancelar campanha"]);
    expect(statusActions("ENDED")).toEqual([]);
    expect(statusActions("CANCELLED")).toEqual([]);
  });
  it("ações definitivas são marcadas como perigosas e explicam o efeito nas agendas", () => {
    const [, ended] = statusActions("ACTIVE");
    expect(ended.danger).toBe(true);
    expect(ended.confirmText).toMatch(/saem do ar/);
    expect(statusActions("DRAFT")[0].confirmText).toMatch(/Antes da data de início elas continuam fechadas/);
  });
});

describe("aggregateIndicators", () => {
  it("soma as campanhas listadas", () => {
    const a = makeListItem();
    const b = makeListItem({ id: 4, effectiveStatus: "PAUSED", goalDonors: 100, indicators: { ...a.indicators, totalAgendas: 1, scheduled: 4, attended: 50 } });
    expect(aggregateIndicators([a, b])).toEqual({ campaigns: 2, active: 1, agendas: 3, scheduled: 14, attended: 200, goalDonors: 400, donorsPct: 50 });
    expect(aggregateIndicators([])).toMatchObject({ campaigns: 0, donorsPct: null });
  });
});

describe("prefill da agenda e resumo", () => {
  it("prefillToAgendaForm vira valores iniciais do formulário da agenda; toForm da agenda respeita o prefill só em agenda nova", () => {
    const prefill = prefillToAgendaForm(makeCampanha({ agendaPrefill: { ...makeCampanha().agendaPrefill, minAge: null, instructions: null } }).agendaPrefill);
    expect(prefill).toMatchObject({ name: "Mutirão de Verão", slug: "mutirao-de-verao", unitId: "1", serviceId: "10", maxAge: "69", minAge: "", instructions: "" });
    expect(toAgendaForm(null, undefined, prefill)).toMatchObject({ name: "Mutirão de Verão", unitId: "1", serviceId: "10", slotCapacity: "1", status: "DRAFT" });
    expect(toAgendaForm(null)).toMatchObject({ name: "", unitId: "" });
  });

  it("prefillToAgendaForm: requiredFields presente vira escolha completa (ausente = não pedir); null/ausente omite a chave", () => {
    const base = makeCampanha().agendaPrefill;
    expect(prefillToAgendaForm({ ...base, requiredFields: { cpf: "OPTIONAL", birthDate: "REQUIRED" } }).requiredFields)
      .toEqual({ phone: "OFF", cpf: "OPTIONAL", birthDate: "REQUIRED" });
    expect(prefillToAgendaForm({ ...base, requiredFields: {} }).requiredFields).toEqual({ phone: "OFF", cpf: "OFF", birthDate: "OFF" });
    expect(prefillToAgendaForm({ ...base, requiredFields: null })).not.toHaveProperty("requiredFields");
    expect(prefillToAgendaForm({ ...base, requiredFields: undefined })).not.toHaveProperty("requiredFields");
    // sem a chave, a agenda nova fica no padrão (só telefone)
    expect(toAgendaForm(null, undefined, prefillToAgendaForm({ ...base, requiredFields: null })).requiredFields).toEqual({ phone: "REQUIRED", cpf: "OFF", birthDate: "OFF" });
    expect(toAgendaForm(null, undefined, prefillToAgendaForm({ ...base, requiredFields: { cpf: "REQUIRED" } })).requiredFields).toEqual({ phone: "OFF", cpf: "REQUIRED", birthDate: "OFF" });
  });

  it("summarizeForm: linha 'Dados pedidos ao doador' com a escolha efetiva", () => {
    const row = (f: CampanhaForm) => summarizeForm(f, units, services)[4].rows.find((r) => r.label === "Dados pedidos ao doador")?.value;
    const semIdade = valid({ minAge: "", maxAge: "", requiredFields: { phone: "REQUIRED", cpf: "OPTIONAL", birthDate: "OFF" } });
    expect(row(semIdade)).toBe("Nome; Telefone (obrigatório); CPF (opcional)");
    expect(row({ ...semIdade, minAge: "18" })).toBe("Nome; Telefone (obrigatório); CPF (opcional); Data de nascimento (obrigatório)");
    expect(row({ ...semIdade, requiredFields: { phone: "OFF", cpf: "OFF", birthDate: "OFF" } })).toBe("Nome");
  });

  it("summarizeForm lista todas as etapas com os valores legíveis", () => {
    const sections = summarizeForm(valid(), units, services);
    expect(sections.map((s) => s.step)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    const flat = Object.fromEntries(sections.flatMap((s) => s.rows.map((r) => [r.label, r.value])));
    expect(flat).toMatchObject({ Nome: "Mutirão de Verão", Período: "01/11/2026 00:00 a 30/11/2026 23:59", Unidade: "Hemocentro", Serviço: "Coleta", Participantes: "300", "Metas personalizadas": "Tipo sanguíneo", "Situações prioritárias": "Primeira doação" });
    expect(summarizeForm(toForm(null), units, services)[0].rows[0].value).toBe("—");
  });

  it("reviewWarnings: período vencido e período futuro", () => {
    const now = new Date("2026-11-10T15:00:00Z");
    expect(reviewWarnings({ startsOn: "2026-10-01", endsOn: "2026-10-31", timezone: "America/Sao_Paulo" }, now)[0]).toMatch(/já terminou/);
    expect(reviewWarnings({ startsOn: "2026-12-01", endsOn: "2026-12-31", timezone: "America/Sao_Paulo" }, now)[0]).toMatch(/fechadas ao público/);
    expect(reviewWarnings({ startsOn: "2026-11-01", endsOn: "2026-11-30", timezone: "America/Sao_Paulo" }, now)).toEqual([]);
    expect(reviewWarnings({ startsOn: "", endsOn: "", timezone: "" }, now)).toEqual([]);
  });
});

describe("endereço e CEP", () => {
  const found = { zip: "01310100", street: "Avenida Paulista", district: "Bela Vista", city: "São Paulo", state: "SP" };
  const blank = (p: Partial<CampanhaForm> = {}): CampanhaForm => ({ ...toForm(null), addressLine: "", district: "", city: "", state: "", zip: "", ...p });

  it("mergeCepAddress preenche o que está vazio", () => {
    const { changes, filled } = mergeCepAddress(blank(), found);
    expect(changes).toEqual({ addressLine: "Avenida Paulista", district: "Bela Vista", city: "São Paulo", state: "SP" });
    expect(filled).toEqual(["Logradouro", "Bairro", "Cidade", "UF"]);
  });

  it("mergeCepAddress troca o endereço anterior pelo do novo CEP e ignora diferença de acento/caixa/espaços", () => {
    const { changes, filled } = mergeCepAddress(blank({ city: "Campinas", district: "  bela   vista ", addressLine: "Rua Antiga", state: "RJ" }), found);
    expect(changes).toEqual({ addressLine: "Avenida Paulista", city: "São Paulo", state: "SP" });
    expect(filled).toEqual(["Logradouro", "Cidade", "UF"]);
    expect(mergeCepAddress(blank({ city: "SAO PAULO" }), found).changes.city).toBeUndefined();
  });

  it("mergeCepAddress nunca toca número e complemento", () => {
    const { changes } = mergeCepAddress(blank({ addressNumber: "10", addressComplement: "Sala 2" }), found);
    expect(changes).not.toHaveProperty("addressNumber");
    expect(changes).not.toHaveProperty("addressComplement");
  });

  it("mergeCepAddress não apaga campos que o CEP não traz (CEP genérico)", () => {
    const { changes, filled } = mergeCepAddress(blank({ addressLine: "Rua X" }), { ...found, street: "", district: "" });
    expect(changes).toEqual({ city: "São Paulo", state: "SP" });
    expect(filled).toEqual(["Cidade", "UF"]);
  });

  it("describeCepFill: atualizado e CEP genérico", () => {
    expect(describeCepFill(found, ["Cidade"])).toBe("Endereço atualizado pelo CEP (Cidade). Confira os dados.");
    expect(describeCepFill(found, [])).toBe("CEP encontrado.");
    expect(describeCepFill({ ...found, street: "" }, ["Cidade"])).toContain("informe o logradouro");
  });

  it("addressPartsOf, complemento no resumo e sem coordenadas", () => {
    const f = valid({ addressComplement: "Térreo" });
    expect(addressPartsOf(f)).toEqual({ street: f.addressLine, number: f.addressNumber, district: f.district, city: f.city, state: f.state, zip: f.zip });
    const flat = Object.fromEntries(summarizeForm(f, units, services).flatMap((s) => s.rows.map((r) => [r.label, r.value])));
    expect(flat["Endereço"]).toContain("Térreo");
    expect(flat).not.toHaveProperty("Coordenadas");
  });
});

describe("stepsWithErrors", () => {
  it("agrupa os erros por etapa (parceiro segue o tipo de local)", () => {
    expect(stepsWithErrors({})).toEqual(new Set());
    expect(stepsWithErrors({ name: "x", slug: "y", goalDonors: "z", "customGoals.metas.0.nome": "w", unitId: "u" })).toEqual(new Set([0, 2, 3]));
    expect(stepsWithErrors({ partnerId: "p" }, { locationType: "PARCEIRO" })).toEqual(new Set([2]));
    expect(stepsWithErrors({ partnerId: "p" }, { locationType: "UNIDADE_FIXA" })).toEqual(new Set([4]));
    expect(stepsWithErrors({ campoDesconhecido: "x" })).toEqual(new Set());
  });
});

describe("herança de endereço (parceiro e unidade)", () => {
  const blank = (p: Partial<CampanhaForm> = {}): CampanhaForm => ({ ...toForm(null, { unitId: 1 }), ...p });
  const unitsAddr = [{ id: 1, name: "Hemocentro", address: "Rua A, 100 - Centro" }, { id: 2, name: "Norte", address: "Av. B, 5" }, { id: 3, name: "Sem endereço" }];
  const partnerDto = (o = {}) => ({ id: 7, name: "Escola X", active: true, addressLine: "Rua Escola", addressNumber: "9", district: "Vila", city: "Santos", state: "sp", zip: "11010000", ...o }) as never;
  const fromUnit = () => { const f = blank({ unitId: "" }); return { ...f, ...unitPatch(f, "1", services, unitsAddr) }; };

  it("ordem do foco na etapa Período: fuso, início, fim, abertura, fechamento", () => {
    expect(CAMPANHA_STEP_FIELDS[1]).toEqual(["timezone", "startsOn", "endsOn", "bookingOpensAt", "bookingClosesAt"]);
  });

  it("unitAddressValues: texto livre vai para o logradouro; vazio/ausente vira null", () => {
    expect(unitAddressValues({ address: "  Rua A, 100  " })?.addressLine).toBe("Rua A, 100");
    expect(unitAddressValues({ address: "  " })).toBeNull();
    expect(unitAddressValues({ address: null })).toBeNull();
    expect(unitAddressValues(undefined)).toBeNull();
    expect(unitAddressValues({ address: "x".repeat(300) })?.addressLine).toHaveLength(200);
  });

  it("unidade fixa com endereço vazio herda o da unidade; trocar de unidade atualiza enquanto não editado", () => {
    const f2 = fromUnit();
    expect(f2.addressLine).toBe("Rua A, 100 - Centro");
    expect(currentInheritedAddress(f2, unitsAddr)).toMatchObject({ kind: "unit", name: "Hemocentro" });
    expect(unitPatch(f2, "2", services, unitsAddr).addressLine).toBe("Av. B, 5");
    expect(unitPatch(f2, "3", services, unitsAddr).addressLine).toBe("");
  });

  it("nunca sobrescreve endereço digitado à mão", () => {
    const f = blank({ addressLine: "Rua do usuário" });
    expect(currentInheritedAddress(f, unitsAddr)).toBeNull();
    expect(unitPatch(f, "2", services, unitsAddr)).not.toHaveProperty("addressLine");
    expect(locationTypePatch(f, "UNIDADE_MOVEL", unitsAddr)).toEqual({ locationType: "UNIDADE_MOVEL", partner: null });
  });

  it("unidade móvel não herda; sair da unidade fixa limpa o endereço herdado", () => {
    const f = fromUnit();
    expect(inheritableAddress({ ...f, locationType: "UNIDADE_MOVEL" }, unitsAddr)).toBeNull();
    expect(locationTypePatch(f, "UNIDADE_MOVEL", unitsAddr).addressLine).toBe("");
    expect(withInheritedAddress(blank(), { locationType: "UNIDADE_MOVEL" }, unitsAddr)).toEqual({ locationType: "UNIDADE_MOVEL" });
  });

  it("serviço só é mantido se pertence à nova unidade", () => {
    const f = blank({ serviceId: "10" });
    expect(unitPatch(f, "1", services, unitsAddr).serviceId).toBe("10");
    expect(unitPatch(f, "2", services, unitsAddr).serviceId).toBe("");
  });

  it("parceiro: herda o endereço ao escolher quando vazio", () => {
    const f = blank({ locationType: "PARCEIRO", unitId: "" });
    expect(selectPartnerPatch(f, partnerDto(), unitsAddr)).toMatchObject({ addressLine: "Rua Escola", city: "Santos", state: "SP", zip: "11010-000" });
  });

  it("parceiro: troca de tipo e de parceiro acompanham o endereço herdado da unidade", () => {
    const f = fromUnit();
    const toPartner = { ...f, ...locationTypePatch(f, "PARCEIRO", unitsAddr) };
    expect(toPartner.addressLine).toBe("");
    expect(selectPartnerPatch(toPartner, partnerDto(), unitsAddr).addressLine).toBe("Rua Escola");
  });

  it("parceiro: troca de parceiro atualiza o herdado e preserva o editado", () => {
    const f = blank({ locationType: "PARCEIRO", unitId: "" });
    const f1 = { ...f, ...selectPartnerPatch(f, partnerDto(), unitsAddr) };
    expect(currentInheritedAddress(f1, unitsAddr)).toMatchObject({ kind: "partner", name: "Escola X" });
    expect(selectPartnerPatch(f1, partnerDto({ id: 8, name: "Clube", addressLine: "Rua Clube" }), unitsAddr).addressLine).toBe("Rua Clube");
    const edited = { ...f1, addressLine: "Outra rua" };
    expect(selectPartnerPatch(edited, partnerDto({ id: 8 }), unitsAddr)).not.toHaveProperty("addressLine");
  });

  it("parceiro sem endereço limpa o herdado; limpar o parceiro limpa o endereço herdado dele", () => {
    const f = blank({ locationType: "PARCEIRO", unitId: "" });
    const f1 = { ...f, ...selectPartnerPatch(f, partnerDto(), unitsAddr) };
    const noAddr = partnerDto({ addressLine: null, addressNumber: null, district: null, city: null, state: null, zip: null });
    expect(selectPartnerPatch(f1, noAddr, unitsAddr).addressLine).toBe("");
    expect(clearPartnerPatch(f1, unitsAddr)).toMatchObject({ partner: null, addressLine: "" });
    expect(clearPartnerPatch(blank({ addressLine: "digitado", locationType: "PARCEIRO" }), unitsAddr)).toEqual({ partner: null });
  });
});

describe("tipo de ação da campanha (actionTypeId)", () => {
  it("toForm lê id e nome do tipo; toPayload envia só actionTypeId numérico (nunca o legado actionType)", () => {
    const f = toForm(makeCampanha());
    expect(f).toMatchObject({ actionTypeId: "2", actionTypeName: "Mutirão" });
    const body = toPayload(f);
    expect(body.actionTypeId).toBe(2);
    expect(body).not.toHaveProperty("actionType");
    expect(body).not.toHaveProperty("actionTypeName");
  });

  it("validação exige um tipo escolhido; a revisão mostra o nome", () => {
    const f = toForm(makeCampanha());
    expect(validateCampanhaForm({ ...f, actionTypeId: "" }).actionTypeId).toBe("Selecione o tipo de ação");
    expect(validateCampanhaForm({ ...f, actionTypeId: "0" }).actionTypeId).toBeDefined();
    expect(validateCampanhaForm(f).actionTypeId).toBeUndefined();
    expect(stepOfField("actionTypeId")).toBe(0);
    const row = summarizeForm(f, [], [])[0].rows.find((r) => r.label === "Tipo de ação");
    expect(row?.value).toBe("Mutirão");
  });
});

