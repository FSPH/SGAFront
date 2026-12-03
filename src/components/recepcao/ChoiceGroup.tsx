import React from "react";
import { RadioGroup as RadioGroupPrimitive } from "radix-ui";
import { RadioGroup } from "@/components/ui/radio-group";
import { fieldCls, smallLabelCls } from "@/components/captacao/fieldStyles";

export interface ChoiceOption { value: string; label: string }

interface ChoiceGroupProps {
  id: string;
  label: string;
  value: string;
  options: ChoiceOption[];
  onChange: (v: string) => void;
  placeholder?: string;
  disabled?: boolean;
  /** Acima deste número de opções vira um select (evita parede de botões). */
  maxButtons?: number;
}

const touchSelectCls = fieldCls.replace("sm:min-h-[36px]", "sm:min-h-[44px]");

/** Escolha de poucas opções como botões segmentados grandes (RadioGroup, alvo 44px); muitas opções caem para select. */
export const ChoiceGroup: React.FC<ChoiceGroupProps> = ({ id, label, value, options, onChange, placeholder = "Selecione", disabled, maxButtons = 6 }) => {
  if (options.length > maxButtons) {
    return (
      <div>
        <label htmlFor={id} className={smallLabelCls}>{label}</label>
        <select id={id} className={touchSelectCls} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
          <option value="">{placeholder}</option>
          {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
        </select>
      </div>
    );
  }
  return (
    <div>
      <span id={`${id}-label`} className={smallLabelCls}>{label}</span>
      <RadioGroup aria-labelledby={`${id}-label`} value={value} disabled={disabled} onValueChange={onChange} className="grid-cols-1 sm:grid-cols-2 gap-2">
        {options.map((o) => (
          <RadioGroupPrimitive.Item key={o.value} value={o.value}
            className="min-h-[44px] rounded-xl border border-input bg-white px-3 py-2 text-left text-sm font-bold text-slate-800 transition-colors hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary data-[state=checked]:border-primary data-[state=checked]:bg-accent data-[state=checked]:text-secondary-foreground data-[state=checked]:ring-1 data-[state=checked]:ring-primary disabled:cursor-not-allowed disabled:opacity-50">
            {o.label}
          </RadioGroupPrimitive.Item>
        ))}
      </RadioGroup>
    </div>
  );
};
