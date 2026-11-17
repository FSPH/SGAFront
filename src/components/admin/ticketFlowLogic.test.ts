import { describe, it, expect } from "vitest";
import {
  canMove, validateReason, normalizeText, compactTicketKey, stripLeadingZeros, matchesTicketNumber, matchesSearch, filterTickets, splitHighlight, buildFlowGroups, countByStatus, formatElapsed, ticketTimer, moveErrorMessage, GENERIC_ERROR, operatorLosesTicket, shouldRefetchOnError, sortActiveTickets, statusLabel,
  sortTickets, waitSeverity, WAIT_WARN_MINUTES, WAIT_CRITICAL_MINUTES, pageView, nextLimit, columnKey, parseViewMode, loadViewMode, saveViewMode,
} from "./ticketFlowLogic";
import type { ActiveTicketDTO } from "@/services/adminService";

const step = { step: 2, name: "X" };

describe("canMove", () => {
  it("bloqueia voltar sem etapa anterior e pular sem próxima, com motivo", () => {
    expect(canMove({ prev_step: null, next_step: step }, "back")).toEqual({ allowed: false, reason: expect.stringMatching(/primeira/) });
    expect(canMove({ prev_step: step, next_step: null }, "forward")).toEqual({ allowed: false, reason: expect.stringMatching(/última/) });
  });
  it("permite quando há etapa de destino", () => {
    expect(canMove({ prev_step: step, next_step: step }, "back").allowed).toBe(true);
    expect(canMove({ prev_step: step, next_step: step }, "forward").allowed).toBe(true);
  });
});

describe("validateReason", () => {
  it("exige 5..120 caracteres após trim", () => {
    expect(validateReason("    ab  ").valid).toBe(false);
    expect(validateReason("").error).toMatch(/mínimo 5/);
    expect(validateReason("  abcde ")).toEqual({ valid: true, trimmed: "abcde", error: null });
    expect(validateReason("a".repeat(120)).valid).toBe(true);
    expect(validateReason("a".repeat(121)).error).toMatch(/máximo 120/);
  });
});

describe("mensagens e regras", () => {
  it("mapeia códigos e cai no genérico", () => {
    expect(moveErrorMessage("STALE_STEP")).toMatch(/mudou de etapa/);
    expect(moveErrorMessage("TARGET_STEP_UNREACHABLE")).toMatch(/sala/);
    expect(moveErrorMessage("NOPE")).toBe(GENERIC_ERROR);
    expect(moveErrorMessage(undefined)).toBe(GENERIC_ERROR);
  });
  it("aviso de operador só para called/in_service/paused", () => {
    expect(["waiting", "called", "in_service", "paused"].map(operatorLosesTicket)).toEqual([false, true, true, true]);
  });
  it("refetch em STALE_STEP/INVALID_TICKET_STATUS, não em 422", () => {
    expect(shouldRefetchOnError("STALE_STEP")).toBe(true);
    expect(shouldRefetchOnError("INVALID_TICKET_STATUS")).toBe(true);
    expect(shouldRefetchOnError("TARGET_STEP_UNREACHABLE")).toBe(false);
  });
  it("statusLabel traduz e preserva desconhecidos", () => {
    expect(statusLabel("in_service")).toBe("Em atendimento");
    expect(statusLabel("zzz")).toBe("zzz");
  });
  it("ordena por fluxo, etapa e emissão", () => {
    const mk = (id: number, wf: string, cs: number, at: string) => ({ id, workflow_name: wf, current_step: cs, created_at: at }) as ActiveTicketDTO;
    const out = sortActiveTickets([mk(1, "B", 1, "2025-01-01"), mk(2, "A", 2, "2025-01-01"), mk(3, "A", 1, "2025-01-02"), mk(4, "A", 1, "2025-01-01")]);
    expect(out.map((t) => t.id)).toEqual([4, 3, 2, 1]);
  });
});

describe("ordenação, limiar, paginação e preferência", () => {
  const mk = (id: number, created_at: string | null) => ({ id, created_at, workflow_name: "F", current_step: 1 }) as ActiveTicketDTO;
  it("sortTickets: oldest/newest por created_at com desempate por id", () => {
    const l = [mk(1, "2025-01-02"), mk(2, "2025-01-01"), mk(3, "2025-01-01")];
    expect(sortTickets(l, "oldest").map((t) => t.id)).toEqual([2, 3, 1]);
    expect(sortTickets(l, "newest").map((t) => t.id)).toEqual([1, 3, 2]);
    expect(sortTickets(l, "stage").map((t) => t.id)).toEqual([2, 3, 1]);
    expect(l.map((t) => t.id)).toEqual([1, 2, 3]); // não muta
  });
  it("waitSeverity: só aguardando e estritamente acima dos limiares", () => {
    const now = Date.parse("2025-01-01T12:00:00Z");
    const at = (min: number, status = "waiting") => ({ status, created_at: new Date(now - min * 60000).toISOString() });
    expect(WAIT_WARN_MINUTES).toBe(30);
    expect(waitSeverity(at(30), now)).toBe("normal");
    expect(waitSeverity(at(30.5), now)).toBe("warn");
    expect(waitSeverity(at(WAIT_CRITICAL_MINUTES), now)).toBe("warn");
    expect(waitSeverity(at(WAIT_CRITICAL_MINUTES + 1), now)).toBe("critical");
    expect(waitSeverity(at(500, "in_service"), now)).toBe("normal");
    expect(waitSeverity({ status: "waiting", created_at: null }, now)).toBe("normal");
  });
  it("pageView/nextLimit: lote, restantes, menos e busca mostra tudo", () => {
    expect(pageView(200, undefined, 15)).toEqual({ shown: 15, remaining: 185, canMore: true, canLess: false });
    expect(pageView(200, nextLimit(undefined, 15), 15)).toMatchObject({ shown: 30, remaining: 170, canLess: true });
    expect(pageView(20, 45, 15)).toMatchObject({ shown: 20, remaining: 0, canMore: false, canLess: true });
    expect(pageView(10, undefined, 15)).toMatchObject({ shown: 10, canMore: false, canLess: false });
    expect(pageView(200, 15, 15, true)).toEqual({ shown: 200, remaining: 0, canMore: false, canLess: false });
    expect(columnKey("w1", null)).toBe("w1|none");
  });
  it("parseViewMode/load/save: padrão kanban, tolera storage com erro", () => {
    expect(parseViewMode("list")).toBe("list");
    expect(parseViewMode("x")).toBe("kanban");
    expect(parseViewMode(null)).toBe("kanban");
    saveViewMode("list");
    expect(loadViewMode()).toBe("list");
    window.localStorage.clear();
  });
});

const T = (o: Partial<ActiveTicketDTO>) => ({
  id: 1, ticket_number: "A001", status: "waiting", service_name: "Consulta Geral", room_name: "Sala 1", operator_name: "Ana Paula",
  workflow_id: 1, workflow_name: "Fluxo", current_step: 2, current_step_name: "Triagem", prev_step: { step: 1, name: "Recepção" },
  next_step: { step: 3, name: "Coleta" }, created_at: null, called_at: null, started_at: null, paused_at: null, ...o,
}) as ActiveTicketDTO;

describe("busca", () => {
  it("normaliza acentos, caixa e espaços", () => {
    expect(normalizeText("  Recepção   ÁREA ")).toBe("recepcao area");
    expect(normalizeText(null)).toBe("");
    expect(compactTicketKey("A - 001")).toBe("a001");
    expect(stripLeadingZeros("a001b0")).toBe("a1b0");
  });
  it("senha: ignora caixa, espaços, hífens e zeros à esquerda", () => {
    expect(matchesTicketNumber("A001", "a1")).toBe(true);
    expect(matchesTicketNumber("A001", "A-001")).toBe(true);
    expect(matchesTicketNumber("A001", " a 0 0 1")).toBe(true);
    expect(matchesTicketNumber("A001", "1")).toBe(true);
    expect(matchesTicketNumber("A001", "b1")).toBe(false);
    expect(matchesTicketNumber("A001", "")).toBe(true);
  });
  it("casa serviço, sala e operador sem acento/caixa", () => {
    const t = T({ service_name: "Radiologia", room_name: "Sala Cirúrgica", operator_name: "José" });
    expect(matchesSearch(t, "radio")).toBe(true);
    expect(matchesSearch(t, "cirurgica")).toBe(true);
    expect(matchesSearch(t, "jose")).toBe(true);
    expect(matchesSearch(t, "zzz")).toBe(false);
    expect(matchesSearch(T({ room_name: null, operator_name: null }), "sala")).toBe(false);
  });
  it("filterTickets: vazio devolve a mesma lista", () => {
    const list = [T({ id: 1 }), T({ id: 2, ticket_number: "B010" })];
    expect(filterTickets(list, "  ")).toBe(list);
    expect(filterTickets(list, "b10").map((t) => t.id)).toEqual([2]);
  });
  it("splitHighlight destaca a 1ª ocorrência", () => {
    expect(splitHighlight("Recepção", "cep")).toEqual([{ text: "Re", match: false }, { text: "cep", match: true }, { text: "ção", match: false }]);
    expect(splitHighlight("Recepção", "cepcao")).toEqual([{ text: "Re", match: false }, { text: "cepção", match: true }]);
    expect(splitHighlight("A001", "zz")).toEqual([{ text: "A001", match: false }]);
    expect(splitHighlight("A001", "")).toEqual([{ text: "A001", match: false }]);
  });
});

describe("agrupamento e tempos", () => {
  it("cria colunas por etapa (inclui prev/next) e distribui as senhas visíveis", () => {
    const all = [T({ id: 1 }), T({ id: 2, current_step: 1, current_step_name: "Recepção", prev_step: null })];
    const groups = buildFlowGroups(all, [all[0]], false);
    expect(groups).toHaveLength(1);
    expect(groups[0].columns.map((c) => [c.step, c.name, c.tickets.length])).toEqual([[1, "Recepção", 0], [2, "Triagem", 1], [3, "Coleta", 0]]);
  });
  it("com busca ativa esconde fluxos sem resultado", () => {
    const a = T({ id: 1 });
    const b = T({ id: 2, workflow_id: 2, workflow_name: "Outro" });
    expect(buildFlowGroups([a, b], [a], true).map((g) => g.name)).toEqual(["Fluxo"]);
    expect(buildFlowGroups([a, b], [a], false).map((g) => g.name)).toEqual(["Fluxo", "Outro"]);
  });
  it("conta por status", () => {
    expect(countByStatus([{ status: "waiting" }, { status: "waiting" }, { status: "called" }])).toEqual({ waiting: 2, called: 1 });
  });
  it("formatElapsed", () => {
    expect(formatElapsed(0.4)).toBe("menos de 1 min");
    expect(formatElapsed(12.9)).toBe("12 min");
    expect(formatElapsed(65)).toBe("1h 05min");
    expect(formatElapsed(120)).toBe("2h");
  });
  it("ticketTimer usa a data do status e cai para emissão", () => {
    const now = new Date("2025-01-01T12:00:00Z").getTime();
    expect(ticketTimer(T({ status: "waiting", created_at: "2025-01-01T11:30:00Z" }), now)?.label).toBe("Na fila há 30 min");
    expect(ticketTimer(T({ status: "in_service", started_at: "2025-01-01T11:50:00Z" }), now)?.label).toBe("Atendendo há 10 min");
    expect(ticketTimer(T({ status: "called", called_at: null, created_at: "2025-01-01T11:00:00Z" }), now)?.label).toBe("Na fila há 1h");
    expect(ticketTimer(T({ status: "waiting", created_at: null }), now)).toBeNull();
  });
});
