import {
  CsvImportSchema, HistoryPageSchema, ImportSummarySchema, NotifConfigSchema, RecipientPageSchema, RecipientUpdateSchema,
  ResendResultSchema, SuccessSchema, TestSentSchema,
  type CsvImportResult, type HistoryPage, type HistoryStatus, type ImportSummary, type NotifConfig, type NotifConfigInput,
  type RecipientEntry, type RecipientPage,
} from "@/shared/notificacoesInternas";
import { createRequest, json, query } from "./notificacoesHttp";

/** Notificações do Sistema por e-mail (`/api/admin/captacao/notificacoes-internas`, só quem tem sistema.notificacoes.gerir). */
const BASE = "/api/admin/captacao/notificacoes-internas";
const request = createRequest(BASE);

export const notificacoesInternasService = {
  getConfig: (): Promise<NotifConfig> => request("/config", NotifConfigSchema),
  updateConfig: (input: NotifConfigInput): Promise<NotifConfig> => request("/config", NotifConfigSchema, json("PUT", input)),

  listRecipients: (page = 1, pageSize = 20): Promise<RecipientPage> =>
    request(`/destinatarios${query({ page, pageSize })}`, RecipientPageSchema),
  addRecipients: (entries: RecipientEntry[]): Promise<ImportSummary> =>
    request("/destinatarios", ImportSummarySchema, json("POST", { emails: entries.map((e) => (e.nome ? { email: e.email, nome: e.nome } : e.email)) })),
  importUsers: (somenteAdmins: boolean): Promise<ImportSummary> =>
    request("/destinatarios/importar-usuarios", ImportSummarySchema, json("POST", { somenteAdmins })),
  importCsv: (csv: string, modo: "previa" | "confirmar"): Promise<CsvImportResult> =>
    request("/destinatarios/importar-csv", CsvImportSchema, json("POST", { csv, modo })),
  /** Altera descadastro e/ou nome (nome vazio limpa). */
  updateRecipient: (id: number, patch: { optOut?: boolean; nome?: string | null }) =>
    request(`/destinatarios/${id}`, RecipientUpdateSchema, json("PATCH", patch)),
  removeRecipient: (id: number) => request(`/destinatarios/${id}`, SuccessSchema, json("DELETE")),

  sendTest: (email: string) => request("/teste", TestSentSchema, json("POST", { email })),

  listHistory: (page = 1, pageSize = 20, status?: HistoryStatus): Promise<HistoryPage> =>
    request(`/historico${query({ page, pageSize, status })}`, HistoryPageSchema),
  resend: (id: number) => request(`/historico/${id}/reenviar`, ResendResultSchema, json("POST")),
};
