import React, { useMemo, useState } from "react";
import { useDirtyReport } from "./useDirtyReport";
import { AlertTriangle, CalendarDays, Plus, Repeat, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChartCard } from "@/components/analytics/ChartCard";
import { useAlert } from "@/hooks/useAlert";
import { captacaoService } from "@/services/captacaoService";
import { LIMITS, type Agenda } from "@/shared/captacao";
import {
  apiFields, emptyRuleRow, errorMessage, findOverlaps, regraToRow, rowToRegraInput, validateRuleRow, WEEKDAYS_LONG, type RuleRow,
} from "./captacaoLogic";
import { errorCls, fieldCls, smallLabelCls } from "./fieldStyles";
import { WeekdayPicker } from "./WeekdayPicker";

interface AgendaRulesEditorProps {
  agenda: Agenda;
  onSaved: (agenda: Agenda) => void;
  /** Avisa o pai quando há linhas não salvas. */
  onDirtyChange?: (dirty: boolean) => void;
}

/** Janelas de atendimento (semanais ou em datas específicas) com sobrescritas de vagas/intervalo. */
export const AgendaRulesEditor: React.FC<AgendaRulesEditorProps> = ({ agenda, onSaved, onDirtyChange }) => {
  const [rows, setRows] = useState<RuleRow[]>(() => (agenda.regras ?? []).map(regraToRow));
  const [baseline, setBaseline] = useState(() => JSON.stringify((agenda.regras ?? []).map(regraToRow)));
  useDirtyReport(JSON.stringify(rows) !== baseline, onDirtyChange);
  const [bulkDays, setBulkDays] = useState<number[]>([1, 2, 3, 4, 5]);
  const [bulkStart, setBulkStart] = useState("08:00");
  const [bulkEnd, setBulkEnd] = useState("12:00");
  const [saving, setSaving] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const { showAlert, alertModal } = useAlert();

  const rowErrors = useMemo(() => rows.map(validateRuleRow), [rows]);
  const overlaps = useMemo(() => findOverlaps(rows), [rows]);
  const hasErrors = rowErrors.some((e) => Object.keys(e).length > 0);
  const bulkValid = bulkDays.length > 0 && bulkStart < bulkEnd;
  const full = rows.length >= LIMITS.agendaRulesMax;

  const patch = (i: number, p: Partial<RuleRow>) => {
    setServerErrors({});
    setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, ...p } : r)));
  };
  const add = (newRows: RuleRow[]) => {
    setServerErrors({});
    setRows((rs) => [...rs, ...newRows].slice(0, LIMITS.agendaRulesMax));
  };

  const errorFor = (i: number, field: keyof RuleRow) => rowErrors[i][field] ?? serverErrors[`regras.${i}.${field}`];

  const save = async () => {
    if (hasErrors || overlaps.size > 0) return;
    setSaving(true);
    setServerErrors({});
    try {
      const updated = await captacaoService.replaceRegras(agenda.id, rows.map(rowToRegraInput));
      const saved = (updated.regras ?? []).map(regraToRow);
      setRows(saved);
      setBaseline(JSON.stringify(saved));
      onSaved(updated);
      showAlert({ title: "Horários salvos", description: "As janelas de atendimento foram atualizadas.", type: "success" });
    } catch (e) {
      setServerErrors(apiFields(e));
      showAlert({ title: "Não foi possível salvar", description: errorMessage(e), type: "error" });
    } finally {
      setSaving(false);
    }
  };

  const defaults = `${agenda.slotIntervalMinutes} min, ${agenda.slotCapacity} vaga(s) por horário${agenda.dailyCapacity ? `, ${agenda.dailyCapacity} por dia` : ""}`;

  return (
    <div className="space-y-4">
      <ChartCard title="Adicionar em vários dias" description="Cria uma janela semanal para cada dia marcado.">
        <div className="flex flex-wrap items-end gap-3">
          <div>
            <span className={smallLabelCls}>Dias da semana</span>
            <WeekdayPicker label="Dias da semana para adicionar" value={bulkDays} onChange={setBulkDays} />
          </div>
          <div className="w-28">
            <label htmlFor="bulk-start" className={smallLabelCls}>Início</label>
            <input id="bulk-start" type="time" className={fieldCls} value={bulkStart} onChange={(e) => setBulkStart(e.target.value)} />
          </div>
          <div className="w-28">
            <label htmlFor="bulk-end" className={smallLabelCls}>Fim</label>
            <input id="bulk-end" type="time" className={fieldCls} value={bulkEnd} onChange={(e) => setBulkEnd(e.target.value)} />
          </div>
          <Button type="button" variant="outline" className="min-h-[44px] sm:min-h-9" disabled={!bulkValid || full}
            onClick={() => add(bulkDays.map((d) => ({ ...emptyRuleRow("WEEKLY", d), startTime: bulkStart, endTime: bulkEnd })))}>
            <Plus aria-hidden="true" /> Adicionar aos dias
          </Button>
        </div>
      </ChartCard>

      <ChartCard
        title="Janelas de atendimento"
        description={`Campos de intervalo e vagas em branco usam o padrão da agenda (${defaults}). Até ${LIMITS.agendaRulesMax} janelas.`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" disabled={full} onClick={() => add([emptyRuleRow("WEEKLY")])}>
              <Repeat aria-hidden="true" /> Janela semanal
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={full} onClick={() => add([emptyRuleRow("DATE")])}>
              <CalendarDays aria-hidden="true" /> Data específica
            </Button>
          </div>
        }
      >
        {rows.length === 0 ? (
          <p className="text-sm text-slate-600">Nenhuma janela cadastrada: a agenda não oferece horários. Adicione uma janela semanal ou uma data específica.</p>
        ) : (
          <ul className="space-y-2" aria-label="Janelas de atendimento">
            {rows.map((r, i) => {
              const overlap = overlaps.has(i);
              const rowLabel = r.kind === "WEEKLY" ? `semanal de ${WEEKDAYS_LONG[r.weekday]}` : `da data ${r.date || "sem data"}`;
              const rowServerError = serverErrors[`regras.${i}`];
              return (
                <li key={i} className={`rounded-xl border bg-white p-3 space-y-2 ${overlap || rowServerError ? "border-amber-400 bg-amber-50/40" : "border-slate-200"}`}>
                  <div className="flex flex-wrap items-end gap-3">
                    <div>
                      <span className="block text-[11px] font-bold text-slate-600 mb-1">
                        {r.kind === "WEEKLY" ? "Toda semana" : "Data específica"}
                      </span>
                      {r.kind === "WEEKLY" ? (
                        <WeekdayPicker single label={`Dia da janela ${i + 1}`} value={[r.weekday]} onChange={([d]) => patch(i, { weekday: d })} />
                      ) : (
                        <>
                          <label htmlFor={`rule-date-${i}`} className="sr-only">Data da janela {i + 1}</label>
                          <input id={`rule-date-${i}`} type="date" className={`${fieldCls} w-40`} value={r.date}
                            aria-invalid={!!errorFor(i, "date")} aria-describedby={errorFor(i, "date") ? `rule-date-${i}-err` : undefined}
                            onChange={(e) => patch(i, { date: e.target.value })} />
                          {errorFor(i, "date") && <p id={`rule-date-${i}-err`} className={errorCls}>{errorFor(i, "date")}</p>}
                        </>
                      )}
                    </div>
                    {([
                      ["startTime", "Início", "time"],
                      ["endTime", "Fim", "time"],
                      ["slotIntervalMinutes", "Intervalo (min)", "num"],
                      ["slotCapacity", "Vagas/horário", "num"],
                      ["dailyCapacity", "Vagas/dia", "num"],
                    ] as const).map(([field, label, kind]) => {
                      const id = `rule-${field}-${i}`;
                      const err = errorFor(i, field);
                      const placeholder = field === "slotIntervalMinutes" ? String(agenda.slotIntervalMinutes)
                        : field === "slotCapacity" ? String(agenda.slotCapacity)
                        : field === "dailyCapacity" ? (agenda.dailyCapacity ? String(agenda.dailyCapacity) : "Sem limite") : undefined;
                      return (
                        <div key={field} className={kind === "time" ? "w-28" : "w-32"}>
                          <label htmlFor={id} className={smallLabelCls}>{label}</label>
                          <input id={id} type={kind === "time" ? "time" : "text"} inputMode={kind === "num" ? "numeric" : undefined}
                            className={fieldCls} value={r[field]} placeholder={placeholder}
                            aria-invalid={!!err} aria-describedby={err ? `${id}-err` : undefined}
                            onChange={(e) => patch(i, { [field]: kind === "num" ? e.target.value.replace(/\D/g, "") : e.target.value } as Partial<RuleRow>)} />
                          {err && <p id={`${id}-err`} className={errorCls}>{err}</p>}
                        </div>
                      );
                    })}
                    <Button type="button" variant="ghost" className="min-h-[44px] sm:min-h-9 text-slate-600 hover:text-red-700"
                      aria-label={`Remover janela ${i + 1} (${rowLabel})`}
                      onClick={() => { setServerErrors({}); setRows((rs) => rs.filter((_, idx) => idx !== i)); }}>
                      <Trash2 aria-hidden="true" /> Remover
                    </Button>
                  </div>
                  {(overlap || rowServerError) && (
                    <p className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                      <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                      {rowServerError ?? "Sobrepõe outra janela do mesmo dia. Ajuste os horários ou remova uma delas."}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </ChartCard>

      {overlaps.size > 0 && (
        <p role="alert" className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-2 text-sm text-amber-900">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          Há janelas sobrepostas no mesmo dia. Corrija antes de salvar.
        </p>
      )}
      <Button type="button" onClick={save} disabled={saving || hasErrors || overlaps.size > 0} className="min-h-[44px] sm:min-h-9">
        <Save aria-hidden="true" /> {saving ? "Salvando…" : "Salvar horários"}
      </Button>
      {alertModal}
    </div>
  );
};
