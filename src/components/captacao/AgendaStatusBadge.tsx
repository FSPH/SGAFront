import React from "react";
import { AGENDA_STATUS_LABEL, type AgendaStatus } from "@/shared/captacao";

const STATUS_STYLE: Record<AgendaStatus, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-800 border-emerald-200",
  DRAFT: "bg-amber-50 text-amber-900 border-amber-300",
  INACTIVE: "bg-slate-100 text-slate-700 border-slate-200",
};

export const badge = "inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[10px] font-black uppercase tracking-wider border";

export const AgendaStatusBadge: React.FC<{ status: AgendaStatus }> = ({ status }) => (
  <span className={`${badge} ${STATUS_STYLE[status]}`}>{AGENDA_STATUS_LABEL[status]}</span>
);
