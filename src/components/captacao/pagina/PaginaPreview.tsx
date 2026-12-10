import React from "react";
import type { BookingPageInput } from "@/shared/captacaoPagina";
import type { Service } from "@/shared/types";

interface Props {
  draft: BookingPageInput;
  services: Service[];
  openByService: Record<number, number>;
}

/** Prévia da primeira tela: título, apresentação e os serviços que aparecerão (só os escolhidos e com agenda aberta). */
export const PaginaPreview: React.FC<Props> = ({ draft, services, openByService }) => {
  const shown = !draft.published ? [] : services.filter((s) => (draft.servicesMode === "all" || draft.serviceIds.includes(s.id as number)) && (openByService[s.id as number] ?? 0) > 0);
  return (
    <aside aria-label="Prévia da página" className="sticky top-0 flex flex-col gap-2">
      <span className="text-[11px] font-extrabold tracking-[0.08em] text-slate-500">PRÉVIA DA PRIMEIRA TELA</span>
      <div className="overflow-hidden rounded-2xl border border-input bg-background shadow-[0_8px_24px_rgba(15,23,42,0.08)]">
        <div className="flex items-center gap-2 border-b border-border bg-white px-3 py-2.5">
          {draft.logoUrl && <img src={draft.logoUrl} alt="" className="size-[22px] object-contain" />}
          <strong className="text-[11.5px]">{draft.headerName || "Agendamento online"}</strong>
        </div>
        <div className="flex flex-col gap-2 p-3.5">
          <strong className="text-[17px] leading-tight">{draft.title}</strong>
          <span className="text-[11.5px] leading-snug text-slate-600">{draft.subtitle}</span>
          <span className="mt-1 text-xs font-extrabold">Escolha o serviço</span>
          {shown.map((s) => (
            <div key={s.id} className="flex items-center gap-2 rounded-[10px] border border-border bg-white px-2.5 py-2">
              <span aria-hidden="true" className="flex size-6 flex-none items-center justify-center rounded-lg text-[9.5px] font-extrabold text-white" style={{ background: s.color || "#2563EB" }}>{s.prefix}</span>
              <strong className="flex-1 text-xs">{s.name}</strong>
            </div>
          ))}
          {shown.length === 0 && <span className="rounded-[10px] border border-dashed border-input bg-white p-3 text-center text-[11.5px] text-slate-600">{draft.published ? "Nenhum serviço com agenda aberta." : "A página está fora do ar."}</span>}
        </div>
      </div>
      <span className="text-xs leading-snug text-slate-500">Depois do serviço, o público escolhe a agenda, o dia e o horário, preenche os dados e recebe o comprovante com o código.</span>
    </aside>
  );
};
