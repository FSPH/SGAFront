import React from "react";
import { AlertTriangle, CheckCircle2, Info, XCircle } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { CAMPAIGN_STATUS_LABEL, type CampaignStatus } from "@/shared/captacaoCampanha";
import { badge } from "../AgendaStatusBadge";
import { barWidth, type OfferNotice } from "./campanhaLogic";

const STATUS_STYLE: Record<CampaignStatus, string> = {
  ACTIVE: "bg-green-100 text-green-800 border-transparent",
  DRAFT: "bg-amber-100 text-amber-800 border-transparent",
  PAUSED: "bg-amber-100 text-amber-800 border-transparent",
  ENDED: "bg-slate-100 text-slate-700 border-transparent",
  CANCELLED: "bg-red-100 text-red-800 border-transparent",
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
  /** Linha compacta (tabela): barra e resumo lado a lado, sem o rótulo. */
  compact?: boolean;
}

/** Barra de progresso da meta. A meta é só indicador: o percentual real pode passar de 100% (a barra enche até 100). */
export const GoalProgress: React.FC<ProgressProps> = ({ label, value, goal, pct, noGoalText = "Sem meta definida", compact = false }) => {
  const summary = goal != null && pct != null ? `${value.toLocaleString("pt-BR")} de ${goal.toLocaleString("pt-BR")} (${pct}%)` : `${value.toLocaleString("pt-BR")} · ${noGoalText}`;
  return (
    <div className={compact ? "flex items-center gap-2.5" : "space-y-1"}>
      {!compact && (
        <div className="flex items-baseline justify-between gap-2 text-xs">
          <span className="font-bold text-slate-700">{label}</span>
          <span className="font-black tabular-nums text-slate-800">{summary}</span>
        </div>
      )}
      <Progress value={barWidth(pct)} aria-label={`${label}: ${summary}`} className="h-2 flex-1 bg-slate-100 [&>div]:bg-primary" />
      {compact && <span className="whitespace-nowrap text-[12.5px] font-bold tabular-nums">{summary}</span>}
      {pct != null && pct > 100 && <p className="text-[11px] font-bold text-green-800">Meta superada.</p>}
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
