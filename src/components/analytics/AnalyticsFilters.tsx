import { FilterSelect } from "@/components/ui/filter-select";
import React, { useId } from "react";
import { X, Eraser } from "lucide-react";
import { cn } from "@/lib/utils";
import {
  type AnalyticsFilterState, type PeriodPreset, PRESET_LABELS, STATUS_OPTIONS,
  activeChips, clearFilters, presetRange, removeChip, validateFilters,
} from "./filterState";

interface Option { id?: number; name: string }
interface AnalyticsFiltersProps {
  value: AnalyticsFilterState;
  onChange: (next: AnalyticsFilterState) => void;
  units: Option[];
  services: Option[];
}

const fieldCls =
  "w-full min-h-[44px] sm:min-h-10 text-[13px] font-semibold normal-case tracking-normal bg-white border border-slate-200 shadow-sm rounded-xl px-3 text-foreground focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary";
const HORAS = Array.from({ length: 24 }, (_, h) => ({ value: String(h), label: `${String(h).padStart(2, "0")}h` }));
const labelCls = "block text-[11px] font-extrabold uppercase tracking-[0.06em] text-slate-500 mb-1";

export const AnalyticsFilters: React.FC<AnalyticsFiltersProps> = ({ value, onChange, units, services }) => {
  const uid = useId();
  const errors = validateFilters(value);
  const chips = activeChips(value, { units, services });
  const set = (patch: Partial<AnalyticsFilterState>) => onChange({ ...value, ...patch });
  const num = (s: string) => (s === "" ? undefined : Number(s));

  const pickPreset = (p: PeriodPreset) => {
    if (p === "custom") set({ preset: "custom" });
    else onChange({ ...value, preset: p, ...presetRange(p) });
  };

  const toggleStatus = (s: string) =>
    set({ status: value.status.includes(s) ? value.status.filter((x) => x !== s) : [...value.status, s] });

  return (
    <section aria-label="Filtros do analytics" className="no-print rounded-[14px] border border-border bg-card p-4 space-y-4">
      <div role="group" aria-label="Período" className="flex flex-wrap gap-2">
        {(Object.keys(PRESET_LABELS) as PeriodPreset[]).map((p) => (
          <button
            key={p}
            type="button"
            aria-pressed={value.preset === p}
            onClick={() => pickPreset(p)}
            className={cn(
              "min-h-[44px] sm:min-h-9 px-3.5 rounded-full border text-[13px] font-bold transition-colors focus-visible:outline focus-visible:outline-2 focus-visible:outline-primary",
              value.preset === p ? "bg-primary text-primary-foreground border-primary" : "bg-white text-slate-700 border-input hover:bg-muted"
            )}
          >
            {PRESET_LABELS[p]}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 xl:grid-cols-6 gap-3">
        <div>
          <label htmlFor={`${uid}-from`} className={labelCls}>De</label>
          <input id={`${uid}-from`} type="date" className={fieldCls} value={value.from} max={value.to || undefined}
            onChange={(e) => set({ preset: "custom", from: e.target.value })} />
        </div>
        <div>
          <label htmlFor={`${uid}-to`} className={labelCls}>Até</label>
          <input id={`${uid}-to`} type="date" className={fieldCls} value={value.to} min={value.from || undefined}
            onChange={(e) => set({ preset: "custom", to: e.target.value })} />
        </div>
        <div>
          <label htmlFor={`${uid}-unit`} className={labelCls}>Unidade</label>
          <FilterSelect id={`${uid}-unit`} value={String(value.unitId ?? "")} onChange={(v) => set({ unitId: num(v) })} emptyLabel="Todas"
            options={units.map((u) => ({ value: String(u.id), label: u.name }))} />
        </div>
        <div>
          <label htmlFor={`${uid}-service`} className={labelCls}>Serviço</label>
          <FilterSelect id={`${uid}-service`} value={String(value.serviceId ?? "")} onChange={(v) => set({ serviceId: num(v) })} emptyLabel="Todos"
            options={services.map((s) => ({ value: String(s.id), label: s.name }))} />
        </div>
        <div>
          <label htmlFor={`${uid}-prio`} className={labelCls}>Prioridade</label>
          <FilterSelect id={`${uid}-prio`} value={value.priority} onChange={(v) => set({ priority: v as AnalyticsFilterState["priority"] })}
            options={[{ value: "all", label: "Todas" }, { value: "priority", label: "Prioritárias" }, { value: "normal", label: "Normais" }]} />
        </div>
        <div>
          <label htmlFor={`${uid}-compare`} className={labelCls}>Comparar</label>
          <FilterSelect id={`${uid}-compare`} value={value.compare} onChange={(v) => set({ compare: v as AnalyticsFilterState["compare"] })}
            options={[{ value: "none", label: "Não comparar" }, { value: "previous", label: "Período anterior" }]} />
        </div>
        <div>
          <label htmlFor={`${uid}-hfrom`} className={labelCls}>Hora inicial</label>
          <FilterSelect id={`${uid}-hfrom`} value={String(value.hourFrom ?? "")} onChange={(v) => set({ hourFrom: num(v) })} emptyLabel="Dia todo" options={HORAS} />
        </div>
        <div>
          <label htmlFor={`${uid}-hto`} className={labelCls}>Hora final</label>
          <FilterSelect id={`${uid}-hto`} value={String(value.hourTo ?? "")} onChange={(v) => set({ hourTo: num(v) })} emptyLabel="Dia todo" options={HORAS} />
        </div>
      </div>

      <fieldset>
        <legend className={labelCls}>Status</legend>
        <div className="flex flex-wrap gap-2">
          {STATUS_OPTIONS.map((s) => {
            const on = value.status.includes(s.value);
            return (
              <label key={s.value}
                className={cn(
                  "inline-flex items-center gap-1.5 min-h-[44px] sm:min-h-[32px] px-2.5 rounded-lg border text-xs font-semibold cursor-pointer focus-within:outline focus-within:outline-2 focus-within:outline-blue-600",
                  on ? "bg-blue-50 border-blue-400 text-blue-800" : "bg-white border-slate-300 text-slate-700"
                )}>
                <input type="checkbox" className="accent-blue-600" checked={on} onChange={() => toggleStatus(s.value)} />
                {s.label}
              </label>
            );
          })}
        </div>
      </fieldset>

      {errors.length > 0 && (
        <ul role="alert" className="rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-800 list-disc pl-6">
          {errors.map((e) => <li key={e}>{e}</li>)}
        </ul>
      )}

      {chips.length > 0 && (
        <div className="flex flex-wrap items-center gap-2" aria-label="Filtros ativos" role="group">
          {chips.map((c) => (
            <span key={c.key} className="inline-flex items-center gap-1 rounded-full bg-blue-50 border border-blue-200 text-blue-900 text-xs font-semibold pl-3 pr-1 py-1">
              {c.label}
              <button type="button" aria-label={`Remover filtro ${c.label}`} onClick={() => onChange(removeChip(value, c.key))}
                className="p-1.5 rounded-full hover:bg-blue-100 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
                <X className="w-3 h-3" aria-hidden="true" />
              </button>
            </span>
          ))}
          <button type="button" onClick={() => onChange(clearFilters(value))}
            className="inline-flex items-center gap-1 min-h-[36px] px-3 rounded-full border border-slate-300 bg-white text-xs font-bold text-slate-700 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
            <Eraser className="w-3 h-3" aria-hidden="true" /> Limpar filtros
          </button>
        </div>
      )}
    </section>
  );
};
