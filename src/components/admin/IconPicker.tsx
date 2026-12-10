import React, { useMemo, useState } from "react";
import { DynamicIcon, iconNames, type IconName } from "lucide-react/dynamic";
import { cn } from "@/lib/utils";
import { ICON_SHORTCUTS, searchIcons } from "./priorityLogic";

const PAGE = 70;

interface IconPickerProps {
  value: string;
  onChange: (name: string) => void;
}

/** Biblioteca de ícones (Lucide) com busca em português ou inglês e atalhos; mostra os primeiros 70 resultados. */
export const IconPicker: React.FC<IconPickerProps> = ({ value, onChange }) => {
  const [query, setQuery] = useState("");
  const found = useMemo(() => searchIcons(iconNames as readonly string[], query), [query]);
  const shown = found.slice(0, PAGE);
  return (
    <div className="flex flex-col gap-2 rounded-xl border border-border bg-slate-50 p-2.5">
      <input type="search" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Buscar ícone" placeholder="Buscar ícone (ex.: coração, bebê, heart, baby)"
        className="h-9 w-full rounded-[10px] border border-input bg-white px-3 text-[13px] font-medium outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50" />
      <div className="flex flex-wrap gap-1.5">
        {ICON_SHORTCUTS.map((a) => (
          <button key={a.label} type="button" onClick={() => setQuery(a.query)}
            className={cn("h-[26px] rounded-full px-2.5 text-[11.5px] font-bold", query === a.query ? "border-[1.5px] border-primary bg-[#EAF1FF] text-[#1D4ED8]" : "border border-input bg-white text-slate-700")}>{a.label}</button>
        ))}
      </div>
      <div role="listbox" aria-label="Ícones" className="grid max-h-[196px] grid-cols-7 gap-1.5 overflow-y-auto">
        {shown.map((n) => {
          const on = n === value;
          return (
            <button key={n} type="button" role="option" aria-selected={on} aria-label={n} title={n} onClick={() => onChange(n)}
              className={cn("flex h-10 items-center justify-center rounded-[10px]", on ? "border-2 border-primary bg-[#EAF1FF] text-[#1D4ED8]" : "border border-border bg-white text-slate-700 hover:bg-muted")}>
              <DynamicIcon name={n as IconName} aria-hidden="true" className="size-5" />
            </button>
          );
        })}
      </div>
      <span className="text-[11.5px] font-medium text-slate-500">
        {found.length === 0 ? "Nenhum ícone encontrado. Tente em inglês, como heart ou user."
          : found.length > shown.length ? `Mostrando ${shown.length} de ${found.length} ícones. Refine a busca para ver outros.`
          : `${found.length} ${found.length === 1 ? "ícone" : "ícones"}. Ícones Lucide (lucide.dev), licença ISC.`}
      </span>
    </div>
  );
};
