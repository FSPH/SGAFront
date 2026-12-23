import { formatPhone, parsePhoneEntries } from "@/lib/phone";
import { notificacoesInternasService as emailSvc } from "@/services/notificacoesInternasService";
import { notificacoesWhatsappService as whatsappSvc } from "@/services/notificacoesWhatsappService";
import type {
  CsvImportResult, HistoryPage, HistoryStatus, ImportSummary, NotifChannel, NotifConfig, NotifConfigInput,
} from "@/shared/notificacoesInternas";
import { parseRecipientEntries } from "./notificacoesLogic";

/** Destinatário já normalizado: `contato` é o e-mail ou o telefone (dígitos com 55), conforme o canal. */
export interface ChannelRecipient { id: number; contato: string; nome?: string | null; source: string; optOut: boolean }
export interface ChannelRecipientPage { items: ChannelRecipient[]; page: number; pageSize: number; total: number }
export interface ContactEntry { contato: string; nome?: string }
type Patch = { optOut?: boolean; nome?: string | null };

/** Operações do canal com a mesma forma para e-mail e WhatsApp (o componente não precisa saber qual é qual). */
export interface ChannelApi {
  getConfig: () => Promise<NotifConfig>;
  updateConfig: (input: NotifConfigInput) => Promise<NotifConfig>;
  listRecipients: (page: number, pageSize: number) => Promise<ChannelRecipientPage>;
  addRecipients: (entries: ContactEntry[]) => Promise<ImportSummary>;
  importCsv: (csv: string, modo: "previa" | "confirmar") => Promise<CsvImportResult>;
  updateRecipient: (id: number, patch: Patch) => Promise<unknown>;
  removeRecipient: (id: number) => Promise<unknown>;
  sendTest: (contato: string) => Promise<unknown>;
  listHistory: (page: number, pageSize: number, status?: HistoryStatus) => Promise<HistoryPage>;
  resend: (id: number) => Promise<unknown>;
}

// Os serviços são lidos na hora da chamada (não capturados no import), para os testes poderem trocá-los por mocks.
const emailApi: ChannelApi = {
  getConfig: () => emailSvc.getConfig(),
  updateConfig: (i) => emailSvc.updateConfig(i),
  listRecipients: async (p, s) => {
    const r = await emailSvc.listRecipients(p, s);
    return { ...r, items: r.items.map(({ email, ...rest }) => ({ ...rest, contato: email })) };
  },
  addRecipients: (entries) => emailSvc.addRecipients(entries.map((e) => ({ email: e.contato, ...(e.nome ? { nome: e.nome } : {}) }))),
  importCsv: (csv, modo) => emailSvc.importCsv(csv, modo),
  updateRecipient: (id, patch) => emailSvc.updateRecipient(id, patch),
  removeRecipient: (id) => emailSvc.removeRecipient(id),
  sendTest: (c) => emailSvc.sendTest(c),
  listHistory: (p, s, st) => emailSvc.listHistory(p, s, st),
  resend: (id) => emailSvc.resend(id),
};

const whatsappApi: ChannelApi = {
  // O WhatsApp não tem assunto: o rascunho carrega `subject` vazio só para manter o mesmo formulário.
  getConfig: async () => ({ ...(await whatsappSvc.getConfig()), subject: "" }),
  updateConfig: async ({ subject, ...input }) => {
    void subject;
    return { ...(await whatsappSvc.updateConfig(input)), subject: "" };
  },
  listRecipients: async (p, s) => {
    const r = await whatsappSvc.listRecipients(p, s);
    return { ...r, items: r.items.map(({ telefone, ...rest }) => ({ ...rest, contato: telefone })) };
  },
  addRecipients: (entries) => whatsappSvc.addRecipients(entries.map((e) => ({ telefone: e.contato, ...(e.nome ? { nome: e.nome } : {}) }))),
  importCsv: (csv, modo) => whatsappSvc.importCsv(csv, modo),
  updateRecipient: (id, patch) => whatsappSvc.updateRecipient(id, patch),
  removeRecipient: (id) => whatsappSvc.removeRecipient(id),
  sendTest: (c) => whatsappSvc.sendTest(c),
  listHistory: (p, s, st) => whatsappSvc.listHistory(p, s, st),
  resend: (id) => whatsappSvc.resend(id),
};

export const channelApi = (channel: NotifChannel): ChannelApi => (channel === "whatsapp" ? whatsappApi : emailApi);

/** Textos e comportamentos que mudam de um canal para o outro. */
export interface ChannelInfo {
  label: string;
  /** "e-mail" / "mensagem" (para frases como "Espera mínima entre e-mails"). */
  unitPlural: string;
  contactLabel: string;
  contactPlaceholder: string;
  parse: (raw: string) => ContactEntry[];
  formatContact: (contato: string) => string;
  hasSubject: boolean;
  canImportUsers: boolean;
  /** Na aba Mensagem, mostra também as mensagens aos doadores (convocação automática + textos enviados ao doador). */
  hasConvocacaoDoadores: boolean;
}

export const CHANNEL_INFO: Record<NotifChannel, ChannelInfo> = {
  email: {
    label: "E-mail", unitPlural: "e-mails", contactLabel: "E-mail", contactPlaceholder: "ana@hospital.org, Ana Souza\nbruno@hospital.org, Bruno Lima",
    parse: (raw) => parseRecipientEntries(raw).map(({ email, nome }) => ({ contato: email, ...(nome ? { nome } : {}) })),
    formatContact: (c) => c, hasSubject: true, canImportUsers: true, hasConvocacaoDoadores: false,
  },
  whatsapp: {
    label: "WhatsApp", unitPlural: "mensagens", contactLabel: "Telefone", contactPlaceholder: "82 99999-8888, Ana Souza\nBruno Lima <82988887777>",
    parse: (raw) => parsePhoneEntries(raw).map(({ telefone, nome }) => ({ contato: telefone, ...(nome ? { nome } : {}) })),
    formatContact: formatPhone, hasSubject: false, canImportUsers: false, hasConvocacaoDoadores: true,
  },
};
