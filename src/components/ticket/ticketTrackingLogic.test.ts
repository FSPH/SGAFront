import { describe, it, expect } from "vitest";
import { headline, isActiveNow, issuedAt, peopleAhead, shouldVibrate, showQueue, statusLabel } from "./ticketTrackingLogic";
import type { TicketTracking } from "@/shared/ticketTracking";

const t = (o: Partial<TicketTracking> = {}): TicketTracking => ({ id: 1, ticket_number: "DS-019", status: "waiting", createdAt: "2026-12-02T13:12:00Z", queue: { ahead: 2, line: [{ position: 3, ticketNumber: "DS-019", mine: true }], more: 0, waiting_total: 9, current: null }, ...o });

describe("ticketTrackingLogic", () => {
  it("rótulos e títulos", () => {
    expect(statusLabel("called")).toBe("Sendo chamado");
    expect(statusLabel("outro")).toBe("outro");
    expect(headline("called")).toBe("Você está sendo chamado!");
    expect(headline("waiting")).toBe("Sua senha");
    expect(headline("finished")).toBe("Atendimento finalizado");
    expect(isActiveNow("in_service")).toBe(true);
    expect(isActiveNow("waiting")).toBe(false);
  });
  it("vibra só ao virar chamada", () => {
    expect(shouldVibrate(null, "called")).toBe(true);
    expect(shouldVibrate("waiting", "called")).toBe(true);
    expect(shouldVibrate("called", "called")).toBe(false);
    expect(shouldVibrate("waiting", "waiting")).toBe(false);
    expect(shouldVibrate("called", "in_service")).toBe(false);
  });
  it("pessoas na frente e fila", () => {
    expect(peopleAhead(t())).toBe(2);
    expect(peopleAhead(t({ status: "called" }))).toBe(0);
    expect(showQueue(t())).toBe(true);
    expect(showQueue(t({ status: "called" }))).toBe(false);
  });
  it("data de emissão", () => {
    expect(issuedAt("lixo")).toBe("–");
    expect(issuedAt("2026-12-02T13:12:00Z")).toMatch(/^\d{2}\/\d{2} · \d{2}:\d{2}$/);
  });
});
