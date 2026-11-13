import { describe, it, expect, vi, afterEach } from "vitest";

vi.mock("@/utils/thermalTicket", async (orig) => ({
  ...(await orig<typeof import("@/utils/thermalTicket")>()),
  printThermalHTML: vi.fn(),
}));

import { printThermalHTML } from "@/utils/thermalTicket";
import { priorityLabel, printIssuedTicket } from "./ticketPrint";

afterEach(() => vi.resetAllMocks());

const ticket = { id: 5, ticketNumber: "A001P", isPriority: true, priorityType: "IDOSO", serviceName: "Doação" };

describe("ticketPrint", () => {
  it("priorityLabel", () => {
    expect(priorityLabel({ isPriority: true, priorityType: "scheduled" })).toBe("Agendado · Prioritário");
    expect(priorityLabel({ isPriority: true, priorityType: "IDOSO" })).toBe("Prioritário");
    expect(priorityLabel({ isPriority: false, priorityType: null })).toBeNull();
  });

  it("monta o cupom com QR e nome e devolve o resultado da impressora", async () => {
    vi.mocked(printThermalHTML).mockResolvedValue({ success: true });
    expect(await printIssuedTicket(ticket, "Maria")).toEqual({ success: true });
    const html = vi.mocked(printThermalHTML).mock.calls[0][0];
    expect(html).toContain("A001P");
    expect(html).toContain("Maria");
    expect(html).toContain("<svg");
  });

  it("falha da impressora ou exceção viram erro sem lançar", async () => {
    vi.mocked(printThermalHTML).mockResolvedValueOnce({ success: false });
    expect(await printIssuedTicket(ticket)).toEqual({ success: false, error: "Não foi possível imprimir a senha." });
    vi.mocked(printThermalHTML).mockRejectedValueOnce(new Error("x"));
    expect((await printIssuedTicket(ticket)).success).toBe(false);
  });
});
