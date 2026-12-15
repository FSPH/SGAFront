import React, { useMemo, useState } from "react";
import { useDirtyReport } from "./useDirtyReport";
import { AlertTriangle, CalendarDays, Repeat, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ChartCard } from "@/components/analytics/ChartCard";
import { useAlert } from "@/hooks/useAlert";
import { captacaoService } from "@/services/captacaoService";
import { LIMITS, type Agenda } from "@/shared/captacao";
import {
  apiFields, emptyRuleRow, errorMessage, expandRows, expandedCount, findOverlaps, groupRegras, ruleRowLabel, validateRuleRow, type RuleRow,
} from "./captacaoLogic";
import { errorCls, fieldCls, smallLabelCls } from "./fieldStyles";
import { WeekdayPicker } from "./WeekdayPicker";

interface AgendaRulesEditorProps {
  agenda: Agenda;
  onSaved: (agenda: Agenda) => void;
  /** Avisa o pai quando há linhas não salvas. */
  onDirtyChange?: (dirty: boolean) => void;
}

/**
 * Janelas de atendimento. Uma janela semanal vale para vários dias da semana de uma vez (mesmo horário,
 * intervalo e vagas); ao salvar vira uma regra por dia, e ao carregar regras iguais se juntam numa janela.
 * Para um dia com horário diferente, crie outra janela marcando só aquele dia (ou use "Data específica").
 */
export const AgendaRulesEditor: React.FC<AgendaRulesEditorProps> = ({ agenda, onSaved, onDirtyChange }) => {
  const [rows, setRows] = useState<RuleRow[]>(() => groupRegras(agenda.regras ?? []));
  const [baseline, setBaseline] = useState(() => JSON.stringify(groupRegras(agenda.regras ?? [])));
  useDirtyReport(JSON.stringify(rows) !== baseline, onDirtyChange);
  const [saving, setSaving] = useState(false);
  const [serverErrors, setServerErrors] = useState<Record<string, string>>({});
  const { showAlert, alertModal } = useAlert();

  const rowErrors = useMemo(() => rows.map(validateRuleRow), [rows]);
  const overlaps = useMemo(() => findOverlaps(rows), [rows]);
  const total = useMemo(() => expandedCount(rows), [rows]);
  const hasErrors = rowErrors.some((e) => Object.keys(e).length > 0);
  const tooMany = total > LIMITS.agendaRulesMax;
  const full = total >= LIMITS.agendaRulesMax;

  const patch = (i: number, p: Partial<RuleRow>) => {
    setServerErrors({});
    setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, ...p } : r)));
  };
  const add = (row: RuleRow) => {
    setServerErrors({});
    setRows((rs) => [...rs, row]);
  };

  // Os erros do back usam o índice da regra expandida (uma por dia), que não é o da janela: vão para o resumo.
  const errorFor = (i: number, field: keyof RuleRow) => rowErrors[i][field];

  const save = async () => {
    if (hasErrors || overlaps.size > 0 || tooMany) return;
    setSaving(true);
    setServerErrors({});
    try {
      const updated = await captacaoService.replaceRegras(agenda.id, expandRows(rows));
      const saved = groupRegras(updated.regras ?? []);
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

  const defaults = `${agenda.slotCapacity} vaga(s) por horário${agenda.dailyCapacity ? `, ${agenda.dailyCapacity} por dia` : ""}`;
  const serverGeneral = Object.values(serverErrors);

  return (
    <div className="space-y-4">
      <ChartCard
        title="Janelas de atendimento"
        description={`Cada janela vale para os dias marcados e tem o seu intervalo entre horários. Vagas em branco usam o padrão da agenda (${defaults}). Até ${LIMITS.agendaRulesMax} regras (uma por dia).`}
        actions={
          <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" size="sm" disabled={full} onClick={() => add(emptyRuleRow("WEEKLY"))}>
              <Repeat aria-hidden="true" /> Janela semanal
            </Button>
            <Button type="button" variant="outline" size="sm" disabled={full} onClick={() => add(emptyRuleRow("DATE"))}>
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
              const rowLabel = ruleRowLabel(r);
              return (
                <li key={i} className={`rounded-xl border bg-white p-3 space-y-2 ${overlap ? "border-amber-400 bg-amber-50/40" : "border-slate-200"}`}>
                  <div className="flex flex-wrap items-end gap-3">
                    <div>
                      <span className="block text-[11px] font-bold text-slate-600 mb-1">
                        {r.kind === "WEEKLY" ? "Toda semana, nos dias" : "Data específica"}
                      </span>
                      {r.kind === "WEEKLY" ? (
                        <>
                          <WeekdayPicker label={`Dias da janela ${i + 1}`} value={r.weekdays} onChange={(weekdays) => patch(i, { weekdays })}
                            invalid={!!errorFor(i, "weekdays")} describedBy={errorFor(i, "weekdays") ? `rule-weekdays-${i}-err` : undefined} />
                          {errorFor(i, "weekdays") && <p id={`rule-weekdays-${i}-err`} className={errorCls}>{errorFor(i, "weekdays")}</p>}
                        </>
                      ) : (
                        <div className="flex flex-wrap items-end gap-2">
                          <div>
                            <label htmlFor={`rule-date-${i}`} className={smallLabelCls}>De</label>
                            <input id={`rule-date-${i}`} type="date" className={`${fieldCls} w-40`} value={r.date}
                              aria-invalid={!!errorFor(i, "date")} aria-describedby={errorFor(i, "date") ? `rule-date-${i}-err` : undefined}
                              onChange={(e) => patch(i, { date: e.target.value, dateTo: r.dateTo || e.target.value })} />
                            {errorFor(i, "date") && <p id={`rule-date-${i}-err`} className={errorCls}>{errorFor(i, "date")}</p>}
                          </div>
                          <div>
                            <label htmlFor={`rule-dateto-${i}`} className={smallLabelCls}>Até</label>
                            <input id={`rule-dateto-${i}`} type="date" className={`${fieldCls} w-40`} value={r.dateTo || r.date}
                              min={r.date || undefined}
                              aria-invalid={!!errorFor(i, "dateTo")} aria-describedby={errorFor(i, "dateTo") ? `rule-dateto-${i}-err` : undefined}
                              onChange={(e) => patch(i, { dateTo: e.target.value })} />
                            {errorFor(i, "dateTo") && <p id={`rule-dateto-${i}-err`} className={errorCls}>{errorFor(i, "dateTo")}</p>}
                          </div>
                        </div>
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
                      const placeholder = field === "slotCapacity" ? String(agenda.slotCapacity)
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
                  {overlap && (
                    <p className="flex items-center gap-1.5 text-xs font-bold text-amber-900">
                      <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" />
                      Sobrepõe outra janela em algum dia. Ajuste os dias, os horários ou remova uma delas.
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
      {tooMany && (
        <p role="alert" className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-2 text-sm text-amber-900">
          <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          As janelas geram {total} regras (uma por dia); o máximo é {LIMITS.agendaRulesMax}. Remova dias ou janelas.
        </p>
      )}
      {serverGeneral.length > 0 && (
        <ul role="alert" className="rounded-lg border border-red-200 bg-red-50 p-2 text-sm text-red-800 list-disc pl-6">
          {serverGeneral.map((m, i) => <li key={i}>{m}</li>)}
        </ul>
      )}
      <Button type="button" onClick={save} disabled={saving || hasErrors || overlaps.size > 0 || tooMany} className="min-h-[44px] sm:min-h-9">
        <Save aria-hidden="true" /> {saving ? "Salvando…" : "Salvar horários"}
      </Button>
      {alertModal}
    </div>
  );
};
