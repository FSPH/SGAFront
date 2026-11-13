import React from "react";
import { Input } from "@/components/ui/input";
import { FormField, inputCls } from "../FormField";

/** Separa "AAAA-MM-DDTHH:mm" (valor do formulário) em data e hora; qualquer parte ausente vira "". */
export function splitDateTime(value: string): { date: string; time: string } {
  const [date = "", time = ""] = value.split("T");
  return { date, time: time.slice(0, 5) };
}

/** Junta data e hora em "AAAA-MM-DDTHH:mm"; sem data o valor é "" e, com data sem hora, vale 00:00. */
export const joinDateTime = (date: string, time: string): string => (date ? `${date}T${time || "00:00"}` : "");

interface BaseProps {
  /** Id do campo da data (o da hora é `${id}-time`); também é o alvo do foco no primeiro erro. */
  id: string;
  label: string;
  error?: string;
  hint?: string;
  className?: string;
  required?: boolean;
}

interface EditableProps extends BaseProps {
  /** Valor combinado "AAAA-MM-DDTHH:mm" (ou ""). */
  value: string;
  onChange: (value: string) => void;
  fixedTime?: undefined;
}

interface FixedTimeProps extends BaseProps {
  /** Só a data "AAAA-MM-DD" (o contrato guarda uma data); a hora é fixa e informativa. */
  value: string;
  onChange: (value: string) => void;
  /** Hora fixa exibida (somente leitura), ex.: "00:00". */
  fixedTime: string;
}

/**
 * Campo de data + horário no mesmo padrão visual. Com `fixedTime` a hora é somente leitura (o contrato guarda só a data,
 * ex.: início/fim da campanha); sem ele, a hora é editável e o valor é "AAAA-MM-DDTHH:mm" no fuso da campanha.
 */
export const DateTimeField: React.FC<EditableProps | FixedTimeProps> = ({ id, label, error, hint, className, required, value, onChange, fixedTime }) => {
  const { date, time } = fixedTime ? { date: value, time: fixedTime } : splitDateTime(value);
  const timeId = `${id}-time`;
  return (
    <FormField id={id} label={`${label}${required ? " *" : ""}`} error={error} hint={hint} className={className}>
      {(aria) => (
        <div className="grid grid-cols-[minmax(0,1fr)_7.5rem] gap-2">
          <Input {...aria} type="date" value={date} aria-required={required || undefined} className={inputCls(error)}
            onChange={(e) => onChange(fixedTime ? e.target.value : joinDateTime(e.target.value, time))} />
          <Input id={timeId} type="time" value={time} aria-label={`Horário: ${label.toLowerCase()}`}
            readOnly={!!fixedTime} aria-readonly={fixedTime ? true : undefined} disabled={!fixedTime && !date}
            tabIndex={fixedTime ? -1 : undefined}
            className={`${inputCls(error)} ${fixedTime ? "bg-slate-100 text-slate-600" : ""}`}
            onChange={(e) => !fixedTime && onChange(joinDateTime(date, e.target.value))} />
        </div>
      )}
    </FormField>
  );
};
