import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";

vi.mock("@/components/captacao/CaptacaoShell", () => ({ CaptacaoShell: ({ children }: { children: React.ReactNode }) => <div>{children}</div> }));
vi.mock("@/components/captacao/hemovida/ConvocacoesHistorico", () => ({ ConvocacoesHistorico: () => null }));
vi.mock("@/utils/routePermissions", () => ({ canEditEstoqueParams: () => false, canManageInternalNotifications: () => false }));
vi.mock("@/services/estoqueService", () => ({ estoqueService: { getEstoque: vi.fn() } }));

import { estoqueService } from "@/services/estoqueService";
import CaptacaoEstoquePage from "./CaptacaoEstoque";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const item = (tipoSanguineo: string, quantidade: number) => ({
  tipoSanguineo, grupoabo: tipoSanguineo.replace(/[+-]/, ""), fatorrh: tipoSanguineo.slice(-1), quantidade, minimo: 10, ideal: 50, situacao: "Ideal",
  hemocomponentes: [], cobertura: null, alertaMax: null, alertaMin: null, criticoMax: null, criticoMin: null, limiarEmergencia: null, updatedAt: null,
});

describe("CaptacaoEstoque: total de bolsas", () => {
  it("clicar no total limpa o filtro ativo e mostra todos os tipos (sem abrir modal)", async () => {
    Element.prototype.scrollIntoView = vi.fn();
    vi.mocked(estoqueService.getEstoque).mockResolvedValue({
      itens: [item("A+", 40), item("O+", 100), item("O-", 2)],
      total: 142, atualizadoEm: "2026-12-22T12:00:00.000Z",
    });
    render(<CaptacaoEstoquePage />);
    const botao = await screen.findByRole("button", { name: /142 bolsas no total/ });
    const titulo = () => screen.getByRole("heading", { level: 2, name: /tipo|situa|cr[ií]tico|emerg|ideal|alerta/i });
    expect(titulo()).toHaveTextContent("Por tipo sanguíneo");

    // aplica um filtro de situação (cartões de contagem) e confere que o título muda
    const filtros = screen.getAllByRole("button").filter((b) => b.hasAttribute("aria-pressed") && /Filtrar/.test(b.getAttribute("aria-label") ?? ""));
    expect(filtros.length).toBeGreaterThan(0);
    fireEvent.click(filtros[0]);
    expect(titulo()).not.toHaveTextContent("Por tipo sanguíneo");

    fireEvent.click(botao);
    expect(titulo()).toHaveTextContent("Por tipo sanguíneo");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });
});
