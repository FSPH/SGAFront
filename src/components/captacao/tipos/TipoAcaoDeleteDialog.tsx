import React from "react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import type { ActionTypeDto } from "@/shared/captacaoTipoAcao";
import { deleteCopy } from "./tiposLogic";

interface TipoAcaoDeleteDialogProps {
  /** Tipo a excluir; `null` = diálogo fechado. */
  type: ActionTypeDto | null;
  onClose: () => void;
  /** Sem uso: exclui. */
  onDelete: (type: ActionTypeDto) => void;
  /** Em uso e ativo: oferece desativar no lugar de excluir. */
  onDeactivate: (type: ActionTypeDto) => void;
}

/** Confirmação de exclusão. Tipo usado por campanhas não pode ser excluído: o diálogo explica e oferece desativar. */
export const TipoAcaoDeleteDialog: React.FC<TipoAcaoDeleteDialogProps> = ({ type, onClose, onDelete, onDeactivate }) => {
  const copy = type ? deleteCopy(type) : null;
  const confirm = () => {
    if (!type || !copy) return;
    if (!copy.inUse) onDelete(type);
    else if (type.ativo) onDeactivate(type);
  };
  return (
    <AlertDialog open={type !== null} onOpenChange={(open) => { if (!open) onClose(); }}>
      <AlertDialogContent className="rounded-2xl">
        {copy && (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle className="text-lg font-extrabold">{copy.title}</AlertDialogTitle>
              <AlertDialogDescription className="text-sm text-slate-700">{copy.text}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel className="h-10 rounded-[10px] px-5 font-bold">{copy.cancelLabel}</AlertDialogCancel>
              <AlertDialogAction onClick={confirm} className={`h-10 rounded-[10px] px-5 font-bold ${copy.inUse ? "" : "bg-destructive text-white hover:bg-destructive/90"}`}>
                {copy.confirmLabel}
              </AlertDialogAction>
            </AlertDialogFooter>
          </>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
};
