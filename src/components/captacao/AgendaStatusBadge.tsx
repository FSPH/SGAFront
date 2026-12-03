import React from "react";
import { AGENDA_STATUS_LABEL, type AgendaStatus } from "@/shared/captacao";

const STATUS_STYLE: Record<AgendaStatus, string> = {
  ACTIVE: "bg-green-100 text-green-800 border-transparent",
  DRAFT: "bg-amber-100 text-amber-800 border-transparent",
  INACTIVE: "bg-slate-100 text-slate-700 border-transparent",
};

export const badge = "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11.5px] font-extrabold border";

export const AgendaStatusBadge: React.FC<{ status: AgendaStatus }> = ({ status }) => (
  <span className={`${badge} ${STATUS_STYLE[status]}`}>{AGENDA_STATUS_LABEL[status]}</span>
);
