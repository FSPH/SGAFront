import React, { useState } from "react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription,
  AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

const TONES = {
  edit: "border-primary bg-accent text-secondary-foreground hover:bg-accent/70",
  neutral: "border-input bg-white text-foreground hover:bg-muted",
  warn: "border-[#FCD34D] bg-[#FFFBEB] text-[#92400E] hover:bg-[#FEF3C7]",
  ok: "border-[#86EFAC] bg-[#F0FDF4] text-[#166534] hover:bg-[#DCFCE7]",
  danger: "border-[#FCA5A5] bg-[#FEF2F2] text-[#B91C1C] hover:bg-[#FEE2E2]",
} as const;

/** Botão-pílula pequeno (30px) das linhas das tabelas de cadastro. */
export const RowButton: React.FC<React.ComponentProps<typeof Button> & { tone: keyof typeof TONES }> = ({ tone, className, ...props }) => (
  <Button type="button" variant="outline" className={cn("h-[30px] rounded-full px-3 text-xs font-bold", TONES[tone], className)} {...props} />
);

interface RowActionsProps {
  /** Texto para leitores de tela: "unidade HEMOSE" -> "Editar unidade HEMOSE". */
  subject: string;
  onEdit: () => void;
  active?: boolean;
  /** Sem `onToggle` o botão Ativar/Desativar não aparece. */
  onToggle?: () => void;
  onDelete?: () => void;
  /** Itens e atalhos a mais, antes de Editar (ex.: "Gerenciar salas"). */
  before?: React.ReactNode;
  disabled?: boolean;
  /** Bloqueia ativar/desativar e excluir (item do sistema). */
  locked?: boolean;
  lockedHint?: string;
}

/** Editar | Ativar/Desativar | Excluir, na ordem e nas cores do protótipo. */
export const RowActions: React.FC<RowActionsProps> = ({ subject, onEdit, active = true, onToggle, onDelete, before, disabled, locked, lockedHint }) => {
  // Desativar tira o item de uso na hora (totem, agendamento...): pede confirmação. Ativar segue com um clique.
  const [confirmarDesativar, setConfirmarDesativar] = useState(false);
  return (
  <>
    {before}
    <RowButton tone="edit" disabled={disabled} onClick={onEdit} aria-label={`Editar ${subject}`}>Editar</RowButton>
    {onToggle && (
      <RowButton tone={active ? "warn" : "ok"} disabled={disabled || locked} title={locked ? lockedHint : undefined} onClick={active ? () => setConfirmarDesativar(true) : onToggle} aria-label={`${active ? "Desativar" : "Ativar"} ${subject}`}>
        {active ? "Desativar" : "Ativar"}
      </RowButton>
    )}
    {onDelete && <RowButton tone="danger" disabled={disabled || locked} title={locked ? lockedHint : undefined} onClick={onDelete} aria-label={`Excluir ${subject}`}>Excluir</RowButton>}
    <AlertDialog open={confirmarDesativar} onOpenChange={setConfirmarDesativar}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Desativar {subject}?</AlertDialogTitle>
          <AlertDialogDescription>
            O item deixa de ser oferecido nas telas de uso (totem, agendamento e painéis). Você pode ativá-lo de novo a qualquer momento.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <AlertDialogAction onClick={() => onToggle?.()}>Desativar</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </>
  );
};
