// Contrato da Página de agendamento (espelha SGABack/src/modules/captacao/domain/captacaoPagina.ts). Fonte do formulário do admin
// e da configuração pública lida pela vitrine e pelo agendamento incorporado.
import { z } from "zod";

export const PAGE_LIMITS = { title: { min: 3, max: 120 }, subtitle: 240, headerName: 80, message: 200, logoMax: 200_000, services: 100, domains: 20 } as const;

const DOMAIN_RE = /^(\*\.)?[a-z0-9-]+(\.[a-z0-9-]+)+$/;

/** Logo: vazia, http(s) ou imagem embutida PNG/JPEG (nunca SVG nem `javascript:`). `null` = serve. */
export function logoUrlError(value: string | null | undefined): string | null {
  if (!value) return null;
  if (/^data:image\/(png|jpeg);base64,[A-Za-z0-9+/=]+$/.test(value)) return value.length <= PAGE_LIMITS.logoMax ? null : "A imagem da logo é grande demais";
  if (value.length > 2048) return "Endereço da logo muito longo";
  try {
    const u = new URL(value);
    return u.protocol === "https:" || u.protocol === "http:" ? null : "O endereço da logo deve começar com https://";
  } catch {
    return "Endereço da logo inválido";
  }
}

/** Domínio permitido: sem esquema nem caminho, minúsculo; `*.` inclui subdomínios. `null` = inválido. */
export function normalizeDomain(raw: string): string | null {
  const d = raw.trim().toLowerCase().replace(/^https?:\/\//, "").replace(/\/.*$/, "");
  return DOMAIN_RE.test(d) && d.length <= 100 ? d : null;
}

export const BookingPageSchema = z.object({
  published: z.boolean(),
  title: z.string(),
  subtitle: z.string(),
  headerName: z.string(),
  logoUrl: z.string().nullable(),
  servicesMode: z.enum(["all", "selected"]),
  serviceIds: z.array(z.number()),
  allowSaveData: z.boolean(),
  allowRecover: z.boolean(),
  allowCancel: z.boolean(),
  emptyMessage: z.string(),
  receiptMessage: z.string(),
  embedDomains: z.array(z.string()),
  embedEvents: z.boolean(),
});
export type BookingPageInput = z.infer<typeof BookingPageSchema>;

export const BookingPageDtoSchema = BookingPageSchema.extend({ updatedAt: z.string().nullable(), confirmTtlMinutes: z.number() });
export type BookingPageDto = z.infer<typeof BookingPageDtoSchema>;

export const PublicBookingPageSchema = z.object({
  published: z.boolean(),
  title: z.string(),
  subtitle: z.string(),
  headerName: z.string(),
  logoUrl: z.string().nullable(),
  serviceIds: z.array(z.number()).nullable(),
  emptyMessage: z.string(),
  receiptMessage: z.string(),
  rules: z.object({ saveData: z.boolean(), recover: z.boolean(), cancel: z.boolean() }),
  embed: z.object({ domains: z.array(z.string()), events: z.boolean() }),
});
export type PublicBookingPage = z.infer<typeof PublicBookingPageSchema>;

/** Valores usados quando a configuração pública não pôde ser lida (a vitrine segue funcionando com o padrão). */
export const DEFAULT_PUBLIC_PAGE: PublicBookingPage = {
  published: true,
  title: "Agende seu atendimento",
  subtitle: "Escolha o serviço, depois a agenda, o dia e o horário que ficam melhor para você.",
  headerName: "",
  logoUrl: null,
  serviceIds: null,
  emptyMessage: "Novos horários são publicados com frequência. Volte em breve.",
  receiptMessage: "",
  rules: { saveData: true, recover: true, cancel: true },
  embed: { domains: [], events: true },
};
