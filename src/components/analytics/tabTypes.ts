import type { AnalyticsFilterParams } from "@/services/analyticsService";

export interface AnalyticsTabProps {
  params: AnalyticsFilterParams;
  /** Chave estável dos parâmetros (para refazer fetch). */
  paramsKey: string;
  /** false quando os filtros são inválidos: não consulta a API. */
  valid: boolean;
  /** Informa ao painel opções da aba (granularidade/métrica) para o export refletir a tela. */
  onExportExtra?: (extra: ExportExtra) => void;
}

export interface ExportExtra {
  granularity?: "day" | "week" | "month";
  metric?: "issued" | "called" | "finished";
}
