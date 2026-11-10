import React from "react";
import { Info, RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { BLOOD_TYPES, type CampaignDetail } from "@/shared/captacaoCampanha";
import { GoalProgress } from "./CampanhaBits";

const card = "bg-white/70 backdrop-blur-md rounded-2xl border border-slate-200/50 shadow-sm p-4 sm:p-5";

const Stat: React.FC<{ label: string; value: number }> = ({ label, value }) => (
  <div className="rounded-xl border border-slate-200 bg-white/80 p-3">
    <dt className="text-[11px] font-black uppercase tracking-wider text-slate-600">{label}</dt>
    <dd className="text-2xl font-black tabular-nums text-slate-800">{value.toLocaleString("pt-BR")}</dd>
  </div>
);

interface Props {
  campanha: CampaignDetail;
  onRefresh: () => void;
  refreshing?: boolean;
}

/** Aba "Indicadores": contagens agregadas das agendas vinculadas (sem dado pessoal) e progresso das metas. */
export const CampanhaIndicators: React.FC<Props> = ({ campanha, onRefresh, refreshing }) => {
  const { indicators: ind, goalByBloodType } = campanha;
  const bloodGoals = BLOOD_TYPES.filter((t) => goalByBloodType?.[t] != null);
  return (
    <div className="space-y-4">
      <div className={`${card} space-y-4`}>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="text-base font-black text-slate-800">Andamento</h3>
          <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9" onClick={onRefresh} disabled={refreshing}>
            <RotateCw aria-hidden="true" /> {refreshing ? "Atualizando…" : "Atualizar"}
          </Button>
        </div>
        <GoalProgress label="Doadores (compareceram x meta)" value={ind.progress.donors.value} goal={ind.progress.donors.goal} pct={ind.progress.donors.pct} />
        <GoalProgress label="Agendamentos (agendados + compareceram + faltaram x meta)" value={ind.progress.appointments.value}
          goal={ind.progress.appointments.goal} pct={ind.progress.appointments.pct} noGoalText="Sem meta de agendamentos" />
        <p role="note" className="flex items-start gap-2 text-xs text-slate-600">
          <Info className="w-3.5 h-3.5 mt-0.5 shrink-0" aria-hidden="true" />
          Metas são só indicadores: não bloqueiam agendamentos e o percentual pode passar de 100%. Pendentes de confirmação não entram na contagem.
        </p>
      </div>

      <dl className="grid grid-cols-2 md:grid-cols-5 gap-3" aria-label="Contagens">
        <Stat label="Agendas" value={ind.totalAgendas} />
        <Stat label="Agendados" value={ind.scheduled} />
        <Stat label="Compareceram" value={ind.attended} />
        <Stat label="Faltaram" value={ind.noShow} />
        <Stat label="Cancelados" value={ind.cancelled} />
      </dl>

      {bloodGoals.length > 0 && (
        <div className={card}>
          <h3 className="text-base font-black text-slate-800">Meta por tipo sanguíneo</h3>
          <p className="text-xs text-slate-600 mb-3">Orientação para a equipe: não reserva vagas por tipo.</p>
          <ul aria-label="Metas por tipo sanguíneo" className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {bloodGoals.map((t) => (
              <li key={t} className="rounded-xl border border-slate-200 bg-white/80 p-3 text-sm">
                <span className="font-black text-slate-800">{t}</span>{" "}
                <span className="tabular-nums text-slate-700">{goalByBloodType![t]!.toLocaleString("pt-BR")}</span>
                {campanha.priorityBloodTypes.includes(t) && <span className="ml-1 text-[10px] font-black uppercase text-red-700">prioritário</span>}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};
