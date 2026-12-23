import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("@/components/layout/Navbar", () => ({ Navbar: () => <nav aria-label="menu" /> }));
vi.mock("@/services/adminService", () => ({
  adminService: { createUnit: vi.fn(), updateUnit: vi.fn(), toggleUnit: vi.fn(), deleteUnit: vi.fn() },
}));
vi.mock("@/services/cepService", () => ({
  lookupCep: vi.fn(async () => ({ status: "ok", address: { street: "Avenida Tancredo Neves", district: "Capúcho", city: "Aracaju", state: "SE" } })),
  formatCep: (v: string) => v.replace(/\D/g, "").slice(0, 8).replace(/^(\d{5})(\d)/, "$1-$2"),
}));

import { adminService } from "@/services/adminService";
import { AdminUnits } from "./AdminUnits";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const unit = (o: object) => ({ id: 1, name: "HEMOSE · Hemocentro", cnpj: "", address: "Av. Tancredo Neves, Aracaju", phone: "(79) 3000-0000", description: "", logo_url: "", is_active: 1, ...o });
const units = [unit({}), unit({ id: 2, name: "Hemonúcleo de Propriá", address: "Centro, Propriá", is_active: 0 })];

describe("AdminUnits", () => {
  it("durante a primeira carga mostra skeleton, não o estado vazio", () => {
    render(<AdminUnits units={[]} loading onRefresh={() => {}} />);
    expect(screen.getByRole("status", { name: "Carregando unidades" })).toBeInTheDocument();
    expect(screen.queryByText("Nenhuma unidade cadastrada")).not.toBeInTheDocument();
  });

  it("desabilita as ações da linha enquanto o ativar/desativar está em andamento", async () => {
    let finish: () => void = () => {};
    vi.mocked(adminService.toggleUnit).mockImplementation(() => new Promise<never>((res) => { finish = () => res(undefined as never); }));
    render(<AdminUnits units={units as never} onRefresh={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Desativar unidade HEMOSE · Hemocentro" }));
    fireEvent.click(await screen.findByRole("button", { name: "Desativar", exact: true }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Desativar unidade HEMOSE · Hemocentro" })).toBeDisabled());
    expect(screen.getByRole("button", { name: "Excluir unidade HEMOSE · Hemocentro" })).toBeDisabled();
    finish();
    await waitFor(() => expect(screen.getByRole("button", { name: "Desativar unidade HEMOSE · Hemocentro" })).toBeEnabled());
  });

  it("lista em tabela com situação e ações, sem painel aberto", () => {
    render(<AdminUnits units={units as never} onRefresh={() => {}} />);
    expect(screen.getByRole("heading", { level: 1, name: "Unidades" })).toBeInTheDocument();
    expect(screen.getByRole("table", { name: "Unidades" })).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Endereço" })).toBeInTheDocument();
    expect(screen.getByText("Inativo")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ativar unidade Hemonúcleo de Propriá" })).toBeInTheDocument();
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  });

  it("abrir o painel estreita a tabela (some a coluna Endereço) e o botão recolhe", () => {
    render(<AdminUnits units={units as never} onRefresh={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Editar unidade HEMOSE · Hemocentro" }));
    expect(screen.getByRole("complementary", { name: "Editar unidade" })).toBeInTheDocument();
    expect(screen.queryByRole("columnheader", { name: "Endereço" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Recolher painel" }));
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  });

  it("nova unidade: valida o nome e grava com o endereço montado pelo CEP", async () => {
    const onRefresh = vi.fn();
    vi.mocked(adminService.createUnit).mockResolvedValue({});
    render(<AdminUnits units={[]} onRefresh={onRefresh} />);
    fireEvent.click(screen.getAllByRole("button", { name: /Nova unidade/ })[0]);
    const panel = screen.getByRole("complementary", { name: "Nova unidade" });
    fireEvent.click(within(panel).getByRole("button", { name: "Salvar" }));
    expect(await within(panel).findByText(/pelo menos 3 caracteres/)).toBeInTheDocument();
    expect(adminService.createUnit).not.toHaveBeenCalled();

    fireEvent.change(within(panel).getByLabelText("Nome da unidade *"), { target: { value: "Matriz Centro" } });
    fireEvent.change(within(panel).getByLabelText("CEP"), { target: { value: "49060100" } });
    await waitFor(() => expect(within(panel).getByLabelText("Logradouro")).toHaveValue("Avenida Tancredo Neves"));
    fireEvent.change(within(panel).getByLabelText("Número"), { target: { value: "120" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(adminService.createUnit).toHaveBeenCalled());
    expect(vi.mocked(adminService.createUnit).mock.calls[0][0]).toMatchObject({
      name: "Matriz Centro", address: "Avenida Tancredo Neves, 120, Capúcho, Aracaju - SE, CEP 49060-100",
    });
    await waitFor(() => expect(onRefresh).toHaveBeenCalled());
    expect(screen.getByRole("status")).toHaveTextContent("Unidade salva.");
  });

  it("editar sem mexer no endereço mantém o texto salvo", async () => {
    vi.mocked(adminService.updateUnit).mockResolvedValue({});
    render(<AdminUnits units={units as never} onRefresh={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Editar unidade HEMOSE · Hemocentro" }));
    fireEvent.click(within(screen.getByRole("complementary")).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(adminService.updateUnit).toHaveBeenCalledWith(1, expect.objectContaining({ address: "Av. Tancredo Neves, Aracaju" })));
  });

  it("excluir: confirma com o aviso e oferece desativar; se o back recusa, mostra o motivo", async () => {
    vi.mocked(adminService.deleteUnit).mockRejectedValue(new Error("A unidade tem senhas vinculadas. Desative-a."));
    vi.mocked(adminService.toggleUnit).mockResolvedValue({});
    render(<AdminUnits units={units as never} onRefresh={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: "Excluir unidade HEMOSE · Hemocentro" }));
    const dlg = await screen.findByRole("alertdialog");
    expect(dlg).toHaveTextContent("Se ela já tiver histórico, use Desativar.");
    fireEvent.click(within(dlg).getByRole("button", { name: "Excluir unidade" }));
    expect(await screen.findByText("A unidade tem senhas vinculadas. Desative-a.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^(OK|Fechar|Entendi)/ }));
    fireEvent.click(screen.getByRole("button", { name: "Excluir unidade HEMOSE · Hemocentro" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Desativar em vez disso" }));
    await waitFor(() => expect(adminService.toggleUnit).toHaveBeenCalledWith(1));
  });
});
