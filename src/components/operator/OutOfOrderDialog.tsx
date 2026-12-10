import { useState } from "react";
import { Megaphone } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { OUT_OF_ORDER_OPTIONS, type OutOfOrderCode } from "./operatorView";

interface OutOfOrderDialogProps {
  open: boolean;
  /** Senha escolhida e a que pela regra seria a próxima. */
  ticket: { number: string; name?: string | null } | null;
  next: { number: string; name?: string | null; priorityName?: string | null } | null;
  loading?: boolean;
  onCancel: () => void;
  onConfirm: (reason: OutOfOrderCode) => void;
}

/** Confirmação de chamada fora da ordem: o motivo é obrigatório e fica registrado no histórico da senha. */
export function OutOfOrderDialog({ open, ticket, next, loading, onCancel, onConfirm }: OutOfOrderDialogProps) {
  const [reason, setReason] = useState<OutOfOrderCode | null>(null);
  const close = () => { setReason(null); onCancel(); };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent showCloseButton={false} className="flex flex-col gap-3.5 rounded-[20px] p-6 sm:max-w-[500px]">
        <DialogHeader className="flex-row items-start gap-3 text-left">
          <span className="flex size-10 flex-none items-center justify-center rounded-full border border-amber-300 bg-amber-50">
            <Megaphone className="size-5 text-amber-800" aria-hidden="true" />
          </span>
          <span className="flex flex-col gap-1">
            <DialogTitle className="text-[19px] font-extrabold">Chamar {ticket?.number} fora da ordem?</DialogTitle>
            <DialogDescription className="text-[13px] leading-relaxed text-muted-foreground">
              {ticket?.name ? `${ticket.name} será chamado(a)` : "A senha será chamada"} agora no painel.
              {next && <> Pela regra, a próxima seria <strong>{next.number}{next.name ? ` · ${next.name}` : ""}{next.priorityName ? ` (${next.priorityName})` : ""}</strong>.</>}
              {" "}Essa chamada fica registrada no histórico com o seu nome e o motivo.
            </DialogDescription>
          </span>
        </DialogHeader>

        <div role="radiogroup" aria-label="Motivo da chamada fora da ordem" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {OUT_OF_ORDER_OPTIONS.map((o) => {
            const on = reason === o.code;
            return (
              <button key={o.code} type="button" role="radio" aria-checked={on} onClick={() => setReason(o.code)}
                className={cn("flex min-h-11 items-center gap-2.5 rounded-xl px-3 text-left text-[13px] font-bold", on ? "border-2 border-warning bg-amber-50" : "border border-input bg-white")}>
                <span aria-hidden="true" className={cn("size-4 flex-none rounded-full", on ? "border-[5px] border-warning" : "border-2 border-slate-400")} />
                {o.label}
              </button>
            );
          })}
        </div>
        <span className="text-xs text-muted-foreground">Use só quando houver motivo. Chamadas fora da ordem aparecem nos indicadores da coordenação.</span>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={close} className="h-10 rounded-full border border-input bg-white px-[18px] text-[13px] font-bold">Cancelar</button>
          <button type="button" disabled={!reason || loading} onClick={() => reason && onConfirm(reason)}
            className="h-10 rounded-full bg-warning px-5 text-[13.5px] font-extrabold text-warning-foreground disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400">
            Chamar agora
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
