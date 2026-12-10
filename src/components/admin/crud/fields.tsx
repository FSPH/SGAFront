import React from "react";
import { cn } from "@/lib/utils";


interface FieldProps {
  id: string;
  label: string;
  hint?: string;
  error?: string;
  /** Ocupa as duas colunas do grid do formulário. */
  wide?: boolean;
  /** Texto à direita do rótulo (contador "n/máx"). */
  aside?: string;
  className?: string;
  children: (aria: { id: string; "aria-describedby"?: string; "aria-invalid"?: true }) => React.ReactNode;
}

/** Campo do painel lateral: rótulo 12px/700, dica 12px e erro, com os vínculos de acessibilidade. */
export const Field: React.FC<FieldProps> = ({ id, label, hint, error, wide, aside, className, children }) => {
  const describedBy = [hint ? `${id}-hint` : "", error ? `${id}-err` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div className={cn("flex min-w-0 flex-col gap-1", wide && "col-span-2", className)}>
      <label htmlFor={id} className="flex items-center justify-between text-xs font-bold text-slate-700">
        <span>{label}</span>
        {aside && <span className="text-[11px] font-semibold tabular-nums text-slate-500">{aside}</span>}
      </label>
      {children({ id, "aria-describedby": describedBy, "aria-invalid": error ? true : undefined })}
      {hint && <p id={`${id}-hint`} className="text-xs font-medium text-slate-500">{hint}</p>}
      {error && <p id={`${id}-err`} role="alert" className="text-xs font-bold text-red-700">{error}</p>}
    </div>
  );
};

/** Cabeçalho de grupo de campos (ENDEREÇO...), ocupa as duas colunas. */
export const FieldGroupTitle: React.FC<{ title: string; hint?: string }> = ({ title, hint }) => (
  <span className="col-span-2 flex flex-col gap-0.5 pt-1">
    <span className="text-[11px] font-extrabold uppercase tracking-[0.08em] text-slate-500">{title}</span>
    {hint && <span className="text-xs text-slate-500">{hint}</span>}
  </span>
);

/** Linha com título, descrição e interruptor (Agendamento online, Fluxo ativo...). */
export const ToggleRow: React.FC<{ label: string; description?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }> = ({ label, description, checked, onChange, disabled }) => (
  <div className="col-span-2 flex items-center gap-3 rounded-xl border border-border px-3 py-2.5">
    <span className="flex flex-1 flex-col gap-0.5">
      <strong className="text-[13.5px]">{label}</strong>
      {description && <span className="text-xs text-slate-600">{description}</span>}
    </span>
    <button
      type="button" role="switch" aria-checked={checked} aria-label={label} disabled={disabled} onClick={() => onChange(!checked)}
      className={cn("flex h-6 w-10 flex-none items-center rounded-full p-[3px] transition-colors disabled:opacity-50", checked ? "justify-end bg-primary" : "justify-start bg-slate-300")}
    >
      <span className="block size-[18px] rounded-full bg-white" />
    </button>
  </div>
);

/** Seletor em pílulas (Todos da unidade | Escolher serviços; URL | Enviar arquivo). */
export function Segmented<T extends string>({ label, options, value, onChange, kind = "radio", disabledOptions }: {
  label: string;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
  /** "radio" (um escolhido, radiogroup) ou "pressed" (botões com aria-pressed). */
  kind?: "radio" | "pressed";
  /** Opções indisponíveis: valor -> motivo (vira `title`). */
  disabledOptions?: Partial<Record<T, string>>;
}) {
  return (
    <div role={kind === "radio" ? "radiogroup" : "group"} aria-label={label} className="grid auto-cols-fr grid-flow-col rounded-full bg-background p-[3px]">
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value} type="button" onClick={() => onChange(o.value)}
            disabled={disabledOptions?.[o.value] !== undefined} title={disabledOptions?.[o.value]}
            {...(kind === "radio" ? { role: "radio", "aria-checked": on } : { "aria-pressed": on })}
            className={cn("h-8 whitespace-nowrap rounded-full px-3 text-[12.5px] font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-50", on ? "bg-white text-[#1D4ED8] shadow-[0_1px_2px_rgba(15,23,42,0.12)]" : "text-slate-600 hover:text-foreground")}
          >{o.label}</button>
        );
      })}
    </div>
  );
}

/** Caixa de marcação em cartão (serviços do totem, salas do painel...). */
export const CheckCard: React.FC<{ checked: boolean; onChange: () => void; disabled?: boolean; children: React.ReactNode; className?: string }> = ({ checked, onChange, disabled, children, className }) => (
  <button
    type="button" role="checkbox" aria-checked={checked} disabled={disabled} onClick={onChange}
    className={cn("flex min-w-0 items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-left disabled:cursor-not-allowed", checked ? "border-2 border-primary bg-[#F5F8FF]" : "border border-border bg-white", className)}
  >
    <span aria-hidden="true" className={cn("flex size-5 flex-none items-center justify-center rounded-md", checked ? "bg-primary" : "border-2 border-slate-400")}>
      {checked && <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"><path d="M5 13l4 4L19 7" /></svg>}
    </span>
    {children}
  </button>
);

/** Aviso âmbar ou verde dentro do painel (validações, confirmações). */
export const Notice: React.FC<{ tone: "warn" | "ok" | "info"; children: React.ReactNode; role?: "alert" | "status" | "note" }> = ({ tone, children, role }) => (
  <p role={role} className={cn("col-span-2 rounded-lg px-2.5 py-2 text-xs font-semibold", tone === "warn" && "bg-[#FFFBEB] text-[#92400E]", tone === "ok" && "bg-[#F0FDF4] text-[#166534]", tone === "info" && "bg-[#EAF1FF] text-[#1E3A8A]")}>{children}</p>
);
