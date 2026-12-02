import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

const rooms = [
  { id: 1, name: "Guichê 1", room_type: "guiche", unit_id: 1, max_capacity: 1, services: [{ id: 10 }] },
  { id: 2, name: "Guichê 2", room_type: "guiche", unit_id: 1, max_capacity: 1, services: [{ id: 10 }] },
  { id: 3, name: "Sala outra", room_type: "sala", unit_id: 1, max_capacity: 1, services: [{ id: 99 }] },
];

vi.mock("@/services/adminService", () => ({
  adminService: {
    getServices: vi.fn(async () => [{ id: 10, name: "Coleta", prefix: "C" }]),
    getRooms: vi.fn(async () => rooms),
    updateWorkflowStep: vi.fn(async () => ({ success: true })),
    updateWorkflow: vi.fn(),
    createWorkflow: vi.fn(),
    deleteWorkflow: vi.fn(),
    toggleWorkflow: vi.fn(),
  },
}));

import { adminService } from "@/services/adminService";
import AdminWorkflows from "./AdminWorkflows";

const workflow: any = {
  id: 5,
  name: "Fluxo coleta",
  description: "",
  is_active: 1,
  service_id: 10,
  service_name: "Coleta",
  steps: [
    { id: 70, name: "Triagem", step_order: 1, is_optional: 0, rooms: [{ id: 1, name: "Guichê 1", room_type: "guiche" }] },
    { id: 71, name: "Coleta", step_order: 2, is_optional: 0, rooms: [{ id: 3, name: "Sala outra", room_type: "sala" }] },
  ],
};

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("AdminWorkflows: edição granular de etapa", () => {
  it("adiciona uma sala a uma etapa existente salvando só a etapa (PATCH), sem recriar o fluxo", async () => {
    const onRefresh = vi.fn();
    render(<AdminWorkflows workflows={[workflow]} onRefresh={onRefresh} />);
    await waitFor(() => expect(adminService.getRooms).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: "Editar etapa Triagem" }));
    const g2 = await screen.findByRole("checkbox", { name: /Guichê 2/ });
    expect(g2).toHaveAttribute("aria-checked", "false");
    fireEvent.click(g2);
    fireEvent.click(screen.getByRole("button", { name: "Salvar etapa" }));

    await waitFor(() => expect(adminService.updateWorkflowStep).toHaveBeenCalledWith(5, 70, { name: "Triagem", is_optional: false, room_ids: [1, 2] }));
    expect(adminService.updateWorkflow).not.toHaveBeenCalled();
    expect(adminService.createWorkflow).not.toHaveBeenCalled();
    await waitFor(() => expect(onRefresh).toHaveBeenCalled());
  });

  it("mantém visível e marcada uma sala já na etapa mesmo fora do serviço; bloqueia salvar sem sala", async () => {
    render(<AdminWorkflows workflows={[workflow]} onRefresh={() => {}} />);
    await waitFor(() => expect(adminService.getRooms).toHaveBeenCalled());

    fireEvent.click(screen.getByRole("button", { name: "Editar etapa Coleta" }));
    const outra = await screen.findByRole("checkbox", { name: /Sala outra/ });
    expect(outra).toHaveAttribute("aria-checked", "true");
    fireEvent.click(outra);
    expect(screen.getByRole("alert")).toHaveTextContent(/ao menos uma sala/i);
    expect(screen.getByRole("button", { name: "Salvar etapa" })).toBeDisabled();
  });
});
