import React from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { cn } from "@/lib/utils";

export const btnCls = "h-10 rounded-[10px]";
export const labelCls = "text-[13px] font-semibold text-slate-700";
export const helpCls = "text-[13px] font-medium text-slate-600";
export const errCls = "text-[13px] font-bold text-red-700";

export const Card: React.FC<{ title?: string; description?: string; children: React.ReactNode; className?: string }> = ({ title, description, children, className }) => (
  <section className={cn("flex flex-col gap-4 rounded-2xl border border-border bg-white p-6", className)}>
    {(title || description) && (
      <div className="flex flex-col gap-1">
        {title && <h2 className="text-base font-extrabold text-foreground">{title}</h2>}
        {description && <p className={helpCls}>{description}</p>}
      </div>
    )}
    {children}
  </section>
);

/** Campo com rótulo 13px/600, ajuda 13px e erro; `children` recebe os atributos de acessibilidade. */
export const FormField: React.FC<{
  id: string; label: string; hint?: string; error?: string; className?: string;
  children: (aria: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => React.ReactNode;
}> = ({ id, label, hint, error, className, children }) => {
  const describedBy = [hint ? `${id}-hint` : "", error ? `${id}-err` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={id} className={labelCls}>{label}</label>
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })}
      {hint && <p id={`${id}-hint`} className={helpCls}>{hint}</p>}
      {error && <p id={`${id}-err`} role="alert" className={errCls}>{error}</p>}
    </div>
  );
};

export const LoadingRows: React.FC<{ rows?: number }> = ({ rows = 5 }) => (
  <div role="status" aria-label="Carregando" className="flex flex-col gap-2">
    {Array.from({ length: rows }, (_, i) => <Skeleton key={i} className="h-10 w-full" />)}
  </div>
);

export const ErrorState: React.FC<{ message: string; onRetry: () => void }> = ({ message, onRetry }) => (
  <div role="alert" className="flex flex-col items-start gap-3 rounded-xl bg-red-50 p-4">
    <p className="text-[13px] font-semibold text-red-800">{message}</p>
    <Button variant="outline" onClick={onRetry}>Tentar novamente</Button>
  </div>
);

export const EmptyState: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <p className="rounded-xl bg-slate-50 p-6 text-center text-[13px] font-medium text-slate-600">{children}</p>
);

export const Pager: React.FC<{ page: number; pageSize: number; total: number; onPage: (p: number) => void }> = ({ page, pageSize, total, onPage }) => {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  return (
    <nav aria-label="Paginação" className="flex items-center justify-between gap-3">
      <span className={helpCls}>{total} registro(s) · página {page} de {pages}</span>
      <div className="flex gap-2">
        <Button variant="outline" size="icon" aria-label="Página anterior" disabled={page <= 1} onClick={() => onPage(page - 1)}><ChevronLeft /></Button>
        <Button variant="outline" size="icon" aria-label="Próxima página" disabled={page >= pages} onClick={() => onPage(page + 1)}><ChevronRight /></Button>
      </div>
    </nav>
  );
};
