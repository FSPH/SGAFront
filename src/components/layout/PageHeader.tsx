import React from "react";

interface PageHeaderProps {
  title: string;
  subtitle?: string;
  /** Conteúdo opcional à direita (filtros, relógio, botões). */
  actions?: React.ReactNode;
}

/** Cabeçalho de página do protótipo: título 28px/800, subtítulo discreto e ações à direita. */
export const PageHeader: React.FC<PageHeaderProps> = ({ title, subtitle, actions }) => (
  <header className="flex flex-wrap items-end gap-3">
    <div className="mr-auto flex flex-col gap-1">
      <h1 className="text-2xl font-extrabold text-foreground sm:text-[28px]">{title}</h1>
      {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
    </div>
    {actions}
  </header>
);
