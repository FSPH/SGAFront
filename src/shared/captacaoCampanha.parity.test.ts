// @vitest-environment node
import { describe, it, expect, beforeAll } from "vitest";
import { existsSync } from "fs";
import { join } from "path";
import { pathToFileURL } from "url";
import {
  BLOOD_TYPES, BRAZIL_UFS, CAMPAIGN_ACTION_TYPES, GOAL_LIMITS, META_RESPONSE_TYPES, SIM_NAO_OPTIONS, CAMPAIGN_AUDIENCE_KINDS, CAMPAIGN_CODE_RE, CAMPAIGN_LIMITS, CAMPAIGN_LOCATION_TYPES, CAMPAIGN_STATUSES,
  CAMPAIGN_TRANSITIONS, CampaignIndicatorsSchema, campaignBlocksOffer, campaignInvariantErrors, isHttpsUrl,
  type CampaignInvariantState,
} from "./captacaoCampanha";
import { LIMITS } from "./captacao";
import { ACTION_TYPE_LIMITS, ActionTypeDtoSchema, type ActionTypeInput } from "./captacaoTipoAcao";
import { toForm, toPayload, validateCampanhaForm, type CampanhaForm } from "@/components/captacao/campanha/campanhaLogic";
import { newOpcao, withResponseType, type GoalsForm, type MetaForm } from "@/components/captacao/campanha/campanhaGoals";
import { makeCampanha } from "@/components/captacao/campanha/testFixtures";

/**
 * Paridade front -> back do contrato das Campanhas. O front espelha à mão SGABack/src/modules/captacao/domain/captacaoCampanha.ts; aqui
 * importamos o arquivo REAL do back e comparamos domínios, limites, invariantes e, principalmente, que o corpo que o
 * formulário monta (toPayload) passa no schema `strict` do back (mesmo modelo de agendarLogic.parity.test.ts). Sem o
 * SGABack ao lado (repos separados no CI) a suíte é pulada.
 */
const BACK_FILE = join(process.cwd(), "..", "SGABack", "src", "modules", "captacao", "domain", "captacaoCampanha.ts");
const BACK_TIPO_ACAO = join(process.cwd(), "..", "SGABack", "src", "modules", "captacao", "domain", "captacaoTipoAcao.ts");
const BACK_METAS = join(process.cwd(), "..", "SGABack", "src", "modules", "captacao", "domain", "captacaoMetas.ts");
const BACK_CAPTACAO = join(process.cwd(), "..", "SGABack", "src", "modules", "captacao", "domain", "captacao.ts");
const hasBack = existsSync(BACK_FILE) && existsSync(BACK_METAS) && existsSync(BACK_CAPTACAO) && existsSync(BACK_TIPO_ACAO);

type Safe = { safeParse: (v: unknown) => { success: boolean; error?: { issues: { path: (string | number)[]; message: string }[] } } };
type Back = {
  CAMPAIGN_STATUSES: readonly string[];
  CAMPAIGN_ACTION_TYPES: readonly string[];
  CAMPAIGN_LOCATION_TYPES: readonly string[];
  CAMPAIGN_AUDIENCE_KINDS: readonly string[];
  BLOOD_TYPES: readonly string[];
  BRAZIL_UFS?: readonly string[];
  CAMPAIGN_CODE_RE: RegExp;
  CAMPAIGN_TRANSITIONS: Record<string, readonly string[]>;
  CampaignInputSchema: Safe & { _def: { schema: { shape: Record<string, unknown> } } };
  CampaignUpdateSchema: Safe;
  CampaignStatusPatchSchema: Safe;
  campaignInvariantErrors: (s: CampaignInvariantState) => Record<string, string>;
  campaignBlocksOffer: (c: unknown, today: string, now: Date) => boolean;
  campaignIndicators: (g: { goalDonors: number; goalAppointments: number | null }, c: { totalAgendas: number; byStatus: Record<string, number> }) => unknown;
};
type BackCaptacao = { LIMITS: { campaign: Record<string, unknown>; age: unknown; adultAge: number; actionType: unknown }; BRAZIL_UFS?: readonly string[] };
type BackMetas = { GOAL_LIMITS: Record<string, number>; META_RESPONSE_TYPES: readonly string[]; SIM_NAO_OPTIONS: readonly string[] };
type BackTipoAcao = { ActionTypeInputSchema: Safe; ActionTypeUpdateSchema: Safe };

const PARTNER = { id: 5, name: "Escola", active: true };
const valid = (p: Partial<CampanhaForm> = {}): CampanhaForm => ({ ...toForm(makeCampanha()), ...p });

describe.runIf(hasBack)("espelho do front (shared/captacaoCampanha.ts) x contrato real do back", () => {
  let back: Back;
  let backCap: BackCaptacao;
  let backTipo: BackTipoAcao;
  let backMetas: BackMetas;
  beforeAll(async () => {
    back = (await import(/* @vite-ignore */ pathToFileURL(BACK_FILE).href)) as Back;
    backCap = (await import(/* @vite-ignore */ pathToFileURL(BACK_CAPTACAO).href)) as BackCaptacao;
    backTipo = (await import(/* @vite-ignore */ pathToFileURL(BACK_TIPO_ACAO).href)) as BackTipoAcao;
    backMetas = (await import(/* @vite-ignore */ pathToFileURL(BACK_METAS).href)) as BackMetas;
  });

  describe("domínios, limites e transições", () => {
    it("domínios fechados idênticos (valores e ordem)", () => {
      expect([...CAMPAIGN_STATUSES]).toEqual([...back.CAMPAIGN_STATUSES]);
      expect([...CAMPAIGN_ACTION_TYPES]).toEqual([...back.CAMPAIGN_ACTION_TYPES]);
      expect([...CAMPAIGN_LOCATION_TYPES]).toEqual([...back.CAMPAIGN_LOCATION_TYPES]);
      expect([...CAMPAIGN_AUDIENCE_KINDS]).toEqual([...back.CAMPAIGN_AUDIENCE_KINDS]);
      expect([...BLOOD_TYPES]).toEqual([...back.BLOOD_TYPES]);
    });

    it("as 27 UFs aceitas são as mesmas do back (BRAZIL_UFS)", () => {
      const backUfs = back.BRAZIL_UFS ?? backCap.BRAZIL_UFS;
      expect(backUfs, "o back deve exportar BRAZIL_UFS (captacaoCampanha.ts ou captacao.ts)").toBeDefined();
      expect([...BRAZIL_UFS].sort()).toEqual([...(backUfs ?? [])].sort());
    });

    it("regex do código e máquina de estados idênticas", () => {
      expect(CAMPAIGN_CODE_RE.source).toBe(back.CAMPAIGN_CODE_RE.source);
      expect(CAMPAIGN_TRANSITIONS).toEqual(back.CAMPAIGN_TRANSITIONS);
    });

    it("CAMPAIGN_LIMITS == LIMITS.campaign do back (+ faixa de idade e maioridade)", () => {
      const { age, adultAge, ...campaignOnly } = CAMPAIGN_LIMITS;
      expect(campaignOnly).toEqual(backCap.LIMITS.campaign);
      expect(age).toEqual(backCap.LIMITS.age);
      expect(adultAge).toBe(backCap.LIMITS.adultAge);
      expect(LIMITS.age).toEqual(backCap.LIMITS.age);
    });
  });

  describe("invariantes do estado final", () => {
    const corpus: CampaignInvariantState[] = [
      {},
      { startsOn: "2026-11-02", endsOn: "2026-11-01" },
      { startsOn: "2026-11-01", endsOn: "2026-11-01" },
      { minAge: 40, maxAge: 30 },
      { minAge: 17, acceptsMinors: false },
      { minAge: 17, acceptsMinors: true },
      { minAge: 18, acceptsMinors: false },
      { minAge: 0, maxAge: 0, acceptsMinors: null },
      { bookingOpensAt: new Date("2026-11-01T10:00:00Z"), bookingClosesAt: new Date("2026-11-01T10:00:00Z") },
      { bookingOpensAt: new Date("2026-11-01T10:00:00Z"), bookingClosesAt: new Date("2026-11-01T10:00:01Z") },
      { audienceKind: "FECHADO_PARCEIRO", partnerId: null },
      { audienceKind: "FECHADO_PARCEIRO", partnerId: 5 },
      { audienceKind: "ABERTO", partnerId: null },
      { locationType: "PARCEIRO", partnerId: null },
      { locationType: "PARCEIRO", partnerId: 5 },
      { locationType: "PARCEIRO", audienceKind: "FECHADO_PARCEIRO", partnerId: null },
      { locationType: "UNIDADE_FIXA", audienceKind: "ABERTO", partnerId: null },
    ];
    it.each(corpus.map((c, i) => [i, c] as const))("campaignInvariantErrors do front == back (caso %i)", (_i, state) => {
      expect(campaignInvariantErrors(state)).toEqual(back.campaignInvariantErrors(state));
    });
  });

  describe("janela de oferta (campaignBlocksOffer, em instante)", () => {
    const opens = "2026-06-10T12:00:00.000Z";
    const closes = "2026-06-20T20:00:00.000Z";
    const base = { status: "ACTIVE", startsOn: "2026-06-01", endsOn: "2026-06-30" };
    const cases: [string, Record<string, unknown>, string, string][] = [
      ["sem janela, dentro do período", base, "2026-06-10", "2026-06-10T15:00:00Z"],
      ["antes do início", base, "2026-05-31", "2026-05-31T15:00:00Z"],
      ["depois do fim", base, "2026-07-01", "2026-07-01T15:00:00Z"],
      ["não ACTIVE", { ...base, status: "PAUSED" }, "2026-06-10", "2026-06-10T15:00:00Z"],
      ["um instante antes de abrir", { ...base, bookingOpensAt: opens }, "2026-06-10", "2026-06-10T11:59:59.999Z"],
      ["no instante de abrir", { ...base, bookingOpensAt: opens }, "2026-06-10", opens],
      ["no instante de fechar", { ...base, bookingClosesAt: closes }, "2026-06-20", closes],
      ["um instante depois de fechar", { ...base, bookingClosesAt: closes }, "2026-06-20", "2026-06-20T20:00:00.001Z"],
      ["janela aberta antes do início não pré-abre", { ...base, bookingOpensAt: "2026-05-01T00:00:00Z" }, "2026-05-15", "2026-05-15T15:00:00Z"],
      ["pontas nulas", { ...base, bookingOpensAt: null, bookingClosesAt: null }, "2026-06-10", "2026-06-10T15:00:00Z"],
    ];
    it.each(cases)("front == back: %s", (_n, gate, today, now) => {
      expect(campaignBlocksOffer(gate as never, today, new Date(now))).toBe(back.campaignBlocksOffer(gate, today, new Date(now)));
    });
    it("campanha ausente não bloqueia nos dois lados", () => {
      expect(campaignBlocksOffer(null, "2026-06-10", new Date())).toBe(back.campaignBlocksOffer(null, "2026-06-10", new Date()));
    });
  });

  describe("corpo do formulário x CampaignInputSchema (strict) do back", () => {
    const parse = (f: CampanhaForm) => back.CampaignInputSchema.safeParse(toPayload(f));
    const why = (f: CampanhaForm) => parse(f).error?.issues.map((i) => `${i.path.join(".")}: ${i.message}`) ?? [];

    it("formulário válido passa no back e as chaves do corpo são EXATAMENTE as do schema (renomear um lado quebra o outro)", () => {
      expect(why(valid())).toEqual([]);
      // O front parou de enviar campos legados que o back ainda aceita (opcionais): o schema do back pode ter só estes a mais.
      const LEGACY_BACK_ONLY = ["goalAppointments", "goalBags", "responsibleUserId"];
      const backKeys = Object.keys(back.CampaignInputSchema._def.schema.shape).filter((k) => !LEGACY_BACK_ONLY.includes(k));
      expect(Object.keys(toPayload(valid())).sort()).toEqual(backKeys.sort());
    });

    it("o corpo mínimo (só obrigatórios, opcionais vazios) também passa", () => {
      const min = toForm(null);
      const f: CampanhaForm = {
        ...min, name: "Coleta", slug: "coleta", campaignCode: "COLETA-1", actionTypeId: "1", actionTypeName: "Outro", startsOn: "2026-11-01", endsOn: "2026-11-02",
        unitId: "1", serviceId: "10", goalDonors: "10",
      };
      expect(validateCampanhaForm(f)).toEqual({});
      expect(why(f)).toEqual([]);
    });

    // Cada caso: o front acusa erro E o back rejeita o corpo que sairia dele. (Valor válido: ambos aceitam.)
    const cases: [string, Partial<CampanhaForm>, boolean][] = [
      ["nome curto", { name: "A" }, false],
      ["nome com 150", { name: "n".repeat(150) }, true],
      ["nome com 151", { name: "n".repeat(151) }, false],
      ["slug com maiúscula", { slug: "Mutirao" }, false],
      ["slug com hífen duplo", { slug: "a--b" }, false],
      ["código minúsculo é normalizado", { campaignCode: "abc-1" }, true],
      ["código curto", { campaignCode: "AB" }, false],
      ["código começando por hífen", { campaignCode: "-ABC" }, false],
      ["código com 21", { campaignCode: "A".repeat(21) }, false],
      ["fim antes do início", { startsOn: "2026-12-01", endsOn: "2026-11-01" }, false],
      ["data inexistente", { startsOn: "2026-02-30" }, false],
      ["fuso inválido", { timezone: "Nao/Existe" }, false],
      ["UF com 3 letras", { state: "SPP" }, false],
      ["UF minúscula é normalizada", { state: "sp" }, true],
      ["UF inexistente", { state: "ZZ" }, false],
      ["UF minúscula de Sergipe", { state: "se" }, true],
      ["CEP curto", { zip: "123" }, false],
      ["CEP com máscara", { zip: "01001-000" }, true],
      ["complemento no limite", { addressComplement: "x".repeat(100) }, true],
      ["complemento acima do limite", { addressComplement: "x".repeat(101) }, false],
      ["meta de doadores zero", { goalDonors: "0" }, false],
      ["meta de doadores no teto", { goalDonors: "1000000" }, true],
      ["meta de doadores acima do teto", { goalDonors: "1000001" }, false],
      ["percentual de primeira vez 100", { goalFirstTimePct: "100" }, true],
      ["percentual de primeira vez 101", { goalFirstTimePct: "101" }, false],
      ["idade mínima maior que a máxima", { minAge: "50", maxAge: "40" }, false],
      ["menor de 18 sem aceitar menores", { minAge: "16", acceptsMinors: false }, false],
      ["menor de 18 aceitando menores", { minAge: "16", acceptsMinors: true }, true],
      ["peso acima do teto", { minWeightKg: "301" }, false],
      ["público fechado sem parceiro", { audienceKind: "FECHADO_PARCEIRO", partner: null }, false],
      ["público fechado com parceiro", { audienceKind: "FECHADO_PARCEIRO", partner: PARTNER }, true],
      ["local de parceiro sem parceiro", { locationType: "PARCEIRO", partner: null }, false],
      ["local de parceiro com parceiro", { locationType: "PARCEIRO", partner: PARTNER }, true],
      ["material em http", { materialUrls: "http://x.org/a.png" }, false],
      ["material https", { materialUrls: "https://x.org/a.png" }, true],
      ["material com credenciais", { materialUrls: "https://u:p@x.org/a.png" }, false],
      ["material em ftp", { materialUrls: "ftp://x.org/a" }, false],
      ["orçamento com 3 casas", { budgetPlanned: "1,001" }, false],
      ["orçamento negativo", { budgetPlanned: "-1" }, false],
      ["orçamento com 2 casas", { budgetPlanned: "1234,56" }, true],
      ["descrição acima do teto", { description: "d".repeat(2001) }, false],
    ];
    it.each(cases)("%s", (_name, mutation, ok) => {
      const f = valid(mutation);
      expect(Object.keys(validateCampanhaForm(f)).length === 0, `front: ${JSON.stringify(validateCampanhaForm(f))}`).toBe(ok);
      expect(parse(f).success, `back: ${why(f).join("; ")}`).toBe(ok);
    });

    describe("metas personalizadas (customGoals)", () => {
      const g0 = valid().customGoals;
      const meta0 = (m: Partial<MetaForm>) => ({ ...g0.metas[0], ...m });
      const goals = (g: Partial<GoalsForm>) => valid({ customGoals: { ...g0, ...g } });
      const oneMeta = (m: Partial<MetaForm>) => goals({ metas: [meta0(m)] });
      const opts = (n: number) => Array.from({ length: n }, (_, i) => ({ ...newOpcao(`Opção ${i}`) }));
      const manyMetas = (n: number) => Array.from({ length: n }, (_, i) => meta0({ id: null, nome: `Meta ${i}`, opcoes: [newOpcao("A"), newOpcao("B")] }));
      const manySituacoes = (n: number) => Array.from({ length: n }, (_, i) => ({ ...g0.situacoes[0], id: null, nome: `Situação ${i}` }));

      it("limites e domínios espelham o back", () => {
        expect(GOAL_LIMITS).toEqual(backMetas.GOAL_LIMITS);
        expect([...META_RESPONSE_TYPES]).toEqual([...backMetas.META_RESPONSE_TYPES]);
        expect([...SIM_NAO_OPTIONS]).toEqual([...backMetas.SIM_NAO_OPTIONS]);
      });

      const goalCases: [string, () => CampanhaForm, boolean][] = [
        ["sem metas nem situações", () => goals({ metas: [], situacoes: [] }), true],
        ["nome da meta com 60", () => oneMeta({ nome: "n".repeat(60) }), true],
        ["nome da meta com 61", () => oneMeta({ nome: "n".repeat(61) }), false],
        ["nome da meta vazio", () => oneMeta({ nome: "  " }), false],
        ["alvo da opção no teto", () => oneMeta({ opcoes: [{ ...newOpcao("A"), meta: "100000" }, newOpcao("B")] }), true],
        ["alvo da opção acima do teto", () => oneMeta({ opcoes: [{ ...newOpcao("A"), meta: "100001" }, newOpcao("B")] }), false],
        ["alvo da opção zero", () => oneMeta({ opcoes: [{ ...newOpcao("A"), meta: "0" }, newOpcao("B")] }), false],
        ["pergunta sem texto", () => oneMeta({ perguntar: true, perguntaTexto: " " }), false],
        ["pergunta com texto de 200", () => oneMeta({ perguntar: true, perguntaTexto: "p".repeat(200) }), true],
        ["pergunta com texto de 201", () => oneMeta({ perguntar: true, perguntaTexto: "p".repeat(201) }), false],
        ["obrigatória sem perguntar", () => oneMeta({ perguntar: false, obrigatoria: true }), false],
        ["lista sem opções", () => oneMeta({ perguntar: false, opcoes: [] }), false],
        ["lista com uma opção e pergunta", () => oneMeta({ perguntar: true, perguntaTexto: "Qual?", opcoes: [newOpcao("A")] }), false],
        ["lista com uma opção sem pergunta", () => oneMeta({ perguntar: false, opcoes: [newOpcao("A")] }), true],
        ["opção repetida sem acento/caixa", () => oneMeta({ opcoes: [newOpcao("Árvore"), newOpcao("arvore")] }), false],
        ["30 opções", () => oneMeta({ opcoes: opts(30) }), true],
        ["31 opções", () => oneMeta({ opcoes: opts(31) }), false],
        ["Sim ou não com as opções fixas", () => oneMeta(withResponseType(meta0({}), "SIM_NAO")), true],
        ["10 metas", () => goals({ metas: manyMetas(10) }), true],
        ["11 metas", () => goals({ metas: manyMetas(11) }), false],
        ["nomes de meta repetidos", () => goals({ metas: [meta0({ id: null, nome: "Tipo" }), meta0({ id: null, nome: "tipo" })] }), false],
        ["10 situações", () => goals({ situacoes: manySituacoes(10) }), true],
        ["11 situações", () => goals({ situacoes: manySituacoes(11) }), false],
        ["nome da situação com 81", () => goals({ situacoes: [{ ...g0.situacoes[0], nome: "s".repeat(81) }] }), false],
        ["situação com pergunta sem texto", () => goals({ situacoes: [{ ...g0.situacoes[0], perguntar: true, perguntaTexto: "" }] }), false],
        ["situação com alvo acima do teto", () => goals({ situacoes: [{ ...g0.situacoes[0], meta: "100001" }] }), false],
      ];
      it.each(goalCases)("%s", (_n, make, ok) => {
        const f = make();
        expect(Object.keys(validateCampanhaForm(f)).length === 0, `front: ${JSON.stringify(validateCampanhaForm(f))}`).toBe(ok);
        expect(parse(f).success, `back: ${why(f).join("; ")}`).toBe(ok);
      });

      it("os caminhos de erro do front são os mesmos do back (erros por campo)", () => {
        const paths = (f: CampanhaForm) => ({
          front: Object.keys(validateCampanhaForm(f)).filter((k) => k.startsWith("customGoals")).sort(),
          back: [...new Set((parse(f).error?.issues ?? []).map((i) => i.path.join(".")))].sort(),
        });
        // Regras de formato do campo (o zod do back as acusa primeiro) e regras entre campos (superRefine) vêm em rodadas separadas.
        const format = paths(oneMeta({ nome: "", opcoes: [{ ...newOpcao("A"), meta: "0" }, newOpcao("B")] }));
        expect(format.front).toEqual(format.back);
        expect(format.front).toEqual(["customGoals.metas.0.nome", "customGoals.metas.0.opcoes.0.meta"]);
        const cross = paths(oneMeta({ perguntar: true, perguntaTexto: "", opcoes: [newOpcao("Repetida"), newOpcao("repetida")] }));
        expect(cross.front).toEqual(cross.back);
        expect(cross.front).toEqual(["customGoals.metas.0.opcoes.1.nome", "customGoals.metas.0.perguntaTexto"]);
      });

      it("o corpo manda as colunas legadas neutras e o back não as exige preenchidas", () => {
        const body = toPayload(valid());
        expect(body).toMatchObject({ goalByBloodType: null, priorityBloodTypes: [] });
        expect(body.customGoals.metas[0].opcoes.map((o) => o.nome)).toEqual(["O-", "A+", "B+"]);
      });
    });

    it("requiredFields: null e as escolhas válidas passam; 'OFF' explícito e campo desconhecido são recusados pelo back", () => {
      const body = toPayload(valid());
      const ok = (requiredFields: unknown) => back.CampaignInputSchema.safeParse({ ...body, requiredFields }).success;
      expect(ok(null)).toBe(true);
      expect(ok({})).toBe(true);
      expect(ok({ phone: "REQUIRED", cpf: "OPTIONAL", birthDate: "REQUIRED" })).toBe(true);
      expect(ok({ cpf: "OFF" })).toBe(false);
      expect(ok({ email: "REQUIRED" })).toBe(false);
      // todas as combinações que o formulário consegue montar são aceitas
      const choices = ["REQUIRED", "OPTIONAL", "OFF"] as const;
      for (const phone of choices) for (const cpf of choices) for (const birthDate of choices) {
        for (const age of [{ minAge: "", maxAge: "", acceptsMinors: false }, { minAge: "18", maxAge: "", acceptsMinors: false }, { minAge: "", maxAge: "", acceptsMinors: true }]) {
          expect(parse(valid({ ...age, requiredFields: { phone, cpf, birthDate } })).success, `${phone}/${cpf}/${birthDate}/${JSON.stringify(age)}`).toBe(true);
        }
      }
    });

    it("escolha efetiva do front == effectiveRequiredFields do back (corpus idade x nascimento)", () => {
      const backEffective = (backCap as unknown as { effectiveRequiredFields: (r: object, p: object) => Record<string, string> }).effectiveRequiredFields;
      const ages = [
        { minAge: "", maxAge: "", acceptsMinors: false }, { minAge: "16", maxAge: "", acceptsMinors: true }, { minAge: "18", maxAge: "", acceptsMinors: false },
        { minAge: "", maxAge: "65", acceptsMinors: false }, { minAge: "", maxAge: "", acceptsMinors: true }, { minAge: "0", maxAge: "0", acceptsMinors: true },
      ];
      for (const age of ages) for (const birthDate of ["REQUIRED", "OPTIONAL", "OFF"] as const) {
        const f = valid({ ...age, requiredFields: { phone: "REQUIRED", cpf: "OFF", birthDate } });
        const asked = Object.fromEntries(Object.entries(f.requiredFields).filter(([, v]) => v !== "OFF"));
        const policy = { minAge: age.minAge === "" ? null : Number(age.minAge), maxAge: age.maxAge === "" ? null : Number(age.maxAge), acceptsMinors: age.acceptsMinors };
        expect(toPayload(f).requiredFields, JSON.stringify([age, birthDate])).toEqual(backEffective(asked, policy));
      }
    });

    it("isHttpsUrl do front == regra de URL do back (via materiais)", () => {
      for (const url of ["https://x.org", "http://x.org", "https://u@x.org", "ftp://x.org", "x.org", "https://"]) {
        expect(isHttpsUrl(url), url).toBe(parse(valid({ materialUrls: url })).success);
      }
    });

    it("PUT parcial do diff passa no CampaignUpdateSchema; status só pelo PATCH", () => {
      expect(back.CampaignUpdateSchema.safeParse({ name: "Novo", publicText: null, goalFirstTimePct: null }).success).toBe(true);
      expect(back.CampaignUpdateSchema.safeParse({ status: "ACTIVE" }).success).toBe(false);
      for (const status of CAMPAIGN_STATUSES) expect(back.CampaignStatusPatchSchema.safeParse({ status }).success).toBe(true);
    });
  });

  describe("tipos de ação", () => {
    it("ACTION_TYPE_LIMITS == LIMITS.actionType do back", () => {
      expect(ACTION_TYPE_LIMITS).toEqual(backCap.LIMITS.actionType);
    });

    const inputs: [string, ActionTypeInput, boolean][] = [
      ["só o nome", { nome: "Feira" }, true],
      ["nome + descrição + ativo", { nome: "Feira", descricao: "Em escolas", ativo: false }, true],
      ["descrição nula", { nome: "Feira", descricao: null }, true],
      ["nome curto", { nome: "F" }, false],
      ["nome com 60", { nome: "n".repeat(60) }, true],
      ["nome com 61", { nome: "n".repeat(61) }, false],
      ["descrição com 300", { nome: "Feira", descricao: "d".repeat(300) }, true],
      ["descrição com 301", { nome: "Feira", descricao: "d".repeat(301) }, false],
    ];
    it.each(inputs)("corpo de POST/PATCH aceito/recusado igual ao back: %s", (_n, body, ok) => {
      expect(backTipo.ActionTypeInputSchema.safeParse(body).success).toBe(ok);
      expect(backTipo.ActionTypeUpdateSchema.safeParse(body).success).toBe(ok);
    });

    it("PATCH parcial (ativo) e campo desconhecido (strict)", () => {
      expect(backTipo.ActionTypeUpdateSchema.safeParse({ ativo: false }).success).toBe(true);
      expect(backTipo.ActionTypeUpdateSchema.safeParse({ nome: "Feira", id: 1 }).success).toBe(false);
    });

    it("o corpo da campanha usa actionTypeId e o back recusa o legado actionType (strict)", () => {
      const body = toPayload(valid());
      expect(body).toMatchObject({ actionTypeId: 2 });
      expect(body).not.toHaveProperty("actionType");
      expect(back.CampaignInputSchema.safeParse({ ...body, actionType: "MUTIRAO" }).success).toBe(false);
    });

    it("ActionTypeDto do front aceita a forma do back", () => {
      const dto = { id: 1, nome: "Feira", descricao: null, ativo: true, campaignCount: 0, createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-01T00:00:00Z" };
      expect(ActionTypeDtoSchema.safeParse(dto).success).toBe(true);
    });
  });

  describe("respostas", () => {
    it("indicadores calculados pelo back passam no schema do front", () => {
      const out = back.campaignIndicators({ goalDonors: 300, goalAppointments: null }, { totalAgendas: 2, byStatus: { AGENDADO: 3, COMPARECEU: 4, FALTOU: 1, CANCELADO: 2 } });
      expect(CampaignIndicatorsSchema.safeParse(out).success).toBe(true);
      expect(out).toMatchObject({ scheduled: 3, attended: 4, noShow: 1, cancelled: 2 });
    });
  });
});
