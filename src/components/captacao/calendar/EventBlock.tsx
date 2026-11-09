import React from "react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { APPOINTMENT_STATUS_LABEL, type AdminDayAppointmentItem, type AppointmentStatus } from "@/shared/captacao";
import { CpfText, DonorCell, StatusPill } from "../AppointmentsPanel";
import { formatTime } from "../captacaoLogic";
import { longDate } from "./calendarLogic";

/** Cor da borda/fundo do bloco; a situação também aparece em texto (não só cor). */
const BLOCK_STYLE: Record<AppointmentStatus, string> = {
  PENDENTE_CONFIRMACAO: "bg-violet-50 text-violet-900 border-violet-600",
  AGENDADO: "bg-blue-50 text-blue-900 border-blue-600",
  CANCELADO: "bg-slate-100 text-slate-700 border-slate-500",
  COMPARECEU: "bg-emerald-50 text-emerald-900 border-emerald-600",
  FALTOU: "bg-amber-50 text-amber-900 border-amber-600",
  EXPIRADO: "bg-white text-slate-700 border-slate-400 border-dashed",
};

interface EventBlockProps {
  item: AdminDayAppointmentItem;
  dayKey: string;
  unitName: (id: number) => string;
  renderActions: (a: AdminDayAppointmentItem) => React.ReactNode;
  style: React.CSSProperties;
}

const donorLabel = (a: AdminDayAppointmentItem) => (a.anonymized ? "Anonimizado" : a.donorName ?? "—");

/** Bloco de um agendamento na grade; clicar abre o popover com os dados e as ações. */
export const EventBlock: React.FC<EventBlockProps> = ({ item, dayKey, unitName, renderActions, style }) => {
  const time = formatTime(item.slotStart, item.agendaTimezone);
  const status = APPOINTMENT_STATUS_LABEL[item.status];
  return (
    <li className="absolute px-px" style={style}>
      <Popover>
        <PopoverTrigger asChild>
          <button type="button" aria-label={`${time}, ${donorLabel(item)}, ${status}`}
            className={`h-full w-full overflow-hidden rounded-md border-l-4 px-1.5 py-0.5 text-left text-[11px] leading-tight shadow-sm hover:brightness-95 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600 ${BLOCK_STYLE[item.status]}`}>
            <span className="block truncate font-black"><span className="tabular-nums">{time}</span> {donorLabel(item)}</span>
            <span className="block truncate font-bold">{status}</span>
          </button>
        </PopoverTrigger>
        <PopoverContent className="w-80 max-w-[calc(100vw-2rem)] bg-white border border-slate-200 gap-3" aria-label={`Agendamento de ${donorLabel(item)} às ${time}`}>
          <div className="flex items-start justify-between gap-2">
            <DonorCell item={item} />
            <StatusPill status={item.status} />
          </div>
          <dl className="space-y-1 text-xs text-slate-700">
            <div className="flex gap-2"><dt className="font-bold">Horário</dt><dd className="tabular-nums">{time} · {longDate(dayKey)}</dd></div>
            <div className="flex gap-2"><dt className="font-bold">Agenda</dt><dd>{item.agendaName} · {unitName(item.unitId)}</dd></div>
            <div className="flex gap-2"><dt className="font-bold">CPF</dt><dd className="font-mono"><CpfText item={item} /></dd></div>
          </dl>
          <div className="flex flex-wrap items-center gap-2">{renderActions(item)}</div>
        </PopoverContent>
      </Popover>
    </li>
  );
};
