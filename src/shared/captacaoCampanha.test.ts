import { describe, it, expect } from "vitest";
import { AgendaSchema, PublicAgendaSchema } from "./captacao";
import {
  CAMPAIGN_STATUSES, CAMPAIGN_TRANSITIONS, CampaignDetailSchema, CampaignGeneratedAgendaSchema, CampaignListResponseSchema,
  campaignInvariantErrors, canTransitionCampaign,
} from "./captacaoCampanha";
import { makeCampanha, makeListItem } from "@/components/captacao/campanha/testFixtures";
import { makeAgenda } from "@/components/captacao/testFixtures";
import { makePublicAgenda } from "@/components/agendar/testFixtures";

describe("respostas das campanhas (zod)", () => {
  it("detalhe completo passa; metas por tipo, datas e listas são preservadas", () => {
    const parsed = CampaignDetailSchema.parse(makeCampanha());
    expect(parsed.goalByBloodType).toEqual({ "O-": 40, "A+": 60 });
    expect(parsed.agendas).toHaveLength(1);
    expect(parsed.indicators.progress.donors.pct).toBe(50);
  });

  it("rejeita status, tipo sanguíneo e tipo de ação fora do domínio", () => {
    expect(CampaignDetailSchema.safeParse({ ...makeCampanha(), effectiveStatus: "PAUSING" }).success).toBe(false);
    expect(CampaignDetailSchema.safeParse({ ...makeCampanha(), priorityBloodTypes: ["Z+"] }).success).toBe(false);
    expect(CampaignDetailSchema.safeParse({ ...makeCampanha(), actionType: "FESTA" }).success).toBe(false);
  });

  it("lista paginada e agenda gerada", () => {
    expect(CampaignListResponseSchema.safeParse({ items: [makeListItem()], total: 1, page: 1, limit: 20 }).success).toBe(true);
    expect(CampaignListResponseSchema.safeParse({ items: [{ ...makeListItem(), indicators: undefined }], total: 1, page: 1, limit: 20 }).success).toBe(false);
    const agenda = { ...makeAgenda({ status: "DRAFT" }), campanhaId: 3 };
    expect(CampaignGeneratedAgendaSchema.parse({ campaignId: 3, agenda }).agenda.campanhaId).toBe(3);
  });
});

describe("domínio espelhado", () => {
  it("transições: terminais sem saída; ativar só de rascunho/pausada", () => {
    expect(CAMPAIGN_STATUSES.filter((s) => CAMPAIGN_TRANSITIONS[s].length === 0)).toEqual(["ENDED", "CANCELLED"]);
    expect(canTransitionCampaign("DRAFT", "ACTIVE")).toBe(true);
    expect(canTransitionCampaign("DRAFT", "PAUSED")).toBe(false);
    expect(canTransitionCampaign("PAUSED", "ACTIVE")).toBe(true);
    expect(canTransitionCampaign("ENDED", "ACTIVE")).toBe(false);
  });

  it("invariantes: todas as regras acusam o campo certo", () => {
    expect(campaignInvariantErrors({})).toEqual({});
    expect(Object.keys(campaignInvariantErrors({
      startsOn: "2026-11-02", endsOn: "2026-11-01", minAge: 17, maxAge: 10, acceptsMinors: false,
      bookingOpensAt: new Date(2), bookingClosesAt: new Date(1), audienceKind: "FECHADO_PARCEIRO", partnerName: null, latitude: 1, longitude: null,
    })).sort()).toEqual(["acceptsMinors", "bookingClosesAt", "endsOn", "longitude", "maxAge", "partnerName"]);
  });
});

describe("agenda: vínculo com a campanha e JSON público", () => {
  it("AgendaSchema tolera ausência de campanhaId (back anterior) e lê o vínculo", () => {
    const base = { ...makeAgenda() } as Record<string, unknown>;
    delete base.campanhaId;
    expect(AgendaSchema.parse(base).campanhaId).toBeUndefined();
    expect(AgendaSchema.parse({ ...base, campanhaId: 3 }).campanhaId).toBe(3);
    expect(AgendaSchema.parse({ ...base, campanhaId: null }).campanhaId).toBeNull();
  });

  it("PublicAgendaSchema: campaign opcional (default null) e restrita a nome/texto/período", () => {
    const { campaign: _omit, ...withoutCampaign } = makePublicAgenda();
    void _omit;
    expect(PublicAgendaSchema.parse(withoutCampaign).campaign).toBeNull();
    const camp = { name: "Mutirão", publicText: null, startsOn: "2026-11-01", endsOn: "2026-11-30" };
    expect(PublicAgendaSchema.parse({ ...withoutCampaign, campaign: camp }).campaign).toEqual(camp);
    // O front não carrega nada além da whitelist, mesmo que o back enviasse.
    expect(PublicAgendaSchema.parse({ ...withoutCampaign, campaign: { ...camp, goalDonors: 300 } }).campaign).toEqual(camp);
    expect(PublicAgendaSchema.safeParse({ ...withoutCampaign, campaign: { name: "x" } }).success).toBe(false);
  });
});
