import React from "react";
import { Lock } from "lucide-react";
import { Label } from "@/components/ui/label";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { CONFIGURABLE_DONOR_FIELDS, DONOR_FIELD_LABEL, type ConfigurableDonorField } from "@/shared/captacao";
import type { FieldChoice } from "../captacaoLogic";
import { errorCls, hintCls } from "../fieldStyles";

export interface DonorFieldsFieldsetProps {
  /** Escolha EFETIVA de cada campo (já com travas aplicadas). */
  choices: Readonly<Record<ConfigurableDonorField, FieldChoice>>;
  onChange: (field: ConfigurableDonorField, choice: FieldChoice) => void;
  /** Campo travado em "Obrigatório" -> texto que explica a trava. */
  locks?: Partial<Record<ConfigurableDonorField, string>>;
  /** Dica extra por campo. */
  hints?: Partial<Record<ConfigurableDonorField, string>>;
  /** Texto de apoio abaixo do título. */
  intro: React.ReactNode;
  /** Erros por caminho (`requiredFields.cpf`). */
  errors: Record<string, string>;
  /** Id do controle a partir do caminho (cada formulário tem o seu prefixo). */
  fieldId: (path: string) => string;
}

const CHOICES = [["REQUIRED", "Obrigatório"], ["OPTIONAL", "Opcional"], ["OFF", "Não pedir"]] as const;

/** "Dados pedidos ao doador": obrigatório/opcional/não pedir para cada campo configurável. Compartilhado por agenda e campanha. */
export const DonorFieldsFieldset: React.FC<DonorFieldsFieldsetProps> = ({ choices, onChange, locks = {}, hints = {}, intro, errors, fieldId }) => (
  <fieldset className="space-y-3 border-t border-slate-100 pt-4">
    <legend className="text-base font-black text-slate-800 mb-1">Dados pedidos ao usuário</legend>
    <p className={hintCls}>{intro}</p>
    {CONFIGURABLE_DONOR_FIELDS.map((field) => {
      const path = `requiredFields.${field}`;
      const id = fieldId(path);
      const labelId = `${id}-label`;
      const lockText = locks[field];
      const locked = !!lockText;
      const describedBy = [hints[field] ? `${id}-hint` : "", errors[path] ? `${id}-err` : "", locked ? `${id}-lock` : ""].filter(Boolean).join(" ") || undefined;
      return (
        <div key={field} className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <span id={labelId} className="w-40 text-sm font-bold text-slate-700">{DONOR_FIELD_LABEL[field]}</span>
          <RadioGroup aria-labelledby={labelId} value={choices[field]} className="flex flex-wrap gap-4 w-auto"
            id={id} aria-invalid={!!errors[path] || undefined} aria-describedby={describedBy} disabled={locked}
            onValueChange={(v) => onChange(field, v as FieldChoice)}>
            {CHOICES.map(([value, label]) => (
              <span key={value} className="flex items-center gap-2 min-h-[44px] sm:min-h-0">
                <RadioGroupItem value={value} id={`${id}-${value}`} />
                <Label htmlFor={`${id}-${value}`} className={`text-sm font-medium ${locked ? "text-slate-600" : "text-slate-700"}`}>{label}</Label>
              </span>
            ))}
          </RadioGroup>
          {hints[field] && <p id={`${id}-hint`} className={`basis-full ${hintCls}`}>{hints[field]}</p>}
          {locked && (
            <p id={`${id}-lock`} className="basis-full flex items-start gap-1.5 text-[11px] font-bold text-slate-700">
              <Lock className="w-3.5 h-3.5 mt-px shrink-0" aria-hidden="true" />
              {lockText}
            </p>
          )}
          {errors[path] && <p id={`${id}-err`} className={errorCls}>{errors[path]}</p>}
        </div>
      );
    })}
  </fieldset>
);
