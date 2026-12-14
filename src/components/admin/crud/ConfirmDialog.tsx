import React from "react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface ConfirmDialogProps {
  open: boolean;
  title: string;
  children: React.ReactNode;
  /** Observação âmbar abaixo do texto (ex.: "Se já tem histórico, use Desativar"). */
  note?: React.ReactNode;
  confirmLabel: string;
  onConfirm: () => void;
  onClose: () => void;
  /** Alternativa mais branda (ex.: "Desativar em vez disso"). */
  alternative?: { label: string; onClick: () => void };
  /** Vermelho (padrão) ou azul. */
  tone?: "danger" | "primary";
}

/** Confirmação do protótipo: título 18px, texto, observação âmbar e botões em pílula (Cancelar, alternativa, ação). */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({ open, title, children, note, confirmLabel, onConfirm, onClose, alternative, tone = "danger" }) => (
  <AlertDialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
    <AlertDialogContent className="rounded-2xl data-[size=default]:max-w-sm data-[size=default]:sm:max-w-xl">
      <AlertDialogHeader>
        <AlertDialogTitle className="text-lg font-extrabold">{title}</AlertDialogTitle>
        <AlertDialogDescription asChild><div className="text-sm leading-relaxed text-slate-700">{children}</div></AlertDialogDescription>
      </AlertDialogHeader>
      {note && <p className="rounded-[10px] bg-[#FFFBEB] px-3 py-2.5 text-[12.5px] leading-relaxed text-[#92400E]">{note}</p>}
      <AlertDialogFooter>
        <AlertDialogCancel className="h-10 rounded-full px-5 font-bold">Cancelar</AlertDialogCancel>
        {alternative && (
          <AlertDialogAction onClick={alternative.onClick} className="h-10 rounded-full border border-[#FCD34D] bg-[#FFFBEB] px-5 font-bold text-[#92400E] hover:bg-[#FEF3C7]">{alternative.label}</AlertDialogAction>
        )}
        <AlertDialogAction onClick={onConfirm} className={tone === "danger" ? "h-10 rounded-full bg-destructive px-5 font-bold text-white hover:bg-destructive/90" : "h-10 rounded-full px-5 font-bold"}>{confirmLabel}</AlertDialogAction>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
);
