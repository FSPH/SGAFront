import React, { useRef } from "react";
import { useEscapeClose } from "./useEscapeClose";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface AsidePanelProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  /** Largura em desktop (padrão 380px). */
  widthClass?: string;
  /** Rótulo acessível do botão de fechar (padrão "Recolher painel"). */
  closeLabel?: string;
  children: React.ReactNode;
}

/** Painel lateral de cadastro do protótipo (cartão de 16px de raio, título 17px, botão de recolher). */
export const AsidePanel: React.FC<AsidePanelProps> = ({ title, subtitle, onClose, widthClass = "lg:w-[380px]", closeLabel = "Recolher painel", children }) => {
  // Esc fecha o painel; se algum campo foi alterado, confirma antes de descartar.
  const alterado = useRef(false);
  useEscapeClose(onClose, () => alterado.current);
  return (
  <aside onInput={() => { alterado.current = true; }} onChange={() => { alterado.current = true; }} aria-label={title} className={cn("flex w-full flex-none flex-col gap-3.5 rounded-2xl border border-border bg-card p-[22px]", widthClass)}>
    <div className="flex items-start gap-2.5">
      <div className="flex flex-1 flex-col gap-1">
        <strong className="text-[17px]">{title}</strong>
        {subtitle && <span className="text-[12.5px] text-muted-foreground">{subtitle}</span>}
      </div>
      <button type="button" aria-label={closeLabel} onClick={onClose} className="flex size-[34px] flex-none items-center justify-center rounded-full bg-background hover:bg-muted">
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
    {children}
  </aside>
  );
};

/** Linha "lista + painel" (o painel desce para baixo da lista em telas estreitas). */
export const SplitLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="flex flex-col items-start gap-4 lg:flex-row">{children}</div>
);
