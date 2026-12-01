import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

// Unidade/serviço com histórico: o back responde 409 IN_USE (FK RESTRICT) e a tela mostra a orientação (desativar).
vi.mock("@/services/adminService", () => ({
  adminService: { deleteUnit: vi.fn(), deleteService: vi.fn(), toggleUnit: vi.fn(), toggleService: vi.fn() },
}));

import { adminService } from "@/services/adminService";
import { ApiError } from "@/lib/apiClient";
import { AdminUnits } from "./AdminUnits";
import { AdminServices } from "./AdminServices";

const inUse = (msg: string) => new ApiError(msg, 409, "IN_USE");

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

async function confirmDelete(name: string) {
  fireEvent.click(screen.getByRole("button", { name: `Excluir ${name}` }));
  fireEvent.click(await screen.findByRole("button", { name: "Sim, Excluir" }));
}

describe("exclusão barrada por vínculos", () => {
  it("unidade: mostra a mensagem do servidor e não recarrega", async () => {
    const msg = "A unidade tem senhas, serviços ou agendas vinculados e não pode ser excluída. Desative-a.";
    vi.mocked(adminService.deleteUnit).mockRejectedValue(inUse(msg));
    const onRefresh = vi.fn();
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<AdminUnits units={[{ id: 3, name: "Sede", is_active: 1 } as any]} onRefresh={onRefresh} />);
    await confirmDelete("Sede");
    expect(await screen.findByText("Não foi possível excluir")).toBeInTheDocument();
    expect(screen.getByText(msg)).toBeInTheDocument();
    expect(onRefresh).not.toHaveBeenCalled();
  });

  it("serviço: mostra a mensagem do servidor", async () => {
    const msg = "O serviço tem senhas, etapas de workflow ou agendas vinculadas e não pode ser excluído. Desative-o.";
    vi.mocked(adminService.deleteService).mockRejectedValue(inUse(msg));
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<AdminServices services={[{ id: 4, name: "Triagem", prefix: "T", is_active: 1 } as any]} units={[]} onRefresh={vi.fn()} />);
    await confirmDelete("Triagem");
    expect(await screen.findByText(msg)).toBeInTheDocument();
  });

  it("outro erro (ex.: 500 com mensagem interna): mostra texto genérico, nunca a mensagem do servidor", async () => {
    vi.mocked(adminService.deleteUnit).mockRejectedValue(new ApiError("relation \"units\" P2025 detalhe interno", 500));
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<AdminUnits units={[{ id: 3, name: "Sede", is_active: 1 } as any]} onRefresh={vi.fn()} />);
    await confirmDelete("Sede");
    expect(await screen.findByText("Erro ao excluir unidade.")).toBeInTheDocument();
    expect(screen.queryByText(/P2025/)).not.toBeInTheDocument();
  });

  it("sem vínculos: exclui e recarrega, sem alerta de erro", async () => {
    vi.mocked(adminService.deleteUnit).mockResolvedValue(undefined as any);
    const onRefresh = vi.fn();
    render(<AdminUnits units={[{ id: 3, name: "Sede", is_active: 1 } as any]} onRefresh={onRefresh} />);
    await confirmDelete("Sede");
    await vi.waitFor(() => expect(onRefresh).toHaveBeenCalled());
    expect(screen.queryByText("Não foi possível excluir")).not.toBeInTheDocument();
  });
});
