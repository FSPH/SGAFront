import { PAGE_LIMITS, logoUrlError, type BookingPageDto, type BookingPageInput } from "@/shared/captacaoPagina";
import type { Agenda } from "@/shared/captacao";

/** Corpo gravado: o DTO sem os campos só de leitura. */
export function toInput(dto: BookingPageDto): BookingPageInput {
  const { updatedAt: _u, confirmTtlMinutes: _c, ...input } = dto;
  return input;
}

/** Erros por campo do formulário (mesmas regras do back). Vazio = pode salvar. */
export function validatePage(d: BookingPageInput): Record<string, string> {
  const e: Record<string, string> = {};
  const title = d.title.trim();
  if (title.length < PAGE_LIMITS.title.min) e.title = "Informe o título da página.";
  else if (title.length > PAGE_LIMITS.title.max) e.title = `No máximo ${PAGE_LIMITS.title.max} caracteres.`;
  if (d.subtitle.length > PAGE_LIMITS.subtitle) e.subtitle = `No máximo ${PAGE_LIMITS.subtitle} caracteres.`;
  if (d.headerName.length > PAGE_LIMITS.headerName) e.headerName = `No máximo ${PAGE_LIMITS.headerName} caracteres.`;
  if (d.emptyMessage.length > PAGE_LIMITS.message) e.emptyMessage = `No máximo ${PAGE_LIMITS.message} caracteres.`;
  if (d.receiptMessage.length > PAGE_LIMITS.message) e.receiptMessage = `No máximo ${PAGE_LIMITS.message} caracteres.`;
  const logo = logoUrlError(d.logoUrl);
  if (logo) e.logoUrl = logo;
  if (d.servicesMode === "selected" && d.serviceIds.length === 0) e.serviceIds = "Marque pelo menos um serviço.";
  return e;
}

/** Aba que concentra o primeiro erro (para levar a pessoa até ele ao salvar). */
export function tabOfError(e: Record<string, string>): "aparencia" | "servicos" | "textos" | null {
  if (e.title || e.subtitle || e.headerName || e.logoUrl) return "aparencia";
  if (e.serviceIds) return "servicos";
  if (e.emptyMessage || e.receiptMessage) return "textos";
  return null;
}

/** Agendas ativas por serviço (para "N agendas abertas"). */
export function openAgendasByService(agendas: readonly Pick<Agenda, "serviceId" | "status">[]): Record<number, number> {
  const out: Record<number, number> = {};
  for (const a of agendas) if (a.status === "ACTIVE") out[a.serviceId] = (out[a.serviceId] ?? 0) + 1;
  return out;
}

export const sameInput = (a: BookingPageInput, b: BookingPageInput): boolean => JSON.stringify(a) === JSON.stringify(b);
