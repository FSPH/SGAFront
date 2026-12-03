import React from "react";
import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { StatCard } from "@/components/ui/stat-card";
import { cn } from "@/lib/utils";
import type { CampaignDetail } from "@/shared/captacaoCampanha";
import { CampanhaExportButton } from "./CampanhaExportButton";
import { CampanhaGoalsProgress } from "./CampanhaGoalsProgress";
import { campanhaAlerts, campanhaClock, campanhaPace, type CampanhaAlert, type CampanhaAlertTone } from "./campanhaAlerts";
import { barWidth } from "./campanhaLogic";

const DASH = "—";
const num = (v: number | null, digits = 1) => (v === null ? DASH : v.toLocaleString("pt-BR", { maximumFractionDigits: digits }));

/** Barra lateral e rótulo de cada tom de alerta. */
const ALERT_STYLE: Record<CampanhaAlertTone, { cls: string; label: string }> = {
  danger: { cls: "border-l-red-600 bg-red-50 text-red-950", label: "Crítico" },
  warn: { cls: "border-l-amber-500 bg-amber-50 text-amber-950", label: "Atenção" },
  info: { cls: "border-l-blue-500 bg-blue-50 text-blue-950", label: "Aviso" },
};

const AlertItem: React.FC<{ alert: CampanhaAlert }> = ({ alert }) => {
  const { cls, label } = ALERT_STYLE[alert.tone];
  return (
    <li className={cn("rounded-lg border-l-4 px-3 py-2 text-[13px]", cls)}>
      {alert.title ? (
        <>
          <p className="font-extrabold">{label}: {alert.title}</p>
          <p>{alert.message}</p>
        </>
      ) : (
        <p><strong>{label}:</strong> {alert.message}</p>
      )}
    </li>
  );
};

const PaceStat: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="rounded-xl border border-border bg-white p-3">
    <dt className="text-xs font-bold text-slate-600">{label}</dt>
    <dd className="mt-1 text-xl font-extrabold tabular-nums text-slate-800">
      {value === DASH ? (<><span aria-hidden="true">{DASH}</span><span className="sr-only">sem dados suficientes</span></>) : value}
    </dd>
  </div>
);

const card = "flex flex-col gap-3 rounded-[14px] border border-border bg-card px-[18px] py-4";

interface Props {
  campanha: CampaignDetail;
  onRefresh: () => void;
  refreshing?: boolean;
  /** "Editar metas": abre Dados > Metas. */
  onEditGoals: () => void;
}

/** Aba "Visão geral": andamento, alertas, ritmo e projeção, contagens e progresso das metas (tudo agregado, sem dado pessoal). */
export const CampanhaOverview: React.FC<Props> = ({ campanha, onRefresh, refreshing, onEditGoals }) => {
  const { indicators: ind } = campanha;
  const now = new Date();
  const alerts = campanhaAlerts(campanha, now);
  const pace = campanhaPace(campanha, now);
  const clock = campanhaClock(campanha, now);
  const { goal, value, pct } = ind.progress.donors;
  const plural = (d: number) => `${d} ${d === 1 ? "dia" : "dias"}`;
  const dayLine = clock.elapsedDays === 0
    ? `Começa em ${plural(clock.daysToEnd - clock.totalDays + 1)}`
    : clock.daysToEnd < 0
      ? `Período encerrado (${plural(clock.totalDays)})`
      : `Dia ${clock.elapsedDays} de ${clock.totalDays} · ${clock.remainingDays === 0 ? "último dia" : `faltam ${plural(clock.remainingDays)}`}`;
  return (
    <div className="flex flex-col gap-4">
      <section aria-labelledby="campanha-progress-h" className={card}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 id="campanha-progress-h" className="text-[15px] font-extrabold">Andamento</h3>
          <div className="flex flex-wrap items-center gap-2">
            <CampanhaExportButton items={[campanha]} code={campanha.campaignCode} />
            <Button type="button" variant="outline" className="h-9 rounded-full px-3.5 text-[13px] font-bold" onClick={onRefresh} disabled={refreshing}>
              <RotateCw aria-hidden="true" /> {refreshing ? "Atualizando…" : "Atualizar"}
            </Button>
          </div>
        </div>
        <p className="flex flex-wrap items-baseline gap-2">
          <span className="text-[40px] font-extrabold leading-none tabular-nums">{value.toLocaleString("pt-BR")}</span>
          <span className="text-sm text-slate-600">
            de {goal.toLocaleString("pt-BR")} participantes{pct != null ? ` (${pct}%)` : ""}
          </span>
        </p>
        <Progress value={barWidth(pct)} aria-label={`Participantes: ${value} de ${goal}`} className="h-3 bg-slate-100 [&>div]:bg-blue-600" />
        <p className="text-xs text-slate-600">
          {dayLine}. Metas são só indicadores: não bloqueiam agendamentos e o percentual pode passar de 100%. Pendentes de confirmação não entram na contagem.
        </p>
      </section>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <section aria-labelledby="campanha-alerts-h" className={card}>
          <h3 id="campanha-alerts-h" className="text-[15px] font-extrabold">Alertas</h3>
          {alerts.length === 0 ? (
            <p className="text-sm text-slate-600">Nenhum alerta no momento.</p>
          ) : (
            <ul className="flex flex-col gap-2">{alerts.map((a) => <AlertItem key={a.id} alert={a} />)}</ul>
          )}
        </section>

        <section aria-labelledby="campanha-pace-h" className={card}>
          <h3 id="campanha-pace-h" className="text-[15px] font-extrabold">Ritmo e projeção</h3>
          <dl className="grid grid-cols-2 gap-2.5">
            <PaceStat label="Ritmo (participantes/dia)" value={num(pace.perDay)} />
            <PaceStat label="Necessário por dia restante" value={num(pace.neededPerDay)} />
            <PaceStat label="Projeção no fim" value={num(pace.projection, 0)} />
            <PaceStat label="Taxa de comparecimento" value={pace.attendancePct === null ? DASH : `${pace.attendancePct}%`} />
          </dl>
          <p className="text-xs text-slate-600">Estimativas lineares a partir dos comparecimentos; “{DASH}” quando ainda não há dados suficientes.</p>
        </section>
      </div>

      <div role="group" aria-label="Contagens" className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <StatCard label="Agendas vinculadas" value={ind.totalAgendas.toLocaleString("pt-BR")} />
        <StatCard label="Agendados" value={ind.scheduled.toLocaleString("pt-BR")} />
        <StatCard label="Compareceram" value={ind.attended.toLocaleString("pt-BR")} />
        <StatCard label="Faltaram" value={ind.noShow.toLocaleString("pt-BR")} alert />
        <StatCard label="Cancelados" value={ind.cancelled.toLocaleString("pt-BR")} />
      </div>

      <CampanhaGoalsProgress campanha={campanha} onEditGoals={onEditGoals} />
    </div>
  );
};
