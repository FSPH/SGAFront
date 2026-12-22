import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";

vi.mock("@/components/captacao/CaptacaoShell", () => ({ CaptacaoShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/components/captacao/hemovida/ConvocacoesHistorico", () => ({ ConvocacoesHistorico: () => null }));
vi.mock("@/utils/routePermissions", () => ({ canEditEstoqueParams: () => false }));
vi.mock("@/services/estoqueService", () => ({ estoqueService: { getEstoque: vi.fn() } }));

import { estoqueService } from "@/services/estoqueService";
import CaptacaoEstoquePage from "./CaptacaoEstoque";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const item = (tipoSanguineo: string, quantidade: number) => ({
  tipoSanguineo, grupoabo: tipoSanguineo.replace(/[+-]/, ""), fatorrh: tipoSanguineo.slice(-1), quantidade, minimo: 10, ideal: 50, situacao: "Ideal",
  hemocomponentes: [], cobertura: null, alertaMax: null, alertaMin: null, criticoMax: null, criticoMin: null, limiarEmergencia: null, updatedAt: null,
});

describe("CaptacaoEstoque: total de bolsas", () => {
  it("o cartão do total é um botão e, ao clicar, mostra as bolsas por tipo geral (A, B, AB, O)", async () => {
    vi.mocked(estoqueService.getEstoque).mockResolvedValue({
      itens: [item("A+", 40), item("A-", 6), item("O+", 100), item("O-", 10), item("B+", 5), item("AB+", 3)],
      total: 164, atualizadoEm: "2026-12-22T12:00:00.000Z",
    });
    render(<CaptacaoEstoquePage />);
    const botao = await screen.findByRole("button", { name: /164 bolsas no total/ });
    expect(botao).toHaveAttribute("aria-haspopup", "dialog");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    fireEvent.click(botao);
    const dialogo = await screen.findByRole("dialog", { name: "Bolsas por tipo geral" });
    const linhas = within(dialogo).getAllByRole("listitem").map((li) => li.textContent);
    expect(linhas).toHaveLength(4);
    expect(linhas[0]).toContain("Tipo A");
    expect(linhas[0]).toContain("Rh+ 40 · Rh− 6");
    expect(linhas[0]).toContain("46");
    expect(linhas[3]).toContain("Tipo O");
    expect(linhas[3]).toContain("110");
    expect(within(dialogo).getByText("164 bolsas")).toBeInTheDocument();
  });
});
