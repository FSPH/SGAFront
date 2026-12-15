import React, { useMemo, useState } from "react";
import { useDirtyReport } from "./useDirtyReport";
import { CalendarX, Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { ChartCard } from "@/components/analytics/ChartCard";
import { useAlert } from "@/hooks/useAlert";
import { captacaoService } from "@/services/captacaoService";
import { LIMITS, type Agenda } from "@/shared/captacao";
import { apiFields, blockRowDays, bloqueiosToRows, countBloqueios, errorMessage, rowsToBloqueioInputs, validateBlockRow, type BlockRow } from "./captacaoLogic";
import { errorCls, fieldCls, smallLabelCls } from "./fieldStyles";

interface BlockedDatesEditorProps {
  agenda: Agenda;
  onSaved: (agenda: Agenda) => void;
  /** Avisa o pai quando há linhas não salvas. */
  onDirtyChange?: (dirty: boolean) => void;
}

const emptyBlock = (): BlockRow => ({ date: "", endDate: "", allDay: true, startTime: "", endTime: "", reason: "" });

/** Feriados, folgas e manutenções: um dia ou um período (de … até …) deixa de oferecer horários, inteiro ou só numa faixa. */
export const BlockedDatesEditor: React.FC<BlockedDatesEditorProps> = ({ agenda, onSaved, onDirtyChange }) => {
  const [rows, setRows] = useState<BlockRow[]>(() => bloqueiosToRows(agenda.bloqueios ?? []));
  const [baseline, setBaseline] = useState(() => JSON.stringify(bloqueiosToRows(agenda.bloqueios ?? [])));
  useDirtyReport(JSON.stringify(rows) !== baseline, onDirtyChange);
  const [saving, setSaving] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const { showAlert, alertModal } = useAlert();

  const rowErrors = useMemo(() => rows.map(validateBlockRow), [rows]);
  // O teto da API vale por dia bloqueado: um período de 10 dias ocupa 10 vagas.
  const totalDays = useMemo(() => countBloqueios(rows), [rows]);
  const overLimit = totalDays > LIMITS.bloqueiosMax;
  const hasErrors = overLimit || rowErrors.some((e) => Object.keys(e).length > 0);
  const full = totalDays >= LIMITS.bloqueiosMax;

  const patch = (i: number, p: Partial<BlockRow>) => {
    setServerErrors({});
    setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, ...p } : r)));
  };
  const errorFor = (i: number, f: keyof BlockRow) => rowErrors[i][f] ?? serverErrors[`bloqueios.${i}.${f}`];

  const save = async () => {
    if (hasErrors) return;
    setSaving(true);
    setServerErrors({});
    try {
      const updated = await captacaoService.replaceBloqueios(agenda.id, rowsToBloqueioInputs(rows));
      const saved = bloqueiosToRows(updated.bloqueios ?? []);
      setRows(saved);
      setBaseline(JSON.stringify(saved));
      onSaved(updated);
      showAlert({ title: "Bloqueios salvos", description: "As datas bloqueadas foram atualizadas.", type: "success" });
    } catch (e) {
      setServerErrors(apiFields(e));
      showAlert({ title: "Não foi possível salvar", description: errorMessage(e), type: "error" });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <ChartCard
        title="Datas bloqueadas"
        description="Agendamentos já feitos nessas datas não são cancelados automaticamente; confira a aba Agendamentos."
        actions={
          <Button type="button" variant="outline" size="sm" disabled={full}
            onClick={() => { setServerErrors({}); setRows((r) => [...r, emptyBlock()]); }}>
            <Plus aria-hidden="true" /> Adicionar bloqueio
          </Button>
        }
      >
        {overLimit && (
          <p role="alert" className={errorCls}>
            Os bloqueios somam {totalDays} dias; o máximo é {LIMITS.bloqueiosMax}. Reduza algum período.
          </p>
        )}
        {rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-slate-300 bg-white/50 p-6 text-center text-sm text-slate-600">
            <CalendarX className="w-6 h-6 text-slate-400" aria-hidden="true" />
            <p>Nenhuma data bloqueada.</p>
          </div>
        ) : (
          <ul className="space-y-2" aria-label="Datas bloqueadas">
            {rows.map((b, i) => (
              <li key={i} className="flex flex-wrap items-end gap-3 rounded-xl border border-slate-200 bg-white p-3">
                <div className="w-40">
                  <label htmlFor={`blk-date-${i}`} className={smallLabelCls}>{b.endDate ? "De" : "Data"}</label>
                  <input id={`blk-date-${i}`} type="date" className={fieldCls} value={b.date}
                    aria-invalid={!!errorFor(i, "date")} aria-describedby={errorFor(i, "date") ? `blk-date-${i}-err` : undefined}
                    onChange={(e) => patch(i, { date: e.target.value })} />
                  {errorFor(i, "date") && <p id={`blk-date-${i}-err`} className={errorCls}>{errorFor(i, "date")}</p>}
                </div>
                <div className="w-40">
                  <label htmlFor={`blk-end-${i}`} className={smallLabelCls}>Até (opcional)</label>
                  <input id={`blk-end-${i}`} type="date" className={fieldCls} value={b.endDate ?? ""} min={b.date || undefined}
                    aria-invalid={!!errorFor(i, "endDate")} aria-describedby={errorFor(i, "endDate") ? `blk-end-${i}-err` : undefined}
                    onChange={(e) => patch(i, { endDate: e.target.value })} />
                  {errorFor(i, "endDate")
                    ? <p id={`blk-end-${i}-err`} className={errorCls}>{errorFor(i, "endDate")}</p>
                    : blockRowDays(b) > 1 && <p className="mt-1 text-xs font-semibold text-slate-500">{blockRowDays(b)} dias</p>}
                </div>
                <div className="flex items-center gap-2 min-h-[44px] sm:min-h-9">
                  <Checkbox id={`blk-allday-${i}`} checked={b.allDay}
                    onCheckedChange={(v) => patch(i, { allDay: v === true, ...(v === true ? { startTime: "", endTime: "" } : { startTime: "08:00", endTime: "12:00" }) })} />
                  <label htmlFor={`blk-allday-${i}`} className="text-sm font-bold text-slate-700">Dia inteiro</label>
                </div>
                {!b.allDay && (["startTime", "endTime"] as const).map((f) => {
                  const id = `blk-${f}-${i}`;
                  const err = errorFor(i, f);
                  return (
                    <div key={f} className="w-28">
                      <label htmlFor={id} className={smallLabelCls}>{f === "startTime" ? "Início" : "Fim"}</label>
                      <input id={id} type="time" className={fieldCls} value={b[f]} aria-invalid={!!err}
                        aria-describedby={err ? `${id}-err` : undefined} onChange={(e) => patch(i, { [f]: e.target.value } as Partial<BlockRow>)} />
                      {err && <p id={`${id}-err`} className={errorCls}>{err}</p>}
                    </div>
                  );
                })}
                <div className="flex-1 min-w-[180px]">
                  <label htmlFor={`blk-reason-${i}`} className={smallLabelCls}>Motivo (interno)</label>
                  <input id={`blk-reason-${i}`} className={fieldCls} value={b.reason} maxLength={200} placeholder="Ex.: feriado municipal"
                    onChange={(e) => patch(i, { reason: e.target.value })} />
                </div>
                <Button type="button" variant="ghost" className="min-h-[44px] sm:min-h-9 text-slate-600 hover:text-red-700"
                  aria-label={`Remover bloqueio ${i + 1}${b.date ? ` (${b.date})` : ""}`}
                  onClick={() => { setServerErrors({}); setRows((rs) => rs.filter((_, idx) => idx !== i)); }}>
                  <Trash2 aria-hidden="true" /> Remover
                </Button>
              </li>
            ))}
          </ul>
        )}
      </ChartCard>
      <Button type="button" onClick={save} disabled={saving || hasErrors} className="min-h-[44px] sm:min-h-9">
        <Save aria-hidden="true" /> {saving ? "Salvando…" : "Salvar bloqueios"}
      </Button>
      {alertModal}
    </div>
  );
};
