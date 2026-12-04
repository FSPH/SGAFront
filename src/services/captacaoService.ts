import { BookingPageDtoSchema, type BookingPageDto, type BookingPageInput } from "@/shared/captacaoPagina";
import { apiClient } from "@/lib/apiClient";
import {
  AgendaSchema, AgendaPreviewSchema, QuestionnaireStateSchema, QuestionarioSchema, AppointmentPageSchema, AppointmentDetailSchema, AdminDayAppointmentPageSchema,
  CalendarSummarySchema, CalendarItemsSchema, type CalendarSummary, type CalendarItems,
  type Agenda, type AgendaInput, type AgendaPreview, type AgendaRegraInput, type BloqueioInput, type QuestionnaireState,
  type Questionario, type QuestionarioInput, type AppointmentPage, type AdminDayAppointmentPage, type AppointmentDetail, type AppointmentStatus,
  type AttendanceStatus, type AgendaStatus, type PersonSearchInput, type PersonSearchResult, type SameIpCancelResult,
  PersonSearchResultSchema, SameIpCancelSchema, ConsentConfigSchema, type ConsentConfig, type ConsentConfigInput,
} from "@/shared/captacao";
import {
  CampaignDetailSchema, CampaignGeneratedAgendaSchema, CampaignListResponseSchema,
  type CampaignDetail, type CampaignGeneratedAgenda, type CampaignInput, type CampaignListFilters, type CampaignListResponse, type CampaignStatus, type CampaignUpdate,
} from "@/shared/captacaoCampanha";
import { CampaignInviteSchema, InviteEmailQueuedSchema, type CampaignInvite } from "@/shared/captacaoConvite";
import {
  PartnerDeleteResultSchema, PartnerDtoSchema, PartnerListResponseSchema,
  type PartnerDto, type PartnerInput, type PartnerListFilters, type PartnerListResponse, type PartnerUpdate,
} from "@/shared/captacaoParceiro";
import {
  ActionTypeDeleteResultSchema, ActionTypeDtoSchema, ActionTypeListResponseSchema,
  type ActionTypeDto, type ActionTypeInput, type ActionTypeListResponse, type ActionTypeUpdate,
} from "@/shared/captacaoTipoAcao";
import { z } from "zod";

/** Admin da Captação (`/api/admin/captacao`, só administradores). */
const BASE = "/api/admin/captacao";

/** Valida a resposta com zod; divergência de contrato vira erro explícito. */
async function request<S extends z.ZodTypeAny>(path: string, schema: S, init?: RequestInit): Promise<z.infer<S>> {
  const raw = await apiClient<unknown>(`${BASE}${path}`, init);
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    // Só caminho e código: `received`/mensagens podem carregar dado pessoal da resposta.
    console.error("Resposta da Captação fora do contrato:", parsed.error.issues.map((i) => ({ path: i.path.join("."), code: i.code })));
    throw new Error("A resposta do servidor não corresponde ao formato esperado.");
  }
  return parsed.data;
}

const json = (method: string, body?: unknown): RequestInit => ({
  method,
  ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
});

const query = (params: Record<string, string | number | undefined | null>) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : "";
};

const SuccessSchema = z.object({ success: z.boolean() });
const CancelSchema = z.object({ id: z.number(), status: z.literal("CANCELADO"), alreadyCancelled: z.boolean() });
/** Senha emitida (ou reaproveitada) no check-in; só vem em COMPARECEU. */
export const AttendanceTicketSchema = z.object({
  id: z.number(),
  ticketNumber: z.string(),
  isPriority: z.boolean(),
  priorityType: z.string().nullable(),
  serviceName: z.string(),
});
export const AttendanceSchema = z.object({
  id: z.number(),
  status: z.enum(["COMPARECEU", "FALTOU"]),
  ticket: AttendanceTicketSchema.optional(),
});
export type AttendanceTicket = z.infer<typeof AttendanceTicketSchema>;
export type AttendanceResult = z.infer<typeof AttendanceSchema>;
const AnonymizeSchema = z.object({ id: z.number(), anonymized: z.literal(true), alreadyAnonymized: z.boolean() });
const ResendSchema = z.object({ id: z.number(), status: z.literal("PENDING") });

export interface AppointmentFilters {
  from?: string;
  to?: string;
  status?: AppointmentStatus;
  page?: number;
  limit?: number;
}

/** Filtros de "Agendados do dia" (`date` omitido = hoje em America/Sao_Paulo, decidido pelo back). */
/** Período do calendário (YYYY-MM-DD, no fuso da agenda). */
export interface CalendarFilters {
  from: string;
  to: string;
  unitId?: number;
  serviceId?: number;
  status?: AppointmentStatus;
}

export interface DayAppointmentFilters {
  date?: string;
  unitId?: number;
  serviceId?: number;
  status?: AppointmentStatus;
  page?: number;
  limit?: number;
}

/** Corpo de POST /campanhas/:id/agenda: o de POST /agendas (sempre DRAFT) + janelas e bloqueios opcionais. */
export type CampaignAgendaInput = AgendaInput & { regras?: AgendaRegraInput[]; bloqueios?: BloqueioInput[] };

export const captacaoService = {
  /** `semCampanha` lista só agendas avulsas (sem campanha); `serviceId` filtra por serviço. */
  listAgendas: (filters: { unitId?: number; serviceId?: number; status?: AgendaStatus; semCampanha?: boolean } = {}): Promise<Agenda[]> =>
    request(`/agendas${query({ unitId: filters.unitId, serviceId: filters.serviceId, status: filters.status, semCampanha: filters.semCampanha ? "true" : undefined })}`, z.array(AgendaSchema)),
  getAgenda: (id: number): Promise<Agenda> => request(`/agendas/${id}`, AgendaSchema),
  createAgenda: (data: AgendaInput): Promise<Agenda> => request("/agendas", AgendaSchema, json("POST", data)),
  updateAgenda: (id: number, data: Partial<AgendaInput>): Promise<Agenda> =>
    request(`/agendas/${id}`, AgendaSchema, json("PUT", data)),
  deleteAgenda: (id: number) => request(`/agendas/${id}`, SuccessSchema, json("DELETE")),

  replaceRegras: (id: number, regras: AgendaRegraInput[]): Promise<Agenda> =>
    request(`/agendas/${id}/regras`, AgendaSchema, json("PUT", { regras })),
  replaceBloqueios: (id: number, bloqueios: BloqueioInput[]): Promise<Agenda> =>
    request(`/agendas/${id}/bloqueios`, AgendaSchema, json("PUT", { bloqueios })),
  preview: (id: number, range: { from?: string; to?: string } = {}): Promise<AgendaPreview> =>
    request(`/agendas/${id}/preview${query(range)}`, AgendaPreviewSchema),

  getQuestionnaire: (id: number): Promise<QuestionnaireState> => request(`/agendas/${id}/questionario`, QuestionnaireStateSchema),
  saveQuestionnaire: (id: number, data: QuestionarioInput): Promise<Questionario> =>
    request(`/agendas/${id}/questionario`, QuestionarioSchema, json("PUT", data)),
  publishQuestionnaire: (id: number): Promise<Questionario> =>
    request(`/agendas/${id}/questionario/publicar`, QuestionarioSchema, json("POST")),

  listAppointments: (agendaId: number, filters: AppointmentFilters = {}): Promise<AppointmentPage> =>
    request(`/agendas/${agendaId}/agendamentos${query({ ...filters })}`, AppointmentPageSchema),
  /** Agendamentos de todas as agendas num dia (sem dado de busca: nome/CPF/e-mail só vão no corpo, ver `searchDayAppointments`). */
  listDayAppointments: (filters: DayAppointmentFilters = {}): Promise<AdminDayAppointmentPage> =>
    request(`/agendamentos${query({ ...filters })}`, AdminDayAppointmentPageSchema),
  /** Igual a `listDayAppointments` com busca por nome/CPF/e-mail em `q`, no CORPO (nunca na URL, que cai em log). */
  searchDayAppointments: (q: string, filters: DayAppointmentFilters = {}): Promise<AdminDayAppointmentPage> =>
    request("/agendamentos/dia/busca", AdminDayAppointmentPageSchema, json("POST", { ...filters, q })),
  /** Totais por dia e situação (visão mensal; só Gestão; até 42 dias). */
  getCalendarSummary: (f: Omit<CalendarFilters, "status">): Promise<CalendarSummary> =>
    request(`/agendamentos/calendario/resumo${query({ ...f })}`, CalendarSummarySchema),
  /** Agendamentos do período (visão semanal/diária; só Gestão; até 8 dias). */
  listCalendarItems: (f: CalendarFilters): Promise<CalendarItems> =>
    request(`/agendamentos/calendario/itens${query({ ...f })}`, CalendarItemsSchema),
  getAppointment: (id: number): Promise<AppointmentDetail> => request(`/agendamentos/${id}`, AppointmentDetailSchema),
  cancelAppointment: (id: number) => request(`/agendamentos/${id}/cancelar`, CancelSchema, json("POST")),
  /** Abuso: cancela os ativos futuros da mesma agenda vindos da mesma rede deste agendamento (inclusive ele). */
  cancelSameIp: (id: number): Promise<SameIpCancelResult> =>
    request(`/agendamentos/${id}/cancelar-mesmo-ip`, SameIpCancelSchema, json("POST")),
  /** Busca por titular em todas as agendas. CPF/e-mail vão no CORPO (nunca na URL, que cai em log). */
  searchByPerson: (input: PersonSearchInput): Promise<PersonSearchResult> =>
    request("/agendamentos/busca", PersonSearchResultSchema, json("POST", input)),
  setAttendance: (id: number, status: AttendanceStatus): Promise<AttendanceResult> =>
    request(`/agendamentos/${id}/status`, AttendanceSchema, json("PATCH", { status })),
  anonymizeAppointment: (id: number) => request(`/agendamentos/${id}`, AnonymizeSchema, json("DELETE")),
  resendEmail: (emailId: number) => request(`/emails/${emailId}/reenviar`, ResendSchema, json("POST")),

  /** Consentimento GLOBAL (aviso de privacidade, saúde, responsável). Só administrador: gestão/atendimento recebem 403. */
  getConsentConfig: (): Promise<ConsentConfig> => request("/consent-config", ConsentConfigSchema),
  /** Substitui os três textos; `ifVersion` = versão vista (409 CONSENT_CONFIG_CONFLICT se divergir). A versão nova é do servidor. */
  updateConsentConfig: (input: ConsentConfigInput): Promise<ConsentConfig> =>
    request("/consent-config", ConsentConfigSchema, json("PUT", input)),

  /** Campanhas (só Gestão). Lista paginada com indicadores agregados por item. */
  listCampanhas: (filters: CampaignListFilters = {}): Promise<CampaignListResponse> =>
    request(`/campanhas${query({ ...filters })}`, CampaignListResponseSchema),
  getCampanha: (id: number): Promise<CampaignDetail> => request(`/campanhas/${id}`, CampaignDetailSchema),
  /** Nasce sempre em rascunho. */
  createCampanha: (data: CampaignInput): Promise<CampaignDetail> => request("/campanhas", CampaignDetailSchema, json("POST", data)),
  /** Parcial: campo ausente = não muda; `null` limpa os opcionais. `status` não passa por aqui. */
  updateCampanha: (id: number, data: CampaignUpdate): Promise<CampaignDetail> =>
    request(`/campanhas/${id}`, CampaignDetailSchema, json("PUT", data)),
  /** 409 HAS_AGENDAS se houver agenda vinculada. */
  deleteCampanha: (id: number) => request(`/campanhas/${id}`, SuccessSchema, json("DELETE")),
  setCampanhaStatus: (id: number, status: CampaignStatus): Promise<CampaignDetail> =>
    request(`/campanhas/${id}/status`, CampaignDetailSchema, json("PATCH", { status })),
  /** Cria a agenda (sempre DRAFT, unidade/serviço da campanha) já vinculada à campanha. */
  createCampanhaAgenda: (id: number, data: CampaignAgendaInput): Promise<CampaignGeneratedAgenda> =>
    request(`/campanhas/${id}/agenda`, CampaignGeneratedAgendaSchema, json("POST", data)),

  /** Vincula uma agenda comum à campanha (idempotente). 409 AGENDA_ALREADY_LINKED, CAMPAIGN_CLOSED ou APPOINTMENTS_OUTSIDE_PERIOD. */
  linkCampanhaAgenda: (id: number, agendaId: number): Promise<CampaignGeneratedAgenda> =>
    request(`/campanhas/${id}/agendas/${agendaId}`, CampaignGeneratedAgendaSchema, json("PUT")),
  /** Desvincula a agenda da campanha (idempotente; `campanhaId` volta null). */
  unlinkCampanhaAgenda: (id: number, agendaId: number): Promise<CampaignGeneratedAgenda> =>
    request(`/campanhas/${id}/agendas/${agendaId}`, CampaignGeneratedAgendaSchema, json("DELETE")),

  /** Link de convite da campanha FECHADA. `enabled: false` nas demais; `url`/`shortUrl` nulos sem origem pública no servidor. */
  getCampaignInvite: (id: number): Promise<CampaignInvite> => request(`/campanhas/${id}/convite`, CampaignInviteSchema),
  /** "Gerar novo link": o anterior deixa de valer. 409 CAMPAIGN_NOT_CLOSED. */
  rotateCampaignInvite: (id: number): Promise<CampaignInvite> => request(`/campanhas/${id}/convite/novo`, CampaignInviteSchema, json("POST")),
  /** Enfileira o e-mail ao coordenador do parceiro. 400 `fields.partnerEmail`, 409 CAMPAIGN_NOT_CLOSED, 503 MAILER_DISABLED, 429 EMAIL_RECIPIENT_LIMIT. */
  sendCampaignInviteEmail: (id: number): Promise<{ queued: true }> =>
    request(`/campanhas/${id}/convite/enviar-email`, InviteEmailQueuedSchema, json("POST")),

  /** Parceiros (só Gestão). `active` filtra por situação; sem ele vêm todos. */
  listParceiros: (filters: PartnerListFilters = {}): Promise<PartnerListResponse> =>
    request(`/parceiros${query({ q: filters.q, active: filters.active === undefined ? undefined : String(filters.active), page: filters.page, limit: filters.limit })}`, PartnerListResponseSchema),
  /** 409 PARTNER_CONFLICT (`fields.name`; o corpo traz o parceiro existente) ou `fields.cnpj` para CNPJ duplicado. */
  createParceiro: (data: Partial<PartnerInput> & Pick<PartnerInput, "name">): Promise<PartnerDto> =>
    request("/parceiros", PartnerDtoSchema, json("POST", data)),
  /** Parcial: campo ausente = não muda; `null` limpa os opcionais; `active` inativa/reativa. */
  updateParceiro: (id: number, data: PartnerUpdate): Promise<PartnerDto> => request(`/parceiros/${id}`, PartnerDtoSchema, json("PUT", data)),
  /** Com campanhas vinculadas o parceiro é inativado; sem, é apagado. */
  deleteParceiro: (id: number) => request(`/parceiros/${id}`, PartnerDeleteResultSchema, json("DELETE")),

  /** Tipos de ação (só Gestão): lista todos, inclusive inativos; quem filtra os ativos é o chamador. */
  listActionTypes: (): Promise<ActionTypeListResponse> => request("/tipos-acao", ActionTypeListResponseSchema),
  /** 409 ACTION_TYPE_CONFLICT (`fields.nome`; o corpo traz o tipo existente em `existing`). */
  createActionType: (data: ActionTypeInput): Promise<ActionTypeDto> => request("/tipos-acao", ActionTypeDtoSchema, json("POST", data)),
  updateActionType: (id: number, data: ActionTypeUpdate): Promise<ActionTypeDto> => request(`/tipos-acao/${id}`, ActionTypeDtoSchema, json("PATCH", data)),
  /** 409 TYPE_IN_USE (`campaignCount` no corpo): tipo usado por campanhas só pode ser desativado. */
  deleteActionType: (id: number) => request(`/tipos-acao/${id}`, ActionTypeDeleteResultSchema, json("DELETE")),

  /** Página de agendamento (só Gestão). PUT grava a configuração inteira; 400 traz `fields` por campo. */
  getBookingPage: (): Promise<BookingPageDto> => request("/pagina", BookingPageDtoSchema),
  updateBookingPage: (data: BookingPageInput): Promise<BookingPageDto> => request("/pagina", BookingPageDtoSchema, json("PUT", data)),
};
