import { describe, it, expect } from "vitest";
import { diagramKpis, formatMin, funnelWidths, percent, waitTone } from "./workflowDiagramLogic";
import type { WorkflowDiagram } from "@/shared/workflowDiagram";

const base: WorkflowDiagram = {
  workflowId: 1, name: "F", serviceName: "S", period: "today", from: "", to: "", truncated: false,
  entries: 100, concluded: 80, exitedBefore: 6, absent: 4, inProgress: 10, avgTotalMin: 31.4,
  steps: [
    { order: 1, name: "Recepção", rooms: [], waitAvgMin: 6, waitP90Min: 11, serviceAvgMin: 4, queue: 3, serving: 2, exited: 1, exitReasons: [], absent: 1, bottleneck: false },
    { order: 2, name: "Coleta", rooms: [], waitAvgMin: 22, waitP90Min: null, serviceAvgMin: 11, queue: 0, serving: 0, exited: 0, exitReasons: [], absent: 0, bottleneck: true },
  ],
};

describe("workflowDiagramLogic", () => {
  it("formata minutos", () => {
    expect(formatMin(null)).toBe("–");
    expect(formatMin(5.6)).toBe("6 min");
    expect(formatMin(65)).toBe("1 h 05");
  });
  it("cor da espera", () => {
    expect([null, 3, 10, 19.9, 20, 45].map(waitTone)).toEqual(["none", "ok", "warn", "warn", "bad", "bad"]);
  });
  it("percentual", () => {
    expect(percent(1, 3)).toBe("33%");
    expect(percent(5, 0)).toBe("0%");
  });
  it("KPIs: maior espera em alerta a partir de 20 min; saídas em alerta acima de 8%", () => {
    const k = diagramKpis(base);
    expect(k[0]).toMatchObject({ value: "31 min" });
    expect(k[2]).toMatchObject({ value: "Coleta", alert: true });
    expect(k[3]).toMatchObject({ value: "10", alert: true });
    const calm = diagramKpis({ ...base, exitedBefore: 2, absent: 1, steps: [{ ...base.steps[0], bottleneck: true }] });
    expect(calm[2].alert).toBe(false);
    expect(calm[3].alert).toBe(false);
    expect(diagramKpis({ ...base, steps: [] })[2]).toMatchObject({ value: "–" });
  });
  it("funil soma 100% quando tudo está classificado", () => {
    expect(funnelWidths(base).reduce((a, b) => a + b, 0)).toBeCloseTo(100);
    expect(funnelWidths({ ...base, entries: 0, concluded: 0, exitedBefore: 0, absent: 0, inProgress: 0 })).toEqual([0, 0, 0, 0]);
  });
});
