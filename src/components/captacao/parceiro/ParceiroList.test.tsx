import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("@/services/captacaoService", () => ({ captacaoService: { listParceiros: vi.fn(), updateParceiro: vi.fn(), deleteParceiro: vi.fn() } }));
vi.mock("./ParceiroForm", () => ({
  ParceiroForm: (p: { partner: { name: string } | null; onCancel: () => void; onSaved: (x: unknown) => void }) => (
    <div><p>form:{p.partner?.name ?? "novo"}</p><button onClick={p.onCancel}>cancelar-form</button><button onClick={() => p.onSaved({ name: "Salvo" })}>salvar-form</button></div>
  ),
}));

import { captacaoService } from "@/services/captacaoService";
import { ParceiroList } from "./ParceiroList";

const partner = (id: number, over: Record<string, unknown> = {}) => ({
  id, name: `Parceiro ${id}`, cnpj: null, active: true, campaignCount: 0, city: "Aracaju", state: "SE",
  coordinatorName: "Carla", coordinatorEmail: "c@x.org", coordinatorPhone: "(79) 99999-0000", ...over,
});
const list = (items: unknown[]) => ({ items, total: items.length, page: 1, limit: 12 });

beforeEach(() => vi.mocked(captacaoService.listParceiros).mockResolvedValue(list([partner(1), partner(2, { active: false, campaignCount: 2 })]) as never));
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("ParceiroList (tabela com painel lateral)", () => {
  it("lista parceiros com coordenação e situação; inativo ganha Reativar", async () => {
    render(<ParceiroList />);
    const rows = within(await screen.findByRole("list", { name: "Parceiros" })).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveTextContent("Parceiro 1");
    expect(rows[0]).toHaveTextContent("Carla");
    expect(rows[0]).toHaveTextContent("Ativo");
    expect(within(rows[1]).getByRole("button", { name: "Reativar parceiro Parceiro 2" })).toBeInTheDocument();
    expect(within(rows[0]).queryByRole("button", { name: /Reativar/ })).not.toBeInTheDocument();
  });

  it("Editar abre o painel lateral com o parceiro; recolher fecha; Novo parceiro abre o cadastro", async () => {
    render(<ParceiroList />);
    fireEvent.click(await screen.findByRole("button", { name: "Editar parceiro Parceiro 1" }));
    const aside = screen.getByRole("complementary", { name: "Editar parceiro" });
    expect(aside).toHaveTextContent("form:Parceiro 1");
    fireEvent.click(screen.getByRole("button", { name: "Recolher painel" }));
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Novo parceiro/ }));
    expect(screen.getByRole("complementary", { name: "Novo parceiro" })).toHaveTextContent("form:novo");
  });

  it("salvar fecha o painel e recarrega a lista", async () => {
    render(<ParceiroList />);
    fireEvent.click(await screen.findByRole("button", { name: "Editar parceiro Parceiro 1" }));
    fireEvent.click(screen.getByRole("button", { name: "salvar-form" }));
    await waitFor(() => expect(screen.queryByRole("complementary")).not.toBeInTheDocument());
    await waitFor(() => expect(captacaoService.listParceiros).toHaveBeenCalledTimes(2));
  });

  it("reativar chama o servidor; filtros limpam", async () => {
    vi.mocked(captacaoService.updateParceiro).mockResolvedValue({} as never);
    render(<ParceiroList />);
    fireEvent.click(await screen.findByRole("button", { name: "Reativar parceiro Parceiro 2" }));
    await waitFor(() => expect(captacaoService.updateParceiro).toHaveBeenCalledWith(2, { active: true }));
    fireEvent.change(screen.getByLabelText("Situação"), { target: { value: "false" } });
    await waitFor(() => expect(captacaoService.listParceiros).toHaveBeenLastCalledWith(expect.objectContaining({ active: false })));
    fireEvent.click(await screen.findByRole("button", { name: "Limpar filtros", hidden: true }));
    await waitFor(() => expect(captacaoService.listParceiros).toHaveBeenLastCalledWith(expect.objectContaining({ active: undefined })));
  });

  it("sem parceiros mostra o estado vazio com o cadastro", async () => {
    vi.mocked(captacaoService.listParceiros).mockResolvedValue(list([]) as never);
    render(<ParceiroList />);
    fireEvent.click(await screen.findByRole("button", { name: /Cadastrar primeiro parceiro/ }));
    expect(screen.getByRole("complementary", { name: "Novo parceiro" })).toBeInTheDocument();
  });
});
