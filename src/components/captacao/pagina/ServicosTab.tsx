import React from "react";
import { Segmented } from "@/components/admin/crud/fields";
import { cn } from "@/lib/utils";
import type { Service } from "@/shared/types";
import type { BookingPageInput } from "@/shared/captacaoPagina";

interface Props {
  draft: BookingPageInput;
  patch: (p: Partial<BookingPageInput>) => void;
  services: Service[];
  /** Agendas ativas por serviço (para "N agendas abertas"). */
  openByService: Record<number, number>;
  error?: string;
}

/** Aba "Serviços exibidos": todos com agenda aberta ou só os escolhidos (só aparece se tiver agenda aberta). */
export const ServicosTab: React.FC<Props> = ({ draft, patch, services, openByService, error }) => {
  const all = draft.servicesMode === "all";
  const toggle = (id: number) => patch({ serviceIds: draft.serviceIds.includes(id) ? draft.serviceIds.filter((x) => x !== id) : [...draft.serviceIds, id] });
  return (
    <section className="flex flex-col gap-3.5 rounded-[14px] border border-border bg-card p-5">
      <div className="flex flex-col gap-0.5"><h2 className="text-base font-extrabold">Serviços exibidos</h2><span className="text-[13px] text-slate-600">Quais serviços aparecem como opção na primeira tela. Um serviço só aparece se tiver agenda aberta.</span></div>
      <div className="max-w-[420px]"><Segmented label="Quais serviços aparecem" value={draft.servicesMode} onChange={(v) => patch({ servicesMode: v, serviceIds: v === "selected" && draft.serviceIds.length === 0 ? services.filter((s) => s.is_active === 1).map((s) => s.id as number) : draft.serviceIds })} options={[{ value: "all", label: "Todos com agenda aberta" }, { value: "selected", label: "Escolher serviços" }]} /></div>
      <div className="flex flex-col gap-2">
        {services.map((s) => {
          const id = s.id as number;
          const on = all || draft.serviceIds.includes(id);
          const n = openByService[id] ?? 0;
          return (
            <div key={id} className={cn("flex items-center gap-2.5 rounded-xl px-3 py-2.5", on ? "border border-[#BFDBFE] bg-[#F5F8FF]" : "border border-border bg-white")}>
              <button type="button" role="checkbox" aria-checked={on} aria-label={`Exibir ${s.name}`} disabled={all} onClick={() => toggle(id)}
                className={cn("flex size-5 flex-none items-center justify-center rounded-md", on ? "bg-primary" : "border-2 border-slate-400 bg-white", all && "cursor-default opacity-60")}>
                {on && <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 13l4 4L19 7" /></svg>}
              </button>
              <span aria-hidden="true" className="flex size-[30px] flex-none items-center justify-center rounded-lg text-[11px] font-extrabold text-white" style={{ background: s.color || "#2563EB", opacity: on ? 1 : 0.4 }}>{s.prefix}</span>
              <strong className="flex-1 text-[13.5px]">{s.name}</strong>
              <span className={cn("text-xs font-bold", n === 0 ? "text-[#92400E]" : "text-slate-600")}>{n === 0 ? "Sem agenda aberta" : `${n} ${n === 1 ? "agenda aberta" : "agendas abertas"}`}</span>
            </div>
          );
        })}
      </div>
      {error && <p role="alert" className="text-xs font-bold text-red-700">{error}</p>}
    </section>
  );
};
