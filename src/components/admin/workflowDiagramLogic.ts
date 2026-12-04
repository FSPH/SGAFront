import type { WorkflowDiagram } from "@/shared/workflowDiagram";

/** "6 min", "1 h 05" ou "–" quando não há dado. */
export function formatMin(min: number | null): string {
  if (min === null) return "–";
  const m = Math.round(min);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")}`;
}

/** Cor da espera entre etapas: até 10 min verde, até 20 âmbar, acima vermelho (a legenda do protótipo). */
export function waitTone(min: number | null): "ok" | "warn" | "bad" | "none" {
  if (min === null) return "none";
  if (min < 10) return "ok";
  if (min < 20) return "warn";
  return "bad";
}

/** Percentual inteiro de `n` sobre `total` ("0%" se total = 0). */
export const percent = (n: number, total: number): string => `${total > 0 ? Math.round((n / total) * 100) : 0}%`;

export interface DiagramKpi { label: string; value: string; note: string; alert: boolean }

export function diagramKpis(d: WorkflowDiagram): DiagramKpi[] {
  const left = d.exitedBefore + d.absent;
  const slow = d.steps.find((s) => s.bottleneck);
  return [
    { label: "Tempo total médio", value: formatMin(d.avgTotalMin), note: "da emissão até finalizar", alert: false },
    { label: "Entradas no fluxo", value: d.entries.toLocaleString("pt-BR"), note: "senhas emitidas no período", alert: false },
    { label: "Maior espera", value: slow ? slow.name : "–", note: slow ? `média de ${formatMin(slow.waitAvgMin)} antes da etapa` : "sem dados suficientes", alert: !!slow && (slow.waitAvgMin ?? 0) >= 20 },
    { label: "Saíram antes do fim", value: String(left), note: `${d.exitedBefore} finalizados antes · ${d.absent} ausentes`, alert: d.entries > 0 && left / d.entries > 0.08 },
  ];
}

/** Larguras (%) do funil na ordem Concluíram | Finalizados antes | Ausentes | Em andamento. */
export function funnelWidths(d: WorkflowDiagram): [number, number, number, number] {
  const t = d.entries || 1;
  return [d.concluded, d.exitedBefore, d.absent, d.inProgress].map((n) => (n / t) * 100) as [number, number, number, number];
}
