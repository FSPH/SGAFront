import React, { useCallback, useMemo, useState } from "react";
import { Download, Printer } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { analyticsService } from "@/services/analyticsService";
import { AnalyticsFilters } from "./AnalyticsFilters";
import { defaultFilters, periodLabel, toApiParams, validateFilters, type AnalyticsFilterState } from "./filterState";
import { OverviewTab } from "./OverviewTab";
import { OperatorsTab } from "./OperatorsTab";
import { PerformanceTab } from "./PerformanceTab";
import { DemandTab } from "./DemandTab";
import { SlaTab } from "./SlaTab";
import { TargetsEditor } from "./TargetsEditor";
import type { ExportExtra } from "./tabTypes";

interface Option { id?: number; name: string }
interface AnalyticsPanelProps {
  units: Option[];
  services: Option[];
}

type SubTab = "overview" | "performance" | "operators" | "demand" | "sla" | "targets";
const EXPORTABLE: Partial<Record<SubTab, "performance" | "demand" | "sla">> = {
  performance: "performance", demand: "demand", sla: "sla",
};

const subTriggerCls =
  "data-[state=active]:bg-primary data-[state=active]:text-primary-foreground data-[state=active]:shadow-none px-3.5 h-[34px] rounded-full flex-shrink-0 text-[13px] font-bold text-slate-700 min-h-[34px] flex-none";

export const AnalyticsPanel: React.FC<AnalyticsPanelProps> = ({ units, services }) => {
  const [filters, setFilters] = useState<AnalyticsFilterState>(() => defaultFilters());
  const [sub, setSub] = useState<SubTab>("overview");
  const [exporting, setExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const errors = validateFilters(filters);
  const valid = errors.length === 0;
  const params = useMemo(() => toApiParams(filters), [filters]);
  const paramsKey = useMemo(() => JSON.stringify(params), [params]);
  const [exportExtra, setExportExtra] = useState<ExportExtra>({});
  const handleExportExtra = useCallback((e: ExportExtra) => setExportExtra((prev) => ({ ...prev, ...e })), []);
  const tabProps = { params, paramsKey, valid, onExportExtra: handleExportExtra };
  const exportReport = EXPORTABLE[sub];

  const doExport = async () => {
    if (!exportReport || !valid) return;
    setExporting(true);
    setExportError(null);
    try {
      const extra = exportReport === "performance" ? { granularity: exportExtra.granularity }
        : exportReport === "demand" ? { metric: exportExtra.metric } : {};
      await analyticsService.exportCsv(exportReport, params, extra);
    } catch (e) {
      setExportError(e instanceof Error ? e.message : "Falha ao exportar.");
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="space-y-4 analytics-root">
      <Tabs value={sub} onValueChange={(v) => setSub(v as SubTab)} className="space-y-4">
        <div className="no-print flex flex-wrap items-center justify-between gap-2">
          <p className="text-xs text-muted-foreground" data-testid="analytics-period">Período: {periodLabel(filters)}</p>
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-2">
            <TabsList className="h-auto w-fit max-w-full flex-wrap justify-start gap-0 overflow-visible rounded-full border border-input bg-white p-[3px]">
              <TabsTrigger value="overview" className={subTriggerCls}>Visão geral</TabsTrigger>
              <TabsTrigger value="performance" className={subTriggerCls}>Desempenho</TabsTrigger>
              <TabsTrigger value="operators" className={subTriggerCls}>Operadores</TabsTrigger>
              <TabsTrigger value="demand" className={subTriggerCls}>Demanda</TabsTrigger>
              <TabsTrigger value="sla" className={subTriggerCls}>SLA</TabsTrigger>
              <TabsTrigger value="targets" className={subTriggerCls}>Metas</TabsTrigger>
            </TabsList>
            <Button type="button" variant="outline" className="h-[34px] rounded-full text-[13px] font-bold" disabled={!exportReport || !valid || exporting}
              title={exportReport ? undefined : "Disponível nas abas Desempenho, Demanda e SLA"} onClick={doExport}>
              <Download aria-hidden="true" /> {exporting ? "Exportando…" : "Exportar CSV"}
            </Button>
            <Button type="button" variant="outline" className="h-[34px] rounded-full text-[13px] font-bold" onClick={() => window.print()}>
              <Printer aria-hidden="true" /> Imprimir
            </Button>
          </div>
        </div>
        {exportError && <p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-2 text-sm text-red-800 no-print">{exportError}</p>}

        <AnalyticsFilters value={filters} onChange={setFilters} units={units} services={services} />
        <p className="-mt-2 text-xs leading-relaxed text-muted-foreground">
          Todos os números seguem os filtros acima. <strong>Espera:</strong> da emissão da senha até o chamado. <strong>Atendimento:</strong> do chamado até encaminhar ou finalizar. <strong>Meta de espera:</strong> o SLA definido em cada serviço.
        </p>

        <TabsContent value="overview"><OverviewTab {...tabProps} /></TabsContent>
        <TabsContent value="performance"><PerformanceTab {...tabProps} /></TabsContent>
        <TabsContent value="operators"><OperatorsTab {...tabProps} /></TabsContent>
        <TabsContent value="demand"><DemandTab {...tabProps} /></TabsContent>
        <TabsContent value="sla"><SlaTab {...tabProps} /></TabsContent>
        <TabsContent value="targets"><TargetsEditor units={units} services={services} /></TabsContent>
      </Tabs>
    </div>
  );
};
