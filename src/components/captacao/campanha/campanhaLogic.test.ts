import { describe, it, expect } from "vitest";
import { ApiError } from "@/lib/apiClient";
import { toForm as toAgendaForm } from "../captacaoLogic";
import { describeCepFill, formatZip, mergeCepAddress } from "../addressLogic";
import { services, units } from "../testFixtures";
import {
  aggregateIndicators, barWidth, campanhaActionError, campanhaHref, clearedFieldErrors, diffPayload, errorsOfStep, errorsUpToStep, fieldId, firstErrorStep,
  addressPartsOf, isoToZonedLocal, offerNotice, parseCampanhaId, parseDecimal, parseInt0, prefillToAgendaForm, reviewWarnings, splitServerError, splitUrls,
  stepOfField, stepsWithErrors, statusActions, suggestCode, summarizeForm, toForm, toPayload, validateCampanhaForm, zonedLocalToIso, type CampanhaForm,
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
    expect(fieldId("goalByBloodType.A+")).not.toBe(fieldId("goalByBloodType.A-"));
  });
});

describe("toForm / toPayload", () => {
  it("campanha nova: padrões do formulário", () => {
    const f = toForm(null, { unitId: 4 });
    expect(f).toMatchObject({ name: "", actionType: "", locationType: "UNIDADE_FIXA", audienceKind: "ABERTO", timezone: "America/Sao_Paulo", unitId: "4", acceptsMinors: false });
    expect(f.priorityBloodTypes).toEqual([]);
    expect(Object.values(f.goalByBloodType).every((v) => v === "")).toBe(true);
  });

  it("round-trip: campanha -> formulário -> corpo mantém os valores (fuso, CEP, metas por tipo, URLs)", () => {
    const c = makeCampanha();
    const f = toForm(c);
    expect(f).toMatchObject({ zip: "01001-000", bookingOpensAt: "2026-11-01T08:00", goalDonors: "300", materialUrls: "https://exemplo.org/cartaz.pdf" });
    const p = toPayload(f);
    expect(p).toMatchObject({
      name: "Mutirão de Verão", campaignCode: "MUTIRAO-VERAO", zip: "01001000", bookingOpensAt: "2026-11-01T11:00:00.000Z", bookingClosesAt: null,
      unitId: 1, serviceId: 10, goalByBloodType: { "A+": 60, "O-": 40 }, priorityBloodTypes: ["A+", "O-"], budgetPlanned: 1500.5, budgetActual: null,
      materialUrls: ["https://exemplo.org/cartaz.pdf"]
    });
    expect(validateCampanhaForm(f)).toEqual({});
  });

  it("vazios viram null; metas por tipo todas vazias viram null; UF e código em maiúsculas; e-mail em minúsculas", () => {
    const p = toPayload(valid({
      description: "  ", goalFirstTimePct: "", state: "sp", campaignCode: " abc-1 ", goalByBloodType: toForm(null).goalByBloodType,
      zip: "", addressComplement: "  ",
    }));
    expect(p).toMatchObject({ description: null, goalFirstTimePct: null, state: "SP", campaignCode: "ABC-1", goalByBloodType: null, addressComplement: null, zip: null });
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
    expect(Object.keys(e)).toEqual(expect.arrayContaining(["name", "slug", "campaignCode", "actionType", "startsOn", "endsOn", "unitId", "serviceId", "goalDonors"]));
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

  it("UF com 2 letras, CEP com 8 dígitos", () => {
    expect(validateCampanhaForm(valid({ state: "SPP" })).state).toBeDefined();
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

  it("metas: doadores 1..1.000.000; por tipo 0..máx; percentual 0..100", () => {
    expect(validateCampanhaForm(valid({ goalDonors: "0" })).goalDonors).toBeDefined();
    expect(validateCampanhaForm(valid({ goalDonors: "1000001" })).goalDonors).toBeDefined();
    expect(validateCampanhaForm(valid({ goalFirstTimePct: "101" })).goalFirstTimePct).toBeDefined();
    const f = valid();
    expect(validateCampanhaForm({ ...f, goalByBloodType: { ...f.goalByBloodType, "B+": "0" } })).toEqual({});
    expect(validateCampanhaForm({ ...f, goalByBloodType: { ...f.goalByBloodType, "B+": "1000001" } })["goalByBloodType.B+"]).toBeDefined();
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
    expect(stepOfField("goalByBloodType.A+")).toBe(3);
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
    expect(clearedFieldErrors({ goalByBloodType: "x", "goalByBloodType.A+": "y", name: "z" }, { goalByBloodType: toForm(null).goalByBloodType })).toEqual({ name: "z" });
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
  it("erro sem campos usa a mensagem; erro de rede também", () => {
    expect(splitServerError(new ApiError("Fora do ar", 500)).summary).toBe("Fora do ar");
    expect(splitServerError(new Error("offline")).summary).toBe("offline");
    expect(splitServerError("?").summary).toBe("Não foi possível concluir a operação.");
  });
  it("campanhaActionError traduz HAS_AGENDAS e INVALID_TRANSITION e usa fields.status", () => {
    expect(campanhaActionError(new ApiError("x", 409, "HAS_AGENDAS"))).toMatch(/agendas vinculadas/);
    expect(campanhaActionError(new ApiError("x", 409, "INVALID_TRANSITION"))).toMatch(/não é permitida/);
    expect(campanhaActionError(new ApiError("Dados inválidos", 400, "VALIDATION_ERROR", { status: "O período já terminou; ajuste a data de fim antes de ativar" }))).toMatch(/período já terminou/);
    expect(campanhaActionError(new ApiError("Falhou", 500))).toBe("Falhou");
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

  it("summarizeForm lista todas as etapas com os valores legíveis", () => {
    const sections = summarizeForm(valid(), units, services);
    expect(sections.map((s) => s.step)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    const flat = Object.fromEntries(sections.flatMap((s) => s.rows.map((r) => [r.label, r.value])));
    expect(flat).toMatchObject({ Nome: "Mutirão de Verão", Período: "01/11/2026 a 30/11/2026", Unidade: "Hemocentro", Serviço: "Coleta", "Tipos prioritários": "A+, O-", Doadores: "300" });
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
    expect(stepsWithErrors({ name: "x", slug: "y", goalDonors: "z", "goalByBloodType.A+": "w", unitId: "u" })).toEqual(new Set([0, 2, 3]));
    expect(stepsWithErrors({ partnerId: "p" }, { locationType: "PARCEIRO" })).toEqual(new Set([2]));
    expect(stepsWithErrors({ partnerId: "p" }, { locationType: "UNIDADE_FIXA" })).toEqual(new Set([4]));
    expect(stepsWithErrors({ campoDesconhecido: "x" })).toEqual(new Set());
  });
});
