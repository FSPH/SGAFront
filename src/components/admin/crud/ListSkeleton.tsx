import type React from "react";
import { Skeleton } from "@/components/ui/skeleton";

/** Carregamento das tabelas de cadastro: mesmo cartão da ListTable com linhas em skeleton. */
export const ListSkeleton: React.FC<{ label: string; rows?: number }> = ({ label, rows = 5 }) => (
  <section role="status" aria-busy="true" aria-label={`Carregando ${label}`} className="min-w-0 rounded-[14px] border border-border bg-card px-[18px] py-4">
    <span className="sr-only">Carregando {label}</span>
    <div className="space-y-3" aria-hidden="true">
      {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-9 w-full" />)}
    </div>
  </section>
);
