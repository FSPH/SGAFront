import { apiClient } from "@/lib/apiClient";
import {
  AgendaSchema, AgendaPreviewSchema, QuestionnaireStateSchema, QuestionarioSchema, AppointmentPageSchema, AppointmentDetailSchema,
  type Agenda, type AgendaInput, type AgendaPreview, type AgendaRegraInput, type BloqueioInput, type QuestionnaireState,
  type Questionario, type QuestionarioInput, type AppointmentPage, type AppointmentDetail, type AppointmentStatus,
  type AttendanceStatus, type AgendaStatus, type PersonSearchInput, type PersonSearchResult, type SameIpCancelResult,
  PersonSearchResultSchema, SameIpCancelSchema,
} from "@/shared/captacao";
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
const AttendanceSchema = z.object({ id: z.number(), status: z.enum(["COMPARECEU", "FALTOU"]) });
const AnonymizeSchema = z.object({ id: z.number(), anonymized: z.literal(true), alreadyAnonymized: z.boolean() });
const ResendSchema = z.object({ id: z.number(), status: z.literal("PENDING") });

export interface AppointmentFilters {
  from?: string;
  to?: string;
  status?: AppointmentStatus;
  page?: number;
  limit?: number;
}

export const captacaoService = {
  listAgendas: (filters: { unitId?: number; status?: AgendaStatus } = {}): Promise<Agenda[]> =>
    request(`/agendas${query({ unitId: filters.unitId, status: filters.status })}`, z.array(AgendaSchema)),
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
  getAppointment: (id: number): Promise<AppointmentDetail> => request(`/agendamentos/${id}`, AppointmentDetailSchema),
  cancelAppointment: (id: number) => request(`/agendamentos/${id}/cancelar`, CancelSchema, json("POST")),
  /** Abuso: cancela os ativos futuros da mesma agenda vindos da mesma rede deste agendamento (inclusive ele). */
  cancelSameIp: (id: number): Promise<SameIpCancelResult> =>
    request(`/agendamentos/${id}/cancelar-mesmo-ip`, SameIpCancelSchema, json("POST")),
  /** Busca por titular em todas as agendas. CPF/e-mail vão no CORPO (nunca na URL, que cai em log). */
  searchByPerson: (input: PersonSearchInput): Promise<PersonSearchResult> =>
    request("/agendamentos/busca", PersonSearchResultSchema, json("POST", input)),
  setAttendance: (id: number, status: AttendanceStatus) =>
    request(`/agendamentos/${id}/status`, AttendanceSchema, json("PATCH", { status })),
  anonymizeAppointment: (id: number) => request(`/agendamentos/${id}`, AnonymizeSchema, json("DELETE")),
  resendEmail: (emailId: number) => request(`/emails/${emailId}/reenviar`, ResendSchema, json("POST")),
};
