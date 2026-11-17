import { describe, it, expect, vi, beforeEach } from "vitest";

vi.mock("@/lib/apiClient", () => ({ apiClient: vi.fn() }));

import { apiClient } from "@/lib/apiClient";
import { adminService } from "./adminService";

const api = vi.mocked(apiClient);
const ticket = {
  id: 1, ticket_number: "A001", status: "waiting",
  service_id: 3, service_name: "Consulta", color: null, unit_id: 7,
  room_id: null, room_name: null, operator_id: null, operator_name: null,
  workflow_id: 2, workflow_name: "Fluxo", current_step: 1, current_step_name: "Recepção",
  prev_step: null, next_step: { step: 2, name: "Triagem" },
  is_priority: 0, priority_type: null,
  created_at: "2026-11-17T10:00:00.000Z", called_at: null, started_at: null, paused_at: null,
};

beforeEach(() => api.mockReset());

describe("adminService fluxo de senhas", () => {
  it("getActiveTickets chama a rota com unitId e valida o contrato", async () => {
    api.mockResolvedValue({ tickets: [ticket] });
    const res = await adminService.getActiveTickets(7);
    expect(api).toHaveBeenCalledWith("/api/admin/tickets/active?unitId=7");
    expect(res[0].ticket_number).toBe("A001");
  });

  it("getActiveTickets rejeita resposta fora do formato", async () => {
    api.mockResolvedValue({ tickets: [{ id: "x" }] });
    await expect(adminService.getActiveTickets(1)).rejects.toThrow(/inválida/);
  });

  it("getActiveTickets aceita lista vazia e rejeita corpo sem 'tickets'", async () => {
    api.mockResolvedValue({ tickets: [] });
    expect(await adminService.getActiveTickets(1)).toEqual([]);
    api.mockResolvedValue({});
    await expect(adminService.getActiveTickets(1)).rejects.toThrow(/inválida/);
    api.mockResolvedValue(null);
    await expect(adminService.getActiveTickets(1)).rejects.toThrow(/inválida/);
  });

  it("moveTicketStep rejeita resposta fora do contrato", async () => {
    api.mockResolvedValue({ success: true });
    await expect(adminService.moveTicketStep(1, "back", 2, "motivo ok")).rejects.toThrow(/inválida/);
  });

  it("moveTicketStep envia direction/from_step/reason", async () => {
    api.mockResolvedValue({ success: true, ticket_id: 1, from_step: 1, to_step: 2, to_step_name: "Triagem", from_status: "waiting", to_status: "waiting" });
    const res = await adminService.moveTicketStep(1, "forward", 1, "motivo ok");
    const [url, opts] = api.mock.calls[0];
    expect(url).toBe("/api/admin/tickets/1/move");
    expect(opts?.method).toBe("POST");
    expect(JSON.parse(opts?.body as string)).toEqual({ direction: "forward", from_step: 1, reason: "motivo ok" });
    expect(res.to_step).toBe(2);
  });
});
