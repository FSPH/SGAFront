import React from "react";
import { X } from "lucide-react";
import { cn } from "@/lib/utils";

interface AsidePanelProps {
  title: string;
  subtitle?: string;
  onClose: () => void;
  /** Largura em desktop (padrão 380px). */
  widthClass?: string;
  children: React.ReactNode;
}

/** Painel lateral de cadastro do protótipo (cartão de 16px de raio, título 17px, botão de recolher). */
export const AsidePanel: React.FC<AsidePanelProps> = ({ title, subtitle, onClose, widthClass = "lg:w-[380px]", children }) => (
  <aside aria-label={title} className={cn("flex w-full flex-none flex-col gap-3.5 rounded-2xl border border-border bg-card p-[22px]", widthClass)}>
    <div className="flex items-start gap-2.5">
      <div className="flex flex-1 flex-col gap-1">
        <strong className="text-[17px]">{title}</strong>
        {subtitle && <span className="text-[12.5px] text-muted-foreground">{subtitle}</span>}
      </div>
      <button type="button" aria-label="Recolher painel" onClick={onClose} className="flex size-[34px] flex-none items-center justify-center rounded-full bg-background hover:bg-muted">
        <X className="size-4" aria-hidden="true" />
      </button>
    </div>
    {children}
  </aside>
);

/** Linha "lista + painel" (o painel desce para baixo da lista em telas estreitas). */
export const SplitLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <div className="flex flex-col items-start gap-4 lg:flex-row">{children}</div>
);
