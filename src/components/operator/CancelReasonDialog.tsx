import { Loader2 } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { cn } from "@/lib/utils";

export const OTHER_REASON_ID = -1;

interface CancelReasonDialogProps {
  open: boolean;
  ticketLabel?: string;
  reasons: { id: number; label: string }[];
  selectedId: number | null;
  other: string;
  loading?: boolean;
  onSelect: (id: number) => void;
  onOther: (text: string) => void;
  onBack: () => void;
  onConfirm: () => void;
}

/** Segundo passo do "Finalizar atendimento": motivo obrigatório (catalogado da sala ou "Outros" com texto). */
export function CancelReasonDialog({ open, ticketLabel, reasons, selectedId, other, loading, onSelect, onOther, onBack, onConfirm }: CancelReasonDialogProps) {
  const noCatalog = reasons.length === 0;
  const showText = noCatalog || selectedId === OTHER_REASON_ID;
  const disabled = loading || selectedId === null || (showText && !other.trim());
  const options = [...reasons, { id: OTHER_REASON_ID, label: "Outros" }];

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) onBack(); }}>
      <DialogContent showCloseButton={false} className="flex flex-col gap-4 rounded-[20px] p-6 sm:max-w-[600px]">
        <DialogHeader className="text-left">
          <DialogTitle className="text-[19px] font-extrabold">Por que o atendimento está sendo finalizado?</DialogTitle>
          <DialogDescription className="text-[13px] text-muted-foreground">
            {ticketLabel ? `${ticketLabel}. ` : ""}O motivo fica registrado no histórico da senha.
          </DialogDescription>
        </DialogHeader>

        {!noCatalog && (
          <div role="radiogroup" aria-label="Motivo da finalização" className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {options.map((r) => {
              const on = selectedId === r.id;
              return (
                <button key={r.id} type="button" role="radio" aria-checked={on} onClick={() => onSelect(r.id)}
                  className={cn("flex min-h-11 items-center gap-2.5 rounded-xl px-3.5 text-left text-[13.5px] font-bold", on ? "border-2 border-destructive bg-red-50" : "border border-input bg-white")}>
                  <span aria-hidden="true" className={cn("size-4 flex-none rounded-full", on ? "border-[5px] border-destructive" : "border-2 border-slate-400")} />
                  {r.label}
                </button>
              );
            })}
          </div>
        )}

        {showText && (
          <label className="flex flex-col gap-1.5 text-[13px] font-bold">
            Descreva o motivo
            <textarea rows={3} value={other} onChange={(e) => onOther(e.target.value)} autoFocus placeholder="Ex.: doador precisou sair por um compromisso"
              className="resize-none rounded-xl border border-primary p-3 text-[13px] font-medium" />
            <span className="text-xs font-medium text-muted-foreground">Não inclua dados pessoais ou de saúde do doador.</span>
          </label>
        )}

        <div className="flex justify-between gap-2">
          <button type="button" onClick={onBack} className="h-10 rounded-full border border-input bg-white px-[18px] text-[13px] font-bold">Voltar</button>
          <button type="button" onClick={onConfirm} disabled={disabled}
            className="flex h-10 items-center gap-2 rounded-full bg-destructive px-5 text-[13.5px] font-extrabold text-destructive-foreground disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400">
            {loading && <Loader2 className="size-4 animate-spin" aria-hidden="true" />}
            Finalizar atendimento
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
