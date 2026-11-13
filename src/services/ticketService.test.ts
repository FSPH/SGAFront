import { describe, it, expect, vi, afterEach } from "vitest";

vi.mock("@/lib/apiClient", () => ({ apiClient: vi.fn() }));

import { apiClient } from "@/lib/apiClient";
import { ticketService } from "./ticketService";

afterEach(() => vi.resetAllMocks());

describe("ticketService.createTicket", () => {
  it("posta o corpo e adapta a resposta para a senha exibível", async () => {
    vi.mocked(apiClient).mockResolvedValue({ ticket: { id: 9, ticket_number: "A001P" } });
    const t = await ticketService.createTicket({ service_id: 1, unit_id: 2, is_priority: true, priority_type: "IDOSO", customer_name: "Maria" }, "Doação");
    expect(apiClient).toHaveBeenCalledWith("/api/tickets", {
      method: "POST", body: JSON.stringify({ service_id: 1, unit_id: 2, is_priority: true, priority_type: "IDOSO", customer_name: "Maria" }),
    });
    expect(t).toEqual({ id: 9, ticketNumber: "A001P", isPriority: true, priorityType: "IDOSO", serviceName: "Doação" });
  });

  it("senha normal não carrega tipo de prioridade", async () => {
    vi.mocked(apiClient).mockResolvedValue({ ticket: { id: 3, ticket_number: "A002" } });
    const t = await ticketService.createTicket({ service_id: 1, unit_id: 2, is_priority: false, priority_type: "IDOSO" }, "Doação");
    expect(t.priorityType).toBeNull();
    expect(t.isPriority).toBe(false);
  });
});
