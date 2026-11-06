import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("@/services/adminService", () => ({
  adminService: { updatePriorityType: vi.fn(), createPriorityType: vi.fn(), deletePriorityType: vi.fn(), togglePriorityType: vi.fn() },
}));

import { AdminPriorities } from "./AdminPriorities";

afterEach(cleanup);

const prio = (p: object) => ({ name: "Idoso", description: "", emoji: "x", code: "IDOSO", is_active: 1, display_order: 0, priority_level: 1, ...p });
const list = [prio({ id: 1 }), prio({ id: 2, name: "Agendado", code: "scheduled" })];

describe("AdminPriorities", () => {
  it("protege o tipo do sistema 'scheduled': selo, sem excluir/desativar e código travado", () => {
    render(<AdminPriorities priorities={list} onRefresh={() => {}} />);
    expect(screen.getAllByText("Sistema")).toHaveLength(1);
    expect(screen.getByRole("button", { name: "Excluir Idoso" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Excluir Agendado" })).not.toBeInTheDocument();
    expect(screen.getAllByRole("button", { name: "Desativar" })).toHaveLength(1);

    fireEvent.click(screen.getByRole("button", { name: "Editar Agendado" }));
    expect(screen.getByLabelText("Código Único")).toBeDisabled();
  });

  it("tipo comum mantém o código editável", () => {
    render(<AdminPriorities priorities={list} onRefresh={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Editar Idoso" }));
    expect(screen.getByLabelText("Código Único")).toBeEnabled();
  });
});
