import { z } from "zod";
import { ApiError, apiClient } from "@/lib/apiClient";
import { resolveEmpresaSlug } from "@/lib/empresa";
import {
  MANAGE_TOKEN_RE,
  ConvocacaoPrefillSchema,
  PublicAgendaListSchema, PublicAgendaSchema, PublicAppointmentSchema, PublicAvailabilitySchema, PublicBookingResponseSchema,
  PublicConfirmResponseSchema, PublicEraseResponseSchema, PublicFiltersSchema,
  AptidaoTempoSchema, DonorCodeResponseSchema, DonorEraseProfileResponseSchema, DonorVerifyResponseSchema,
  type AptidaoTempo, type AptidaoTempoInput, type ConvocacaoPrefill, type DonorCodeRequest, type DonorCodeVerifyInput, type DonorProfile,
  type PublicAgenda, type PublicAgendaList, type PublicAppointment, type PublicAvailability, type PublicBookingInput,
  type PublicBookingResponse, type PublicConfirmResponse, type PublicFilters,
} from "@/shared/captacao";
import { PublicBookingPageSchema, type PublicBookingPage } from "@/shared/captacaoPagina";
import {
  INVITE_SHORT_CODE_RE, INVITE_TOKEN_RE, InviteShortResolveSchema, PublicInviteResponseSchema,
  type InviteShortResolve, type PublicInviteResponse,
} from "@/shared/captacaoConvite";

/**
 * API pública da Captação (`/api/public/captacao`): doador anônimo, sem login.
 * - Recursos por agenda/campanha/doador vivem sob `/e/:empresa/...` (slug resolvido por `lib/empresa`); `/agendamentos/:token/...` e
 *   `/convite-curto/:code` ficam na raiz (links já emitidos: o back acha a empresa pelo próprio registro).
 * - SEMPRE `skipAuthRedirect: true` (um 401/503 nunca pode mandar o cidadão ao login do SGA) e sem cookies.
 * - O token do convite (campanha fechada) vai em `?c=` (GET) ou `inviteToken` (corpo do POST), sempre validado antes de ir à rede;
 *   `redactUrlForLog` já remove a query de mensagens e logs.
 * - O token de consulta vai só no caminho e nunca em log, query string ou storage; o log traz apenas
 *   caminho do campo e código do zod.
 */
const BASE = "/api/public/captacao";

export class InvalidTokenError extends Error {
  constructor() {
    super("Código de agendamento inválido.");
    this.name = "InvalidTokenError";
  }
}

/** Prefixo dos recursos escopados por empresa (o slug é re-resolvido a cada chamada: a URL pode mudar entre elas). */
const scoped = (path: string) => `/e/${encodeURIComponent(resolveEmpresaSlug())}${path}`;

async function request<S extends z.ZodTypeAny>(path: string, schema: S, init?: RequestInit): Promise<z.infer<S>> {
  const raw = await apiClient<unknown>(`${BASE}${path}`, { ...init, credentials: "omit", skipAuthRedirect: true });
  const parsed = schema.safeParse(raw);
  if (!parsed.success) {
    // Nunca a URL (pode conter o token) nem `received`/mensagens (podem carregar dado pessoal).
    console.error("Resposta pública da Captação fora do contrato:", parsed.error.issues.map((i) => ({ path: i.path.join("."), code: i.code })));
    throw new Error("A resposta do servidor não corresponde ao formato esperado.");
  }
  return parsed.data;
}

const post = (body?: unknown): RequestInit => ({ method: "POST", body: JSON.stringify(body ?? {}) });

const query = (params: Record<string, string | number | undefined | null>) => {
  const q = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== null && v !== "") q.set(k, String(v));
  const s = q.toString();
  return s ? `?${s}` : "";
};

const slugPath = (slug: string) => scoped(`/agendas/${encodeURIComponent(slug)}`);

/** Valida o formato antes de ir à rede (evita requisição com lixo e a URL com conteúdo inesperado). */
function tokenPath(token: string, action = ""): string {
  if (!MANAGE_TOKEN_RE.test(token)) throw new InvalidTokenError();
  return `/agendamentos/${token}${action}`;
}

/** `?c=<token>` das agendas de campanha fechada (sem token a query some e o back responde 404 genérico). */
const inviteQuery = (inviteToken?: string) => query({ c: inviteToken });

export interface PublicAgendaFilters {
  serviceId?: number;
  unitId?: number;
  limit?: number;
  cursor?: string | null;
}

export const captacaoPublicService = {
  listAgendas: (f: PublicAgendaFilters = {}): Promise<PublicAgendaList> =>
    request(scoped(`/agendas${query({ serviceId: f.serviceId, unitId: f.unitId, limit: f.limit, cursor: f.cursor })}`), PublicAgendaListSchema),
  /** Configuração da página (aparência, regras, textos, sites autorizados a incorporar). */
  getPage: (): Promise<PublicBookingPage> => request(scoped("/pagina"), PublicBookingPageSchema),
  getFilters: (): Promise<PublicFilters> => request(scoped("/filtros"), PublicFiltersSchema),
  getAgenda: (slug: string, inviteToken?: string): Promise<PublicAgenda> =>
    request(`${slugPath(slug)}${inviteQuery(inviteToken)}`, PublicAgendaSchema),
  getAvailability: (slug: string, from: string, to: string, inviteToken?: string): Promise<PublicAvailability> =>
    request(`${slugPath(slug)}/disponibilidade${query({ from, to, c: inviteToken })}`, PublicAvailabilitySchema),
  book: (slug: string, input: PublicBookingInput, inviteToken?: string): Promise<PublicBookingResponse> =>
    request(`${slugPath(slug)}/agendamentos`, PublicBookingResponseSchema, post(inviteToken ? { ...input, inviteToken } : input)),

  /**
   * Página do convite da campanha fechada. Token mal formado => REPLACED sem ir à rede (o back responde igual: sem enumeração).
   * O back responde 200 em todos os estados.
   */
  getInvite: async (slug: string, token: string): Promise<PublicInviteResponse> => {
    if (!INVITE_TOKEN_RE.test(token)) return { state: "REPLACED" };
    return request(scoped(`/convite/${encodeURIComponent(slug)}${query({ c: token })}`), PublicInviteResponseSchema);
  },
  /** Link curto -> `{ empresa, slug, token }` (o site usa `empresa` para montar as demais URLs). 404 (ApiError) para código inexistente ou convite trocado. */
  resolveInviteShortCode: async (code: string): Promise<InviteShortResolve> => {
    if (!INVITE_SHORT_CODE_RE.test(code)) throw new ApiError("Convite indisponível", 404);
    return request(`/convite-curto/${code}`, InviteShortResolveSchema);
  },

  /**
   * Prefill do link da convocação por WhatsApp (`cv`): agenda + nome/telefone/nascimento do doador. Token mal formado => o mesmo
   * 404 LINK_INVALIDO sem ir à rede. O token vai só no caminho (nunca em log, query ou storage).
   */
  getConvocacaoPrefill: async (token: string): Promise<ConvocacaoPrefill> => {
    if (!MANAGE_TOKEN_RE.test(token)) throw new ApiError("Link inválido ou expirado", 404, "LINK_INVALIDO");
    return request(scoped(`/convocacao/${token}`), ConvocacaoPrefillSchema);
  },

  getAppointment: (token: string): Promise<PublicAppointment> => request(tokenPath(token), PublicAppointmentSchema),
  confirm: (token: string): Promise<PublicConfirmResponse> => request(tokenPath(token, "/confirmar"), PublicConfirmResponseSchema, post()),
  cancel: (token: string): Promise<PublicAppointment> => request(tokenPath(token, "/cancelar"), PublicAppointmentSchema, post()),
  erase: (token: string): Promise<{ deleted: true }> => request(tokenPath(token, "/excluir"), PublicEraseResponseSchema, post()),

  // Cadastro de doador: CPF, e-mail e código só trafegam no corpo do POST (nunca em URL, storage ou log).
  /** Aviso informativo de aptidão por tempo (nome, nascimento e CPF só no corpo do POST). O chamador ignora qualquer falha. */
  aptidaoTempo: (input: AptidaoTempoInput, signal?: AbortSignal): Promise<AptidaoTempo> =>
    request(scoped("/doador/aptidao-tempo"), AptidaoTempoSchema, { ...post(input), signal }),
  /** Pede o código ao e-mail cadastrado. Resposta sempre igual (202), exista ou não o cadastro. */
  requestCode: (input: DonorCodeRequest): Promise<{ ok: true }> =>
    request(scoped("/doadores/codigo"), DonorCodeResponseSchema, post(input)),
  /** Valida o código e devolve os dados guardados (nome, telefone, nascimento). Falha: 400 INVALID_CODE. */
  verifyCode: async (input: DonorCodeVerifyInput): Promise<DonorProfile> =>
    (await request(scoped("/doadores/verificar"), DonorVerifyResponseSchema, post(input))).donor,
  /** Apaga o cadastro com o código (purpose ERASE). Falha: 400 INVALID_CODE. */
  eraseProfile: (input: DonorCodeVerifyInput): Promise<{ erased: true }> =>
    request(scoped("/doadores/excluir"), DonorEraseProfileResponseSchema, post(input)),
};
