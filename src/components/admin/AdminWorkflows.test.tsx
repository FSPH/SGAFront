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

describe("AdminWorkflows: modal de fluxo", () => {
  it("novo fluxo: botão desabilitado explica o que falta", async () => {
    render(<AdminWorkflows workflows={[workflow]} onRefresh={() => {}} />);
    await waitFor(() => expect(adminService.getRooms).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Novo Fluxo" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Falta: nome do fluxo, serviço, ao menos uma etapa.");
    expect(screen.getByRole("button", { name: "Criar fluxo" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Adicionar primeira etapa" })).toBeDisabled();
  });

  it("editar fluxo: altera as salas de uma etapa na própria linha e salva o fluxo com os ids de sala", async () => {
    render(<AdminWorkflows workflows={[workflow]} onRefresh={() => {}} />);
    await waitFor(() => expect(adminService.getRooms).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Editar fluxo Fluxo coleta" }));

    fireEvent.click(await screen.findByRole("button", { name: "Editar etapa Triagem" }));
    fireEvent.click(screen.getByRole("checkbox", { name: /Guichê 2/ }));
    expect(screen.getByRole("button", { name: "Salvar alterações" })).toBeDisabled(); // etapa em edição
    fireEvent.click(screen.getByRole("button", { name: "Concluir edição" }));

    fireEvent.click(screen.getByRole("button", { name: "Salvar alterações" }));
    await waitFor(() => expect(adminService.updateWorkflow).toHaveBeenCalled());
    const [id, body] = (adminService.updateWorkflow as any).mock.calls[0];
    expect(id).toBe(5);
    expect(body.steps.map((s: any) => [s.name, s.step_order, s.room_ids])).toEqual([["Triagem", 1, [1, 2]], ["Coleta", 2, [3]]]);
  });

  it("inserir etapa entre as existentes renumera; cancelar uma etapa nova a descarta", async () => {
    render(<AdminWorkflows workflows={[workflow]} onRefresh={() => {}} />);
    await waitFor(() => expect(adminService.getRooms).toHaveBeenCalled());
    fireEvent.click(screen.getByRole("button", { name: "Editar fluxo Fluxo coleta" }));

    fireEvent.click(await screen.findByRole("button", { name: "Inserir etapa na posição 2" }));
    expect(screen.getByText("Nova etapa (posição 2)")).toBeInTheDocument();
    const commit = screen.getAllByRole("button", { name: "Adicionar etapa" }).at(-1)!; // o do cabeçalho fica desabilitado durante a edição
    expect(commit).toBeDisabled(); // sem nome e sem sala
    fireEvent.click(screen.getAllByRole("button", { name: "Cancelar" })[0]); // o da própria etapa (antes do rodapé)
    expect(screen.queryByText(/Nova etapa/)).not.toBeInTheDocument();
    expect(screen.getByText("Etapas (2)")).toBeInTheDocument();
  });
});
