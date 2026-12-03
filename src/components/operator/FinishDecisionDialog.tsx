import { useRef } from "react";
import { Loader2 } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { finishOptionCopy } from "@/lib/operatorActions";

interface FinishDecisionDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  ticketNumber?: string;
  hasNextStep?: boolean;
  loading?: boolean;
  /** Segue o fluxo atual de finalizar (mesma chamada de antes). */
  onProceed: () => void;
  /** Abre o diálogo de motivo (finalizar sem passar para a próxima etapa). */
  onCancel: () => void;
}

/**
 * Primeiro passo do encerramento: evita que senhas finalizadas sejam passadas
 * para frente (e vice-versa). O foco inicial fica em "Voltar" para que Enter
 * nunca finalize nem avance por acidente.
 */
export function FinishDecisionDialog({
  open,
  onOpenChange,
  ticketNumber,
  hasNextStep,
  loading = false,
  onProceed,
  onCancel,
}: FinishDecisionDialogProps) {
  const backRef = useRef<HTMLButtonElement>(null);
  const copy = finishOptionCopy(hasNextStep);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        showCloseButton={false}
        className="flex flex-col gap-4 rounded-[20px] p-6 sm:max-w-[600px]"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          backRef.current?.focus();
        }}
      >
        <DialogHeader className="text-left">
          <DialogTitle className="text-[19px] font-extrabold leading-snug">O que deseja fazer com este atendimento?</DialogTitle>
          <DialogDescription className="text-[13px] text-muted-foreground">
            {ticketNumber ? `Senha ${ticketNumber}. ` : ""}Escolha com atenção: finalizar encerra o atendimento aqui, sem enviar a senha para a próxima etapa.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <button
            type="button"
            onClick={onProceed}
            disabled={loading}
            className="flex min-h-11 flex-col gap-1.5 rounded-[14px] border-2 border-primary bg-accent/60 p-4 text-left text-foreground disabled:opacity-60"
          >
            <strong className="flex items-center gap-2 text-sm">
              {loading && <Loader2 className="size-4 shrink-0 animate-spin" aria-hidden="true" />}
              {copy.label}
            </strong>
            <span className="text-[12.5px] text-muted-foreground">{copy.description}</span>
          </button>

          <button
            type="button"
            onClick={onCancel}
            disabled={loading}
            className="flex min-h-11 flex-col gap-1.5 rounded-[14px] border border-red-300 bg-white p-4 text-left text-destructive disabled:opacity-60"
          >
            <strong className="text-sm">Finalizar atendimento</strong>
            <span className="text-[12.5px]">A senha não segue para a próxima etapa. Será pedido o motivo.</span>
          </button>
        </div>

        <div className="flex justify-end">
          <button
            ref={backRef}
            type="button"
            onClick={() => onOpenChange(false)}
            className="h-10 rounded-full border border-input bg-white px-[18px] text-[13px] font-bold"
          >
            Voltar
          </button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
