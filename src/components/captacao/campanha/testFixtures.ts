import type { CampaignDetail, CampaignListItem } from "@/shared/captacaoCampanha";

const indicators: CampaignListItem["indicators"] = {
  totalAgendas: 2, scheduled: 10, attended: 150, noShow: 5, cancelled: 3,
  progress: { donors: { goal: 300, value: 150, pct: 50 }, appointments: { goal: 400, value: 165, pct: 41 } },
};

const goals: CampaignDetail["goals"] = {
  metas: [{
    id: 7, nome: "Tipo sanguíneo", tipoResposta: "LISTA", perguntar: true, perguntaTexto: "Qual é o seu tipo sanguíneo?", obrigatoria: false, ordem: 0,
    opcoes: [
      { id: 70, nome: "O-", meta: 40, prioritaria: true, ordem: 0 },
      { id: 71, nome: "A+", meta: 60, prioritaria: false, ordem: 1 },
      { id: 72, nome: "B+", meta: null, prioritaria: false, ordem: 2 },
    ],
  }],
  situacoes: [{ id: 9, nome: "Primeira doação", meta: 50, perguntar: false, perguntaTexto: null, ordem: 0 }],
};

const goalsProgress: CampaignDetail["goalsProgress"] = {
  metas: [{
    id: 7, nome: "Tipo sanguíneo", semMeta: { opcoes: 1, realizado: 3, suppressed: false }, semResposta: 20,
    opcoes: [
      { id: 70, nome: "O-", realizado: 10, meta: 40, pct: 25, prioritaria: true, suppressed: false },
      { id: 71, nome: "A+", realizado: 60, meta: 60, pct: 100, prioritaria: false, suppressed: false },
      { id: 72, nome: "B+", realizado: 3, meta: null, pct: null, prioritaria: false, suppressed: false },
    ],
  }],
  situacoes: [{ id: 9, nome: "Primeira doação", realizado: 30, meta: 50, pct: 60, suppressed: false }],
};

/** Detalhe de campanha mínimo e válido para os testes (ativa, 01 a 30/11/2026, unidade 1 / serviço 10). */
export const makeCampanha = (p: Partial<CampaignDetail> = {}): CampaignDetail => ({
  id: 3,
  name: "Mutirão de Verão",
  slug: "mutirao-de-verao",
  campaignCode: "MUTIRAO-VERAO",
  actionType: "MUTIRAO",
  actionTypeId: 2,
  actionTypeName: "Mutirão",
  actionTypeDescription: "Coleta em local público.",
  status: "ACTIVE",
  effectiveStatus: "ACTIVE",
  description: "Coleta em praça pública.",
  publicText: "Venha doar sangue!",
  startsOn: "2026-11-01",
  endsOn: "2026-11-30",
  timezone: "America/Sao_Paulo",
  bookingOpensAt: "2026-11-01T11:00:00.000Z",
  bookingClosesAt: null,
  unitId: 1,
  unitName: "Hemocentro",
  serviceId: 10,
  serviceName: "Coleta",
  locationType: "UNIDADE_MOVEL",
  addressLine: "Praça Central",
  addressNumber: "S/N",
  addressComplement: null,
  district: "Centro",
  city: "São Paulo",
  state: "SP",
  zip: "01001000",
  locationNotes: null,
  goalDonors: 300,
  goalFirstTimePct: 30,
  goalByBloodType: { "O-": 40, "A+": 60 },
  minAge: 18,
  maxAge: 69,
  acceptsMinors: false,
  minWeightKg: 50,
  requiredFields: { phone: "REQUIRED", birthDate: "REQUIRED" },
  priorityBloodTypes: ["O-", "A+"],
  audienceKind: "ABERTO",
  preDonationGuidance: "Alimente-se bem.",
  partner: null,
  utmSource: "instagram",
  utmMedium: "social",
  utmCampaign: "verao",
  materialUrls: ["https://exemplo.org/cartaz.pdf"],
  internalNotes: null,
  budgetPlanned: 1500.5,
  budgetActual: null,
  createdBy: 1,
  createdAt: "2026-10-20T12:00:00.000Z",
  updatedAt: "2026-10-20T12:00:00.000Z",
  indicators,
  agendas: [{ id: 21, slug: "mutirao-de-verao-agenda", name: "Mutirão de Verão - Agenda", status: "DRAFT" }],
  agendaPrefill: {
    slug: "mutirao-de-verao", name: "Mutirão de Verão", description: "Coleta em praça pública.", instructions: "Venha doar sangue!",
    unitId: 1, serviceId: 10, timezone: "America/Sao_Paulo", startsOn: "2026-11-01", endsOn: "2026-11-30", minAge: 18, maxAge: 69, acceptsMinors: false,
    requiredFields: { phone: "REQUIRED", birthDate: "REQUIRED" },
  },
  goals,
  goalsProgress,
  ...p,
});

/** Item de listagem (o detalhe serve: tem tudo que o item tem, além de agendas e sugestão). */
export const makeListItem = (p: Partial<CampaignDetail> = {}): CampaignListItem => makeCampanha(p);
