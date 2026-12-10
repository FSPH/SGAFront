import React from "react";
import { Label } from "@/components/ui/label";
import { errorCls, formLabelCls, hintCls } from "./fieldStyles";

export interface FieldAria {
  id: string;
  "aria-invalid"?: true;
  "aria-describedby"?: string;
}

interface FormFieldProps {
  /** Id do controle (o rótulo, a dica e o erro se ligam a ele). */
  id: string;
  label: string;
  error?: string;
  hint?: string;
  className?: string;
  /** Contador "n/máx" ao lado do rótulo. */
  counter?: string;
  /** Troca o estilo do rótulo / da dica (padrão: `formLabelCls` / `hintCls`). */
  labelClassName?: string;
  hintClassName?: string;
  children: (aria: FieldAria) => React.ReactNode;
}

/** Rótulo + controle + dica + erro, com os vínculos de acessibilidade (label/aria-describedby/aria-invalid). */
export const FormField: React.FC<FormFieldProps> = ({ id, label, error, hint, className = "", counter, labelClassName = formLabelCls, hintClassName = hintCls, children }) => {
  const describedBy = [hint ? `${id}-hint` : "", error ? `${id}-err` : ""].filter(Boolean).join(" ") || undefined;
  return (
    <div className={`space-y-1.5 ${className}`}>
      <div className="flex items-end justify-between gap-2">
        <Label htmlFor={id} className={labelClassName}>{label}</Label>
        {counter && <span className="text-[11px] tabular-nums text-slate-600" aria-hidden="true">{counter}</span>}
      </div>
      {children({ id, "aria-invalid": error ? true : undefined, "aria-describedby": describedBy })}
      {hint && <p id={`${id}-hint`} className={hintClassName}>{hint}</p>}
      {error && <p id={`${id}-err`} className={errorCls}>{error}</p>}
    </div>
  );
};

/** Classe do campo de texto dos formulários da Captação. */
export const inputCls = (error?: string) => `h-11 rounded-xl border-slate-200 bg-slate-50 font-semibold ${error ? "border-red-500" : ""}`;
