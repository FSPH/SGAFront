import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { cn } from "@/lib/utils";

/** Radix não aceita valor "" num item: a opção "sem filtro" usa este valor interno. */
const VAZIO = "__vazio__";

export interface FilterSelectOption { value: string; label: string }

interface FilterSelectProps {
  /** Rótulo acessível do gatilho (quando não há <label htmlFor={id}>). */
  "aria-label"?: string;
  id?: string;
  value: string;
  onChange: (value: string) => void;
  options: FilterSelectOption[];
  /** Texto da opção que limpa o filtro (valor ""): "Todas", "Escolha a unidade"... Sem ele, só as `options`. */
  emptyLabel?: string;
  disabled?: boolean;
  className?: string;
}

const triggerCls =
  "!h-10 w-full rounded-xl border-slate-200 bg-white px-3.5 text-[13px] font-semibold text-slate-800 shadow-sm transition-all hover:border-primary/50 hover:bg-slate-50 focus-visible:border-primary focus-visible:ring-primary/25 data-[state=open]:border-primary data-[state=open]:ring-[3px] data-[state=open]:ring-primary/20";
const itemCls =
  "cursor-pointer rounded-lg py-2.5 text-[13px] font-semibold focus:bg-accent focus:text-secondary-foreground data-[state=checked]:bg-accent/70 data-[state=checked]:text-secondary-foreground";

/** Select dos filtros, no mesmo padrão do Select da escolha de sala (RoomPicker): gatilho arredondado, lista própria e foco visível. */
export function FilterSelect({ id, value, onChange, options, emptyLabel, disabled, className, ...rest }: FilterSelectProps) {
  return (
    <Select value={value === "" ? (emptyLabel ? VAZIO : "") : value} onValueChange={(v) => onChange(v === VAZIO ? "" : v)} disabled={disabled}>
      <SelectTrigger id={id} aria-label={rest["aria-label"]} className={cn(triggerCls, className)}>
        <SelectValue placeholder={emptyLabel} />
      </SelectTrigger>
      <SelectContent className="rounded-xl p-1">
        {emptyLabel && <SelectItem value={VAZIO} className={itemCls}>{emptyLabel}</SelectItem>}
        {options.map((o) => <SelectItem key={o.value} value={o.value} className={itemCls}>{o.label}</SelectItem>)}
      </SelectContent>
    </Select>
  );
}
