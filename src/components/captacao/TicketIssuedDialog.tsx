import React, { useState } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QRCodeSVG } from "qrcode.react";
import { Printer, Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { AttendanceTicket } from "@/services/captacaoService";
import { SCHEDULED_PRIORITY_CODE } from "@/utils/priorityTypes";
import { buildThermalHTML, printThermalHTML, ticketTrackingUrl } from "@/utils/thermalTicket";

interface TicketIssuedDialogProps {
  /** Senha emitida no check-in; `null` mantém o diálogo fechado. */
  ticket: AttendanceTicket | null;
  /** Nome do doador (já vem da lista; null se anonimizado). */
  donorName: string | null;
  onClose: () => void;
}

const priorityLabel = (t: AttendanceTicket): string | null => {
  if (t.priorityType === SCHEDULED_PRIORITY_CODE) return "Agendado · Prioritário";
  return t.isPriority ? "Prioritário" : null;
};

/** Senha gerada pelo check-in: código grande para o operador informar/imprimir. */
export const TicketIssuedDialog: React.FC<TicketIssuedDialogProps> = ({ ticket, donorName, onClose }) => {
  const [printError, setPrintError] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);

  const close = () => { setPrintError(null); onClose(); };

  const print = async () => {
    if (!ticket) return;
    setPrinting(true);
    setPrintError(null);
    try {
      const qrSvgHTML = renderToStaticMarkup(<QRCodeSVG value={ticketTrackingUrl(ticket.id)} size={150} level="M" />);
      const label = priorityLabel(ticket);
      const html = buildThermalHTML({
        ticketNumber: ticket.ticketNumber,
        serviceName: ticket.serviceName,
        isPriority: ticket.isPriority,
        priorityName: label ?? undefined,
        ticketUrl: ticketTrackingUrl(ticket.id),
        qrSvgHTML,
        customerName: donorName ?? undefined,
      });
      const result = await printThermalHTML(html);
      if (!result.success) setPrintError(result.error ?? "Não foi possível imprimir a senha.");
    } catch {
      setPrintError("Não foi possível imprimir a senha.");
    } finally {
      setPrinting(false);
    }
  };

  const label = ticket ? priorityLabel(ticket) : null;

  return (
    <Dialog open={ticket != null} onOpenChange={(open) => { if (!open) close(); }}>
      <DialogContent className="w-[94vw] sm:w-full sm:max-w-md p-4 sm:p-6 gap-4">
        <DialogHeader className="items-center text-center">
          <DialogTitle className="font-black text-slate-800 flex items-center gap-2">
            <Ticket className="w-5 h-5" aria-hidden="true" /> Senha gerada
          </DialogTitle>
          <DialogDescription>Check-in feito. Entregue esta senha ao doador.</DialogDescription>
        </DialogHeader>
        {ticket && (
          <div className="flex flex-col items-center gap-3 text-center">
            {label && (
              <span className="inline-flex items-center rounded-lg border border-amber-300 bg-amber-50 px-3 py-1 text-xs font-black uppercase tracking-wide text-amber-900">
                {label}
              </span>
            )}
            <p aria-label={`Senha ${ticket.ticketNumber}`} className="w-full rounded-2xl bg-gradient-to-r from-blue-600 to-green-600 py-5 text-5xl sm:text-6xl font-black tracking-wider text-white">
              {ticket.ticketNumber}
            </p>
            {donorName && <p className="text-lg font-black text-slate-800 break-words max-w-full">{donorName}</p>}
            <p className="text-sm font-bold text-slate-700">{ticket.serviceName}</p>
            {printError && <p role="alert" className="text-sm font-bold text-red-700">{printError}</p>}
          </div>
        )}
        <DialogFooter className="gap-2 sm:justify-center">
          <Button type="button" variant="outline" className="min-h-[44px]" disabled={printing} onClick={() => void print()}>
            <Printer aria-hidden="true" /> {printing ? "Imprimindo…" : "Imprimir"}
          </Button>
          <Button type="button" className="min-h-[44px]" onClick={close}>Fechar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
