import { describe, it, expect } from "vitest";
import type { TimelineEventDTO } from "@/shared/types";
import {
  buildLegacyItems, eventLabel, formatElapsedSincePrev, formatMinutes, formatOperator, summaryBadges, toTimelineItems,
} from "./ticketHistoryLogic";

const ev = (p: Partial<TimelineEventDTO>): TimelineEventDTO => ({
  id: 1, event_type: "created", occurred_at: "2026-01-01T10:00:00Z", step: null, step_name: null, room_id: null, room_name: null,
  operator: null, from_status: null, to_status: null, reason: null, elapsed_since_prev_min: null, ...p,
});

describe("ticketHistoryLogic", () => {
  it("formatMinutes: legível e travessão para null", () => {
    expect(formatMinutes(null)).toBe("—");
    expect(formatMinutes(undefined)).toBe("—");
    expect(formatMinutes(NaN)).toBe("—");
    expect(formatMinutes(-3)).toBe("—");
    expect(formatMinutes(0)).toBe("< 1 min");
    expect(formatMinutes(12)).toBe("12 min");
    expect(formatMinutes(12.6)).toBe("13 min");
    expect(formatMinutes(60)).toBe("1h 00min");
    expect(formatMinutes(65)).toBe("1h 05min");
    expect(formatMinutes(135)).toBe("2h 15min");
  });

  it("formatElapsedSincePrev: prefixa + e some quando não há anterior", () => {
    expect(formatElapsedSincePrev(null)).toBe("");
    expect(formatElapsedSincePrev(5)).toBe("+5 min");
    expect(formatElapsedSincePrev(0)).toBe("+< 1 min");
  });

  it("formatOperator: nome ou travessão", () => {
    expect(formatOperator(null)).toBe("—");
    expect(formatOperator({ id: 1, name: "  " })).toBe("—");
    expect(formatOperator({ id: 1, name: "Ana" })).toBe("Ana");
  });

  it("eventLabel: rótulos pt-BR e fallback no código desconhecido", () => {
    expect(eventLabel("created")).toBe("Senha emitida");
    expect(eventLabel("recalled")).toBe("Rechamada");
    expect(eventLabel("lost")).toBe("Perdida (encerrada automaticamente)");
    expect(eventLabel("admin_skipped")).toBe("Pulada pelo admin");
    expect(eventLabel("admin_reverted")).toBe("Retornada pelo admin");
    expect(eventLabel("xyz")).toBe("xyz");
  });

  it("summaryBadges: legacy => estimado; incomplete => parcial", () => {
    expect(summaryBadges(null)).toEqual({ estimated: false, partial: false });
    const base = { started_by: null, finished_by: null, total_wait_min: null, total_service_min: null, total_paused_min: null, total_elapsed_min: null, recalls: 0, transfers: 0, steps: 0 };
    expect(summaryBadges({ ...base, source: "legacy", incomplete: false })).toEqual({ estimated: true, partial: false });
    expect(summaryBadges({ ...base, source: "events", incomplete: true })).toEqual({ estimated: false, partial: true });
  });

  it("toTimelineItems: ordena por hora, mapeia campos e '+X min'", () => {
    const items = toTimelineItems([
      ev({ id: 2, event_type: "called", occurred_at: "2026-01-01T10:12:00Z", elapsed_since_prev_min: 12, operator: { id: 1, name: "Ana" }, room_name: "Sala 1", step_name: "Triagem" }),
      ev({ id: 1 }),
      ev({ id: 3, event_type: "paused", occurred_at: "2026-01-01T10:20:00Z", reason: " almoço ", elapsed_since_prev_min: 8 }),
    ]);
    expect(items.map((i) => i.label)).toEqual(["Senha emitida", "Chamada", "Pausada"]);
    expect(items[0].elapsed).toBe("");
    expect(items[1]).toMatchObject({ elapsed: "+12 min", operator: "Ana", room: "Sala 1", step: "Triagem", estimated: false });
    expect(items[2]).toMatchObject({ reason: "almoço", operator: "—" });
  });

  it("buildLegacyItems: sintetiza marcos disponíveis, estimados, com diferença em minutos", () => {
    const items = buildLegacyItems({ created_at: "2026-01-01T10:00:00Z", called_at: "2026-01-01T10:10:00Z", started_at: null, finished_at: "2026-01-01T11:15:00Z" });
    expect(items.map((i) => i.type)).toEqual(["created", "called", "finished"]);
    expect(items.every((i) => i.estimated)).toBe(true);
    expect(items.map((i) => i.elapsed)).toEqual(["", "+10 min", "+1h 05min"]);
    expect(buildLegacyItems({})).toEqual([]);
  });
});
