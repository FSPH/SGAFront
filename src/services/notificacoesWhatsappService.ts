import {
  ConvocacaoAutoSchema, CsvImportSchema, HistoryPageSchema, ImportSummarySchema, RecipientUpdateSchema, ResendResultSchema, SuccessSchema, TestSentSchema,
  WaConfigSchema, WaRecipientPageSchema, WaStatusSchema,
  type ConvocacaoAutoInput, type CsvImportResult, type HistoryPage, type HistoryStatus, type ImportSummary, type NotifConfigInput,
} from "@/shared/notificacoesInternas";
import { createRequest, json, query } from "./notificacoesHttp";

/** Notificações do Sistema por WhatsApp (Evolution API, configurada só no servidor). */
const BASE = "/api/admin/captacao/notificacoes-internas/whatsapp";
const request = createRequest(BASE);

type WaConfigInput = Omit<NotifConfigInput, "subject">;
export interface WaContactEntry { telefone: string; nome?: string }

export const notificacoesWhatsappService = {
  getStatus: () => request("/status", WaStatusSchema),

  getConvocacaoAuto: () => request("/convocacao-automatica", ConvocacaoAutoSchema),
  updateConvocacaoAuto: (input: ConvocacaoAutoInput) => request("/convocacao-automatica", ConvocacaoAutoSchema, json("PUT", input)),

  getConfig: () => request("/config", WaConfigSchema),
  updateConfig: (input: WaConfigInput) => request("/config", WaConfigSchema, json("PUT", input)),

  listRecipients: (page = 1, pageSize = 20) => request(`/destinatarios${query({ page, pageSize })}`, WaRecipientPageSchema),
  addRecipients: (entries: WaContactEntry[]): Promise<ImportSummary> =>
    request("/destinatarios", ImportSummarySchema, json("POST", { telefones: entries.map((e) => (e.nome ? { telefone: e.telefone, nome: e.nome } : e.telefone)) })),
  importCsv: (csv: string, modo: "previa" | "confirmar"): Promise<CsvImportResult> =>
    request("/destinatarios/importar-csv", CsvImportSchema, json("POST", { csv, modo })),
  updateRecipient: (id: number, patch: { optOut?: boolean; nome?: string | null }) =>
    request(`/destinatarios/${id}`, RecipientUpdateSchema, json("PATCH", patch)),
  removeRecipient: (id: number) => request(`/destinatarios/${id}`, SuccessSchema, json("DELETE")),

  sendTest: (telefone: string) => request("/teste", TestSentSchema, json("POST", { telefone })),

  listHistory: (page = 1, pageSize = 20, status?: HistoryStatus): Promise<HistoryPage> =>
    request(`/historico${query({ page, pageSize, status })}`, HistoryPageSchema),
  resend: (id: number) => request(`/historico/${id}/reenviar`, ResendResultSchema, json("POST")),
};
