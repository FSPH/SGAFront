import React, { useEffect, useRef, useState } from "react";
import { Printer, Ticket } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { AttendanceTicket } from "@/services/captacaoService";
import { priorityLabel, printIssuedTicket } from "@/utils/ticketPrint";

interface TicketIssuedDialogProps {
  /** Senha emitida (check-in ou senha avulsa); `null` mantém o diálogo fechado. */
  ticket: AttendanceTicket | null;
  /** Nome do doador (já vem da lista; null se anonimizado). */
  donorName: string | null;
  onClose: () => void;
  /** Texto abaixo do título (padrão: orientação do check-in). */
  description?: string;
  /** Imprime ao abrir, uma vez por senha. O botão passa a "Reimprimir" e a falha fica visível. */
  autoPrint?: boolean;
}

/** Senha gerada: código grande para o operador informar/imprimir. */
export const TicketIssuedDialog: React.FC<TicketIssuedDialogProps> = ({
  ticket, donorName, onClose, description = "Check-in feito. Entregue esta senha ao doador.", autoPrint = false,
}) => {
  const [printError, setPrintError] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const autoPrintedId = useRef<number | null>(null);

  const close = () => { setPrintError(null); onClose(); };

  const print = async () => {
    if (!ticket) return;
    setPrinting(true);
    setPrintError(null);
    const result = await printIssuedTicket(ticket, donorName);
    if (!result.success) setPrintError(result.error ?? "Não foi possível imprimir a senha.");
    setPrinting(false);
  };

  useEffect(() => {
    if (!autoPrint || !ticket || autoPrintedId.current === ticket.id) return;
    autoPrintedId.current = ticket.id;
    void print();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoPrint, ticket?.id]);

  const label = ticket ? priorityLabel(ticket) : null;

  return (
    <Dialog open={ticket != null} onOpenChange={(open) => { if (!open) close(); }}>
      <DialogContent className="w-[94vw] sm:w-full sm:max-w-md p-4 sm:p-6 gap-4">
        <DialogHeader className="items-center text-center">
          <DialogTitle className="font-black text-slate-800 flex items-center gap-2">
            <Ticket className="w-5 h-5" aria-hidden="true" /> Senha gerada
          </DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>
        {ticket && (
          <div className="flex max-h-[50vh] flex-col items-center gap-3 overflow-y-auto text-center">
            {label && (
              <span className="inline-flex items-center rounded-lg border border-amber-300 bg-amber-50 px-3 py-1 text-sm font-black uppercase tracking-wide text-amber-900">
                {label}
              </span>
            )}
            <p aria-label={`Senha ${ticket.ticketNumber}`} className="w-full rounded-2xl bg-gradient-to-r from-blue-600 to-green-600 py-5 text-6xl sm:text-7xl font-black tracking-wider text-white">
              {ticket.ticketNumber}
            </p>
            {donorName && <p className="text-lg font-black text-slate-800 break-words max-w-full">{donorName}</p>}
            <p className="text-base font-bold text-slate-700">{ticket.serviceName}</p>
            {printError && <p role="alert" className="text-sm font-bold text-red-700">{printError} A senha foi gerada: use Reimprimir ou anote o número.</p>}
          </div>
        )}
        <DialogFooter className="gap-2 sm:justify-center">
          <Button type="button" variant="outline" className="min-h-[44px]" disabled={printing} onClick={() => void print()}>
            <Printer aria-hidden="true" /> {printing ? "Imprimindo…" : autoPrint ? "Reimprimir" : "Imprimir"}
          </Button>
          <Button type="button" className="min-h-[44px]" autoFocus onClick={close}>Fechar</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};
