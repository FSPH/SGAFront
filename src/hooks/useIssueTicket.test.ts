import { describe, it, expect, vi, afterEach } from "vitest";
import { act, renderHook } from "@testing-library/react";

vi.mock("@/services/ticketService", () => ({ ticketService: { createTicket: vi.fn() } }));

import { ticketService } from "@/services/ticketService";
import { useIssueTicket } from "./useIssueTicket";

afterEach(() => vi.resetAllMocks());

const req = { service_id: 1, unit_id: 2, is_priority: false, customer_name: "Maria" };
const issued = { id: 1, ticketNumber: "A001", isPriority: false, priorityType: null, serviceName: "Doação" };

describe("useIssueTicket", () => {
  it("emite a senha e permite limpar", async () => {
    vi.mocked(ticketService.createTicket).mockResolvedValue(issued);
    const { result } = renderHook(() => useIssueTicket());
    await act(async () => { await result.current.issue(req, "Doação"); });
    expect(result.current.ticket).toEqual(issued);
    expect(result.current.generating).toBe(false);
    act(() => result.current.clearTicket());
    expect(result.current.ticket).toBeNull();
  });

  it("erro vira mensagem e não deixa senha", async () => {
    vi.mocked(ticketService.createTicket).mockRejectedValue(new Error("Serviço inativo"));
    const { result } = renderHook(() => useIssueTicket());
    await act(async () => { expect(await result.current.issue(req, "Doação")).toBeNull(); });
    expect(result.current.error).toBe("Serviço inativo");
    expect(result.current.ticket).toBeNull();
  });

  it("ignora duplo clique enquanto gera", async () => {
    let resolve!: (v: typeof issued) => void;
    vi.mocked(ticketService.createTicket).mockReturnValue(new Promise((r) => { resolve = r; }));
    const { result } = renderHook(() => useIssueTicket());
    let first!: Promise<unknown>;
    act(() => { first = result.current.issue(req, "Doação"); });
    expect(result.current.generating).toBe(true);
    await act(async () => { expect(await result.current.issue(req, "Doação")).toBeNull(); });
    expect(ticketService.createTicket).toHaveBeenCalledTimes(1);
    await act(async () => { resolve(issued); await first; });
    expect(result.current.generating).toBe(false);
  });
});
