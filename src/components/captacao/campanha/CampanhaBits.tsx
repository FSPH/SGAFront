import React from "react";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { CAMPAIGN_STATUS_LABEL, type CampaignStatus } from "@/shared/captacaoCampanha";
import { badge } from "../AgendaStatusBadge";
import { barWidth, type OfferNotice } from "./campanhaLogic";

const STATUS_STYLE: Record<CampaignStatus, string> = {
  ACTIVE: "bg-emerald-50 text-emerald-800 border-emerald-200",
  DRAFT: "bg-amber-50 text-amber-900 border-amber-300",
  PAUSED: "bg-sky-50 text-sky-900 border-sky-200",
  ENDED: "bg-slate-100 text-slate-700 border-slate-300",
  CANCELLED: "bg-red-50 text-red-800 border-red-200",
};

/** Selo do status. Passe o status EFETIVO (ACTIVE/PAUSED com período vencido já aparece como Encerrada). */
export const CampanhaStatusBadge: React.FC<{ status: CampaignStatus }> = ({ status }) => (
  <span className={`${badge} ${STATUS_STYLE[status]}`}>{CAMPAIGN_STATUS_LABEL[status]}</span>
);

interface ProgressProps {
  label: string;
  value: number;
  goal: number | null;
  pct: number | null;
  /** Texto quando não há meta. */
  noGoalText?: string;
}

/** Barra de progresso da meta. A meta é só indicador: o percentual real pode passar de 100% (a barra enche até 100). */
export const GoalProgress: React.FC<ProgressProps> = ({ label, value, goal, pct, noGoalText = "Sem meta definida" }) => {
  const summary = goal != null && pct != null ? `${value.toLocaleString("pt-BR")} de ${goal.toLocaleString("pt-BR")} (${pct}%)` : `${value.toLocaleString("pt-BR")} · ${noGoalText}`;
  return (
    <div className="space-y-1">
      <div className="flex items-baseline justify-between gap-2 text-xs">
        <span className="font-bold text-slate-700">{label}</span>
        <span className="font-black tabular-nums text-slate-800">{summary}</span>
      </div>
      <Progress value={barWidth(pct)} aria-label={`${label}: ${summary}`}
        className="h-2 bg-emerald-100 [&>div]:bg-gradient-to-r [&>div]:from-emerald-600 [&>div]:to-teal-700" />
      {pct != null && pct > 100 && <p className="text-[11px] font-bold text-emerald-800">Meta superada.</p>}
    </div>
  );
};

const NOTICE_STYLE: Record<OfferNotice["tone"], { cls: string; Icon: typeof Info }> = {
  live: { cls: "border-emerald-200 bg-emerald-50 text-emerald-900", Icon: CheckCircle2 },
  warn: { cls: "border-amber-300 bg-amber-50 text-amber-900", Icon: AlertTriangle },
  closed: { cls: "border-slate-300 bg-slate-100 text-slate-800", Icon: XCircle },
};

/** Faixa que diz se as agendas vinculadas estão no ar, fechadas ou aguardando o início. */
export const OfferBanner: React.FC<{ notice: OfferNotice }> = ({ notice }) => {
  const { cls, Icon } = NOTICE_STYLE[notice.tone];
  return (
    <div role="status" className={`flex items-start gap-2 rounded-xl border p-3 text-sm ${cls}`}>
      <Icon className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
      <p><strong>{notice.title}.</strong> {notice.text}</p>
    </div>
  );
};
