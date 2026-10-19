import React, { useMemo, useState } from "react";
import { ArrowUpDown, ArrowUp, ArrowDown, ChevronLeft, ChevronRight } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { cn } from "@/lib/utils";
import { formatNumber } from "@/lib/format";

export interface Column<T> {
  key: string;
  header: string;
  /** Valor usado para ordenar. Sem isso a coluna não é ordenável. */
  sortValue?: (row: T) => number | string | null;
  render: (row: T) => React.ReactNode;
  align?: "left" | "right";
}

interface DataTableProps<T> {
  caption: string;
  columns: Column<T>[];
  rows: T[];
  rowKey: (row: T) => string | number;
  pageSize?: number;
  emptyText?: string;
  /** Paginação no servidor: informe total/page/onPageChange (ordena só a página atual). */
  server?: { page: number; total: number; pageSize: number; onPageChange: (p: number) => void };
}

function compareValues(a: number | string | null, b: number | string | null): number {
  if (a == null && b == null) return 0;
  if (a == null) return 1; // nulos sempre ao final
  if (b == null) return -1;
  if (typeof a === "number" && typeof b === "number") return a - b;
  return String(a).localeCompare(String(b), "pt-BR", { numeric: true });
}

export function DataTable<T>({ caption, columns, rows, rowKey, pageSize = 10, emptyText = "Sem registros.", server }: DataTableProps<T>) {
  const [sort, setSort] = useState<{ key: string; dir: "asc" | "desc" } | null>(null);
  const [clientPage, setClientPage] = useState(1);

  const sorted = useMemo(() => {
    if (!sort) return rows;
    const col = columns.find((c) => c.key === sort.key);
    if (!col?.sortValue) return rows;
    const get = col.sortValue;
    const dir = sort.dir === "asc" ? 1 : -1;
    return [...rows].sort((x, y) => {
      const vx = get(x), vy = get(y);
      if (vx == null || vy == null) return compareValues(vx, vy); // nulos ao final independente da direção
      return compareValues(vx, vy) * dir;
    });
  }, [rows, sort, columns]);

  const total = server ? server.total : sorted.length;
  const size = server ? server.pageSize : pageSize;
  const pages = Math.max(1, Math.ceil(total / size));
  const page = Math.min(server ? server.page : clientPage, pages);
  const visible = server ? sorted : sorted.slice((page - 1) * size, page * size);
  const goTo = (p: number) => (server ? server.onPageChange(p) : setClientPage(p));

  const toggle = (key: string) =>
    setSort((s) => (s?.key === key ? (s.dir === "asc" ? { key, dir: "desc" } : null) : { key, dir: "asc" }));

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-xl border border-slate-200/70 bg-white/75">
        <Table>
          <caption className="sr-only">{caption}</caption>
          <TableHeader>
            <TableRow>
              {columns.map((c) => {
                const active = sort?.key === c.key;
                const Icon = !active ? ArrowUpDown : sort?.dir === "asc" ? ArrowUp : ArrowDown;
                return (
                  <TableHead
                    key={c.key}
                    scope="col"
                    aria-sort={active ? (sort?.dir === "asc" ? "ascending" : "descending") : c.sortValue ? "none" : undefined}
                    className={cn("text-[11px] font-black uppercase tracking-wider text-slate-600", c.align === "right" && "text-right")}
                  >
                    {c.sortValue ? (
                      <button
                        type="button"
                        onClick={() => toggle(c.key)}
                        className="inline-flex items-center gap-1 min-h-[32px] uppercase font-black rounded focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600"
                      >
                        {c.header}
                        <Icon className="w-3 h-3" aria-hidden="true" />
                      </button>
                    ) : (
                      c.header
                    )}
                  </TableHead>
                );
              })}
            </TableRow>
          </TableHeader>
          <TableBody>
            {visible.length === 0 ? (
              <TableRow>
                <TableCell colSpan={columns.length} className="text-center text-sm text-slate-600 py-8">{emptyText}</TableCell>
              </TableRow>
            ) : (
              visible.map((row) => (
                <TableRow key={rowKey(row)}>
                  {columns.map((c) => (
                    <TableCell key={c.key} className={cn("text-sm tabular-nums", c.align === "right" && "text-right")}>{c.render(row)}</TableCell>
                  ))}
                </TableRow>
              ))
            )}
          </TableBody>
        </Table>
      </div>
      {total > size && (
        <nav aria-label={`Paginação de ${caption}`} className="flex items-center justify-between gap-2 text-xs text-slate-600 no-print">
          <span>
            Página {formatNumber(page)} de {formatNumber(pages)} · {formatNumber(total)} registros
          </span>
          <div className="flex gap-1">
            <button type="button" disabled={page <= 1} onClick={() => goTo(page - 1)} aria-label="Página anterior"
              className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <button type="button" disabled={page >= pages} onClick={() => goTo(page + 1)} aria-label="Próxima página"
              className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white disabled:opacity-40 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </nav>
      )}
    </div>
  );
}
