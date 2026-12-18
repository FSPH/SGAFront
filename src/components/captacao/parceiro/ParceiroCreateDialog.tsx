import React from "react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import type { PartnerDto } from "@/shared/captacaoParceiro";
import { ParceiroForm } from "./ParceiroForm";

interface ParceiroCreateDialogProps {
  open: boolean;
  /** Nome sugerido (o termo digitado na busca). */
  initialName?: string;
  /** Texto do botão de salvar. */
  submitLabel?: string;
  onClose: () => void;
  /** Parceiro criado. */
  onCreated: (partner: PartnerDto) => void;
  /** Conflito de nome: usar o parceiro que já existe. Sem isso o conflito só é avisado. */
  onUseExisting?: (partner: PartnerDto) => void;
  /** Para onde o foco volta ao fechar (padrão do Radix: o elemento que abriu). Útil quando esse elemento some. */
  onCloseAutoFocus?: (e: Event) => void;
}

/**
 * Cadastro de parceiro em modal. Cabe sobre qualquer tela (o assistente da campanha, por exemplo) sem navegar: o estado da
 * tela de origem não é tocado. Fechar só por Esc ou Cancelar (clique fora não descarta o que foi digitado).
 */
export const ParceiroCreateDialog: React.FC<ParceiroCreateDialogProps> = ({ open, initialName, submitLabel, onClose, onCreated, onUseExisting, onCloseAutoFocus }) => (
  <Dialog open={open} onOpenChange={(o) => { if (!o) onClose(); }}>
    <DialogContent className="w-[94vw] sm:w-full sm:max-w-[920px] max-h-[90vh] overflow-y-auto p-4 sm:p-6 gap-4 custom-scrollbar"
      onInteractOutside={(e) => e.preventDefault()} onCloseAutoFocus={onCloseAutoFocus}>
      <DialogHeader>
        <DialogTitle className="font-black text-slate-800">Novo parceiro</DialogTitle>
        <DialogDescription>
          Só o nome é obrigatório. O parceiro fica disponível para esta e para as próximas campanhas.
        </DialogDescription>
      </DialogHeader>
      <ParceiroForm partner={null} initialName={initialName} submitLabel={submitLabel} onSaved={onCreated} onCancel={onClose} onUseExisting={onUseExisting} />
    </DialogContent>
  </Dialog>
);
