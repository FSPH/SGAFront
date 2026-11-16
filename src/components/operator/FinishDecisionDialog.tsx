import { useRef } from "react";
import { ArrowRightCircle, Loader2, XCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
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
  /** Abre o diálogo de cancelamento com motivo obrigatório. */
  onCancel: () => void;
}

/**
 * Diálogo de decisão ao finalizar: evita que senhas canceladas sejam passadas
 * para frente (e vice-versa). O foco inicial fica em "Voltar" para que Enter
 * nunca cancele nem avance por acidente.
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
        className="sm:max-w-xl bg-white border border-slate-200 shadow-2xl p-6 rounded-2xl"
        onOpenAutoFocus={(e) => {
          e.preventDefault();
          backRef.current?.focus();
        }}
      >
        <DialogHeader>
          <DialogTitle className="text-xl font-bold text-slate-800 leading-snug">
            O que deseja fazer com esta senha?
          </DialogTitle>
          <DialogDescription className="text-slate-500 text-sm">
            {ticketNumber ? `Senha ${ticketNumber}. ` : ""}Escolha com atenção: cancelar não envia a senha para a próxima etapa.
          </DialogDescription>
        </DialogHeader>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Button
            type="button"
            onClick={onProceed}
            disabled={loading}
            className="h-auto min-h-[44px] whitespace-normal flex flex-col items-start gap-2 p-4 text-left rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 text-white shadow-md"
          >
            <span className="flex items-center gap-2 font-black text-sm">
              {loading ? (
                <Loader2 className="w-5 h-5 animate-spin shrink-0" />
              ) : (
                <ArrowRightCircle className="w-5 h-5 shrink-0" />
              )}
              {copy.label}
            </span>
            <span className="text-xs font-medium text-white/90">{copy.description}</span>
          </Button>

          <Button
            type="button"
            variant="outline"
            onClick={onCancel}
            disabled={loading}
            className="h-auto min-h-[44px] whitespace-normal flex flex-col items-start gap-2 p-4 text-left rounded-xl border border-red-200 hover:border-red-400 text-red-700 hover:bg-red-50 bg-white"
          >
            <span className="flex items-center gap-2 font-black text-sm">
              <XCircle className="w-5 h-5 shrink-0" />
              Cancelar atendimento
            </span>
            <span className="text-xs font-semibold text-red-700">
              A senha NÃO segue para a próxima etapa. Será pedido o motivo.
            </span>
          </Button>
        </div>

        <div className="flex justify-end">
          <Button
            ref={backRef}
            type="button"
            variant="ghost"
            onClick={() => onOpenChange(false)}
            className="min-h-[44px] font-bold text-xs uppercase tracking-wider text-slate-600 hover:bg-slate-100"
          >
            Voltar
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
