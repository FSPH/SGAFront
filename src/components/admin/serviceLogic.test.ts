import { describe, it, expect } from "vitest";
import { cleanReasons, joinPriorityCodes, normalModeLabel, parsePriorityCodes, priorityWarning, reasonsChanged, reasonsError, roomsOfService, roomsSummary, toggleNotice } from "./serviceLogic";

describe("reasonsChanged", () => {
  const loaded = [{ id: 1, label: "Desistiu" }, { id: 2, label: "Inapto" }];
  it("lista igual (até com espaços extras e motivos em branco) não mudou", () => {
    expect(reasonsChanged([], [])).toBe(false);
    expect(reasonsChanged([], [{ label: "   " }])).toBe(false);
    expect(reasonsChanged(loaded, [{ id: 1, label: " Desistiu " }, { id: 2, label: "Inapto" }, { label: "" }])).toBe(false);
  });
  it("incluir, remover, renomear ou reordenar mudou", () => {
    expect(reasonsChanged([], [{ label: "Novo" }])).toBe(true);
    expect(reasonsChanged(loaded, [...loaded, { label: "Outro" }])).toBe(true);
    expect(reasonsChanged(loaded, [loaded[0]])).toBe(true);
    expect(reasonsChanged(loaded, [{ id: 1, label: "Desistência" }, loaded[1]])).toBe(true);
    expect(reasonsChanged(loaded, [loaded[1], loaded[0]])).toBe(true);
  });
});

describe("serviceLogic", () => {
  it("modo normal e resumo de salas", () => {
    expect(normalModeLabel({ allow_normal: true })).toBe("Permitido");
    expect(normalModeLabel({ allow_normal: false })).toBe("Só prioridades");
    expect(roomsSummary([])).toBe("Nenhuma sala");
    expect(roomsSummary(["A"])).toBe("1 sala: A");
    expect(roomsSummary(["A", "B", "C"])).toBe("3 salas: A, B…");
  });
  it("salas do serviço", () => {
    const rooms = [{ id: 1, services: [{ id: 5 }] }, { id: 2, services: [] }, { id: 3 }] as never;
    expect(roomsOfService(rooms, 5).map((r) => r.id)).toEqual([1]);
  });
  it("códigos de prioridade", () => {
    expect(parsePriorityCodes(" A, B ,,C")).toEqual(["A", "B", "C"]);
    expect(parsePriorityCodes(null)).toEqual([]);
    expect(joinPriorityCodes(["A", "B"])).toBe("A,B");
    expect(joinPriorityCodes([])).toBeNull();
  });
  it("aviso de prioridades", () => {
    expect(priorityWarning(true, 0)).toMatch(/só senhas comuns/);
    expect(priorityWarning(false, 0)).toMatch(/só prioridades/);
    expect(priorityWarning(false, 2)).toBeNull();
  });
  it("motivos: limpa, recusa repetido e comprido", () => {
    expect(cleanReasons([{ label: "  Desistiu   hoje " }, { label: " " }])).toEqual([{ label: "Desistiu hoje" }]);
    expect(reasonsError([{ label: "Desistiu" }, { label: " desistiu " }])).toMatch(/repetido/);
    expect(reasonsError([{ label: "x".repeat(101) }])).toMatch(/100/);
    expect(reasonsError(Array.from({ length: 31 }, (_, i) => ({ label: `m${i}` })))).toMatch(/30/);
    expect(reasonsError([{ label: "A" }, { label: "B" }])).toBeNull();
  });
  it("aviso ao ativar/desativar", () => {
    expect(toggleNotice("Doação", false)).toMatch(/desativado.*senhas em andamento/);
    expect(toggleNotice("Doação", true)).toMatch(/ativado/);
  });
});
