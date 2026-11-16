import { renderToStaticMarkup } from "react-dom/server";
import { QRCodeSVG } from "qrcode.react";
import { SCHEDULED_PRIORITY_CODE } from "@/utils/priorityTypes";
import { buildThermalHTML, printThermalHTML, ticketTrackingUrl, type PrintResult } from "@/utils/thermalTicket";

/** Dados mínimos de uma senha emitida para exibição/impressão (compatível com AttendanceTicket). */
export interface PrintableTicket {
  id: number;
  ticketNumber: string;
  isPriority: boolean;
  priorityType: string | null;
  serviceName: string;
}

export const PRINT_FAILURE_MESSAGE = "Não foi possível imprimir a senha.";

/** Selo da prioridade da senha (null para senha normal). `priorityName` (nome do tipo) vence o genérico "Prioritário". */
export const priorityLabel = (
  t: Pick<PrintableTicket, "isPriority" | "priorityType"> & { priorityName?: string | null },
): string | null => {
  if (t.priorityType === SCHEDULED_PRIORITY_CODE) return "Agendado · Prioritário";
  return t.isPriority ? (t.priorityName || "Prioritário") : null;
};

/** Monta o cupom térmico (QR de acompanhamento incluso) e envia à impressora. Nunca lança: falha vira `success: false`. */
export async function printIssuedTicket(ticket: PrintableTicket, customerName?: string | null): Promise<PrintResult> {
  try {
    const url = ticketTrackingUrl(ticket.id);
    const html = buildThermalHTML({
      ticketNumber: ticket.ticketNumber,
      serviceName: ticket.serviceName,
      isPriority: ticket.isPriority,
      priorityName: priorityLabel(ticket) ?? undefined,
      ticketUrl: url,
      qrSvgHTML: renderToStaticMarkup(<QRCodeSVG value={url} size={150} level="M" />),
      customerName: customerName ?? undefined,
    });
    const result = await printThermalHTML(html);
    return result.success ? result : { success: false, error: result.error ?? PRINT_FAILURE_MESSAGE };
  } catch {
    return { success: false, error: PRINT_FAILURE_MESSAGE };
  }
}
