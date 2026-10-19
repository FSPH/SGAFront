import React, { useEffect, useState } from "react";
import { Plus, Trash2, Save, CheckCircle2 } from "lucide-react";
import { analyticsService } from "@/services/analyticsService";
import { Button } from "@/components/ui/button";
import { ApiError } from "@/lib/apiClient";
import { AsyncBlock } from "./AsyncBlock";
import { ChartCard } from "./ChartCard";
import { useAnalyticsData } from "./useAnalyticsData";
import { MAX_OVERRIDES, validateTargets, type OverrideRow } from "./targetsLogic";

interface Option { id?: number; name: string }

const fieldCls =
  "w-full min-h-[44px] sm:min-h-[36px] text-sm bg-white border border-slate-300 rounded-lg px-2.5 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600";

export const TargetsEditor: React.FC<{ units: Option[]; services: Option[] }> = ({ units, services }) => {
  const { data, loading, error, reload } = useAnalyticsData((s) => analyticsService.getTargets(s), "targets");
  const [defaultWait, setDefaultWait] = useState<string>("");
  const [rows, setRows] = useState<OverrideRow[]>([]);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (!data) return;
    setDefaultWait(data.defaultWaitMinutes != null ? String(data.defaultWaitMinutes) : "");
    setRows(data.overrides.map((o) => ({ serviceId: o.serviceId ?? null, unitId: o.unitId ?? null, priority: o.priority ?? null, waitMinutes: o.waitMinutes })));
  }, [data]);

  const defaultNum = defaultWait.trim() === "" ? null : Number(defaultWait);
  const errors = validateTargets(defaultNum, rows);
  const patch = (i: number, p: Partial<OverrideRow>) => { setSaved(false); setRows((rs) => rs.map((r, idx) => (idx === i ? { ...r, ...p } : r))); };

  const save = async () => {
    if (errors.length > 0) return;
    setSaving(true);
    setSaveError(null);
    setSaved(false);
    try {
      await analyticsService.updateTargets({
        defaultWaitMinutes: defaultNum,
        overrides: rows.map((r) => ({ serviceId: r.serviceId, unitId: r.unitId, priority: r.priority, waitMinutes: r.waitMinutes as number })),
      });
      setSaved(true);
      reload();
    } catch (e) {
      setSaveError(e instanceof ApiError || e instanceof Error ? e.message : "Não foi possível salvar as metas.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AsyncBlock loading={loading} error={error} onRetry={reload} skeletonClassName="h-64">
      <div className="space-y-4">
        <ChartCard title="Metas de espera (SLA)" description="Prioridade de aplicação: unidade+serviço+prioridade, serviço+prioridade, serviço, meta do cadastro do serviço, meta padrão. Sem meta, a senha fica fora do cálculo de SLA.">
          <div className="max-w-xs">
            <label htmlFor="target-default" className="block text-[11px] font-black uppercase tracking-wider text-slate-600 mb-1">Meta padrão (minutos)</label>
            <input id="target-default" inputMode="numeric" className={fieldCls} value={defaultWait} placeholder="Sem meta padrão"
              onChange={(e) => { setSaved(false); setDefaultWait(e.target.value.replace(/\D/g, "")); }} />
          </div>
          {data && data.services.some((s) => s.slaMinutes != null) && (
            <p className="text-xs text-slate-600">
              Metas do cadastro de serviços: {data.services.filter((s) => s.slaMinutes != null).map((s) => `${s.name} (${s.slaMinutes} min)`).join(", ")}.
            </p>
          )}
        </ChartCard>

        <ChartCard title="Metas específicas" description={`Até ${MAX_OVERRIDES}. Deixe unidade, serviço ou prioridade em branco para valer para todos.`}
          actions={
            <Button type="button" variant="outline" size="sm" disabled={rows.length >= MAX_OVERRIDES}
              onClick={() => { setSaved(false); setRows((r) => [...r, { serviceId: null, unitId: null, priority: null, waitMinutes: null }]); }}>
              <Plus aria-hidden="true" /> Adicionar meta
            </Button>
          }>
          {rows.length === 0 ? (
            <p className="text-sm text-slate-600">Nenhuma meta específica. Use &quot;Adicionar meta&quot; para criar.</p>
          ) : (
            <ul className="space-y-2">
              {rows.map((r, i) => (
                <li key={i} className="grid grid-cols-2 md:grid-cols-5 gap-2 items-end rounded-xl border border-slate-200 bg-white p-3">
                  <div>
                    <label htmlFor={`ov-unit-${i}`} className="block text-[11px] font-bold text-slate-600 mb-1">Unidade</label>
                    <select id={`ov-unit-${i}`} className={fieldCls} value={r.unitId ?? ""} onChange={(e) => patch(i, { unitId: e.target.value ? Number(e.target.value) : null })}>
                      <option value="">Todas</option>
                      {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor={`ov-svc-${i}`} className="block text-[11px] font-bold text-slate-600 mb-1">Serviço</label>
                    <select id={`ov-svc-${i}`} className={fieldCls} value={r.serviceId ?? ""} onChange={(e) => patch(i, { serviceId: e.target.value ? Number(e.target.value) : null })}>
                      <option value="">Todos</option>
                      {services.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label htmlFor={`ov-pri-${i}`} className="block text-[11px] font-bold text-slate-600 mb-1">Prioridade</label>
                    <select id={`ov-pri-${i}`} className={fieldCls} value={r.priority ?? ""} onChange={(e) => patch(i, { priority: e.target.value || null })}>
                      <option value="">Todas</option>
                      <option value="priority">Prioritárias</option>
                      <option value="normal">Normais</option>
                    </select>
                  </div>
                  <div>
                    <label htmlFor={`ov-min-${i}`} className="block text-[11px] font-bold text-slate-600 mb-1">Meta (min)</label>
                    <input id={`ov-min-${i}`} inputMode="numeric" className={fieldCls} value={r.waitMinutes ?? ""}
                      onChange={(e) => patch(i, { waitMinutes: e.target.value === "" ? null : Number(e.target.value.replace(/\D/g, "")) })} />
                  </div>
                  <Button type="button" variant="ghost" className="min-h-[44px] sm:min-h-9" aria-label={`Remover meta específica ${i + 1}`}
                    onClick={() => { setSaved(false); setRows((rs) => rs.filter((_, idx) => idx !== i)); }}>
                    <Trash2 aria-hidden="true" /> Remover
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </ChartCard>

        {errors.length > 0 && (
          <ul role="alert" className="rounded-lg border border-red-200 bg-red-50 p-2 text-xs text-red-800 list-disc pl-6">
            {errors.map((e) => <li key={e}>{e}</li>)}
          </ul>
        )}
        {saveError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-2 text-sm text-red-800">{saveError}</p>}
        {saved && <p role="status" className="flex items-center gap-1.5 text-sm font-bold text-emerald-700"><CheckCircle2 className="w-4 h-4" aria-hidden="true" /> Metas salvas.</p>}
        <Button type="button" onClick={save} disabled={saving || errors.length > 0} className="min-h-[44px] sm:min-h-9">
          <Save aria-hidden="true" /> {saving ? "Salvando…" : "Salvar metas"}
        </Button>
      </div>
    </AsyncBlock>
  );
};
