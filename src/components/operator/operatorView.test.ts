import { describe, it, expect } from "vitest";
import { countHistory, describeHistory, filterHistory, waitMinutes, type HistoryItem } from "./operatorView";

const h = (over: Partial<HistoryItem> & { id: number }): HistoryItem => ({ ticket_number: `D${over.id}`, status: "finished", ...over });

describe("describeHistory", () => {
  it("encaminhada (waiting após o operador) com horário e duração", () => {
    const r = describeHistory(h({ id: 1, status: "waiting", _display_status: "step_done", startedAt: "2026-10-19T12:00:00Z", finishedAt: "2026-10-19T12:06:00Z" }));
    expect(r.kind).toBe("ok");
    expect(r.info).toMatch(/^Encaminhado · \d{2}:\d{2} · 6 min$/);
  });
  it("concluída na última etapa", () => {
    expect(describeHistory(h({ id: 2, status: "finished" })).info).toMatch(/^Concluído/);
  });
  it("ausente", () => {
    const r = describeHistory(h({ id: 3, status: "absent", updatedAt: "2026-10-19T12:00:00Z" }));
    expect(r.kind).toBe("aus");
    expect(r.info).toMatch(/^Ausente ao chamado · \d{2}:\d{2}$/);
  });
  it("finalizada com motivo catalogado, sem motivo e inapta", () => {
    expect(describeHistory(h({ id: 4, status: "cancelled", finish_reason: "Usuário desistiu" }))).toMatchObject({ kind: "fin" });
    expect(describeHistory(h({ id: 4, status: "cancelled", finish_reason: "Usuário desistiu" })).info).toMatch(/^Finalizado: usuário desistiu/);
    expect(describeHistory(h({ id: 5, status: "cancelled" })).info).toMatch(/^Finalizado: sem motivo informado/);
    // texto livre: só nas notas (QA F27)
    const livre = h({ id: 6, status: "cancelled", notes: "[01/01/2027 10:00 — Ana]\nobs\n\n[01/01/2027 10:01 — Ana]\n[CANCELADO]: Doador foi embora" });
    expect(describeHistory(livre).info).toMatch(/^Finalizado: doador foi embora/);
    expect(describeHistory(h({ id: 6, status: "unfit" })).info).toMatch(/^Finalizado: inapto/);
  });
});

describe("filterHistory / countHistory", () => {
  const items = [
    h({ id: 1, status: "waiting", _display_status: "step_done", customer_name: "Bruno Farias" }),
    h({ id: 2, status: "absent", customer_name: "Juliana Prado" }),
    h({ id: 3, status: "cancelled", customer_name: "Marcos" }),
    h({ id: 4, status: "finished", customer_name: "Patrícia" }),
  ];
  it("conta por resultado", () => {
    expect(countHistory(items, "todos")).toBe(4);
    expect(countHistory(items, "ok")).toBe(2);
    expect(countHistory(items, "aus")).toBe(1);
    expect(countHistory(items, "fin")).toBe(1);
  });
  it("filtra por resultado e por busca (senha ou nome, sem diferenciar caixa)", () => {
    expect(filterHistory(items, "aus", "").map((x) => x.id)).toEqual([2]);
    expect(filterHistory(items, "todos", "d1").map((x) => x.id)).toEqual([1]);
    expect(filterHistory(items, "todos", "  juliana ").map((x) => x.id)).toEqual([2]);
    expect(filterHistory(items, "ok", "juliana")).toEqual([]);
  });
});

describe("waitMinutes", () => {
  it("minutos inteiros, nunca negativos", () => {
    const now = Date.parse("2026-10-19T12:10:30Z");
    expect(waitMinutes("2026-10-19T12:00:00Z", now)).toBe(10);
    expect(waitMinutes("2026-10-19T12:20:00Z", now)).toBe(0);
    expect(waitMinutes(undefined, now)).toBe(0);
  });
});
