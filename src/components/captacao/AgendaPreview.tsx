import React, { useCallback, useEffect, useState } from "react";
import { RotateCw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AsyncBlock } from "@/components/analytics/AsyncBlock";
import { ChartCard } from "@/components/analytics/ChartCard";
import { formatDateISO, WEEKDAYS_SHORT } from "@/lib/format";
import { captacaoService } from "@/services/captacaoService";
import { LIMITS, type AgendaPreview as PreviewData, type PreviewDay } from "@/shared/captacao";
import { errorMessage } from "./captacaoLogic";
import { fieldCls, smallLabelCls } from "./fieldStyles";

interface AgendaPreviewProps {
  agendaId: number;
  /** Muda quando regras/bloqueios/agenda são salvos, para recarregar. */
  version?: unknown;
}

const weekdayOf = (dateKey: string) => {
  const [y, m, d] = dateKey.split("-").map(Number);
  return WEEKDAYS_SHORT[new Date(Date.UTC(y, m - 1, d)).getUTCDay()];
};

const DayCard: React.FC<{ day: PreviewDay }> = ({ day }) => {
  const total = day.slots.reduce((s, x) => s + x.capacity, 0);
  const remaining = day.slots.reduce((s, x) => s + x.remaining, 0);
  const label = `${weekdayOf(day.date)} ${formatDateISO(day.date)}`;
  return (
    <section aria-label={label} className="rounded-xl border border-slate-200 bg-white p-3 space-y-2">
      <header className="flex flex-wrap items-baseline justify-between gap-2">
        <h4 className="text-sm font-black text-slate-800">{label}</h4>
        <p className="text-xs text-slate-600">
          {day.slots.length} horário(s) · {remaining} de {total} vaga(s) livre(s)
          {day.dailyCapacity != null && ` · limite diário ${day.dailyBooked}/${day.dailyCapacity}`}
        </p>
      </header>
      {day.slots.length === 0 ? (
        <p className="text-xs text-slate-600">Sem horários (sem janela, bloqueado ou fora da antecedência).</p>
      ) : (
        <ul className="flex flex-wrap gap-1.5">
          {day.slots.map((s) => {
            const fullSlot = s.remaining <= 0;
            return (
              <li key={s.start}
                className={`rounded-lg border px-2 py-1 text-xs font-bold tabular-nums ${fullSlot ? "border-slate-200 bg-slate-100 text-slate-600 line-through" : "border-emerald-200 bg-emerald-50 text-emerald-900"}`}>
                {s.time} <span className="font-medium">({s.remaining}/{s.capacity})</span>
                {fullSlot && <span className="sr-only"> esgotado</span>}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
};

/** Pré-visualização dos horários calculados (mesma regra da API pública), com ocupação. */
export const AgendaPreview: React.FC<AgendaPreviewProps> = ({ agendaId, version }) => {
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [data, setData] = useState<PreviewData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (range: { from?: string; to?: string }) => {
    setLoading(true);
    setError(null);
    try {
      setData(await captacaoService.preview(agendaId, range));
    } catch (e) {
      setError(errorMessage(e, "Não foi possível carregar a pré-visualização."));
    } finally {
      setLoading(false);
    }
  }, [agendaId]);

  // Recarrega ao trocar de agenda ou após salvar configurações (o período escolhido é mantido pelo botão).
  // eslint-disable-next-line react-hooks/set-state-in-effect -- busca ao montar/trocar filtro (padrão do projeto)
  useEffect(() => { void load({}); }, [load, version]);

  const rangeInvalid = (from !== "") !== (to !== "") || (from !== "" && to < from);
  const days = data?.days ?? [];
  const withSlots = days.filter((d) => d.slots.length > 0);

  return (
    <ChartCard title="Pré-visualização" description={`Sem período, mostra os próximos 14 dias. Máximo de ${LIMITS.availabilityRangeDays} dias. Formato: horário (vagas livres/total).`}>
      <form className="flex flex-wrap items-end gap-3" onSubmit={(e) => { e.preventDefault(); if (!rangeInvalid) void load(from ? { from, to } : {}); }}>
        <div className="w-40">
          <label htmlFor="pv-from" className={smallLabelCls}>De</label>
          <input id="pv-from" type="date" className={fieldCls} value={from} onChange={(e) => setFrom(e.target.value)} />
        </div>
        <div className="w-40">
          <label htmlFor="pv-to" className={smallLabelCls}>Até</label>
          <input id="pv-to" type="date" className={fieldCls} value={to} onChange={(e) => setTo(e.target.value)} aria-invalid={rangeInvalid}
            aria-describedby={rangeInvalid ? "pv-range-err" : undefined} />
        </div>
        <Button type="submit" variant="outline" className="min-h-[44px] sm:min-h-9" disabled={rangeInvalid || loading}>
          <RotateCw aria-hidden="true" /> Atualizar
        </Button>
        {rangeInvalid && <p id="pv-range-err" className="text-xs font-bold text-red-700">Informe início e fim, com o fim depois do início.</p>}
      </form>
      <AsyncBlock loading={loading} error={error} onRetry={() => void load(from && to ? { from, to } : {})} skeletonClassName="h-40"
        empty={withSlots.length === 0}
        emptyText="Nenhum horário disponível no período. Confira a situação da agenda, as janelas de atendimento, os bloqueios e a antecedência.">
        <p className="text-xs text-slate-600">
          {formatDateISO(data?.from)} a {formatDateISO(data?.to)} · fuso {data?.timezone} · {withSlots.length} dia(s) com horários
        </p>
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-2">
          {withSlots.map((d) => <DayCard key={d.date} day={d} />)}
        </div>
      </AsyncBlock>
    </ChartCard>
  );
};
