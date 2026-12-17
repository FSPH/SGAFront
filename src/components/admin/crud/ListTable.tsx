import React from "react";
import { cn } from "@/lib/utils";

export interface Column<T> {
  key: string;
  header: string;
  /** Largura da coluna no grid (ex.: "minmax(0,1.2fr)", "220px"). */
  width: string;
  /** Some quando o painel lateral está aberto (a tabela estreita, como no protótipo). */
  hideWhenPanel?: boolean;
  align?: "center" | "right";
  render: (row: T) => React.ReactNode;
}

interface ListTableProps<T> {
  label: string;
  rows: readonly T[];
  rowKey: (row: T) => string | number;
  columns: readonly Column<T>[];
  /** Painel lateral aberto: esconde as colunas `hideWhenPanel`. */
  panelOpen?: boolean;
  /** Linha em edição (fundo azul claro). */
  selectedKey?: string | number | null;
  /** Linha acinzentada (ex.: item inativo). */
  dimmed?: (row: T) => boolean;
  /** Clicar em qualquer ponto da linha abre o painel (Prioridades). Os botões internos continuam funcionando. */
  onRowClick?: (row: T) => void;
  /** Conteúdo que abre logo abaixo da linha (ex.: ocupantes da sala); `null` = fechado. */
  expanded?: (row: T) => React.ReactNode;
  /** Conteúdo logo abaixo da tabela, dentro do cartão (observações). */
  footer?: React.ReactNode;
  className?: string;
}

/**
 * Tabela do protótipo para os cadastros: cartão com borda e raio 14px, cabeçalho 11px em caixa alta e linhas em grid.
 * Em telas estreitas as células quebram em linha (o cabeçalho some). Semântica de tabela via roles ARIA.
 */
export function ListTable<T>({ label, rows, rowKey, columns, panelOpen = false, selectedKey = null, dimmed, onRowClick, expanded, footer, className }: ListTableProps<T>) {
  const visible = columns.filter((c) => !(panelOpen && c.hideWhenPanel));
  const template = visible.map((c) => c.width).join(" ");
  const cell = (c: Column<T>) => cn("min-w-0", c.align === "center" && "lg:text-center", c.align === "right" && "lg:text-right");
  const flex = (c: Column<T>) => cn(c.align === "center" && "lg:justify-center", c.align === "right" && "lg:justify-end");
  return (
    <section aria-label={label} className={cn("min-w-0 rounded-[14px] border border-border bg-card px-[18px] pb-2.5 pt-1.5", className)}>
      <div role="table" aria-label={label} style={{ "--cols": template } as React.CSSProperties}>
        <div role="row" className="hidden gap-2.5 px-1.5 py-3 text-[15px] font-medium text-slate-900 lg:whitespace-nowrap lg:grid lg:[grid-template-columns:var(--cols)]">
          {visible.map((c) => <span key={c.key} role="columnheader" className={cell(c)}>{c.header}</span>)}
        </div>
        <div role="rowgroup">
          {rows.map((row) => {
            const key = rowKey(row);
            const extra = expanded?.(row);
            return (
              <div key={key} role="presentation" className="border-t border-slate-100 first:border-t-0">
              <div
                role="row"
                data-selected={selectedKey === key || undefined}
                onClick={onRowClick ? (e: React.MouseEvent) => {
                  if ((e.target as HTMLElement).closest("button,a,input,select,textarea")) return;
                  onRowClick(row);
                } : undefined}
                className={cn(
                  "flex flex-wrap items-center gap-x-3 gap-y-2 rounded-lg px-1.5 py-3 text-[15px] lg:grid lg:gap-2.5 lg:[grid-template-columns:var(--cols)]",
                  selectedKey === key && "bg-accent/60",
                  dimmed?.(row) && "opacity-70",
                  onRowClick && "cursor-pointer",
                )}
              >
                {visible.map((c) => <div key={c.key} role="cell" className={cn(cell(c), "flex flex-wrap items-center gap-1.5 lg:flex-nowrap lg:whitespace-nowrap", flex(c))}>{c.render(row)}</div>)}
              </div>
              {extra}
              </div>
            );
          })}
        </div>
      </div>
      {footer}
    </section>
  );
}
