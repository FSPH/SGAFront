import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";

vi.mock("@/components/layout/Navbar", () => ({ Navbar: () => <nav aria-label="menu" /> }));
vi.mock("@/services/adminService", () => ({
  adminService: { updatePriorityType: vi.fn(), createPriorityType: vi.fn(), deletePriorityType: vi.fn(), togglePriorityType: vi.fn() },
}));
// O seletor de ícones usa a biblioteca inteira: aqui basta uma amostra.
vi.mock("lucide-react/dynamic", () => ({
  iconNames: ["heart", "baby", "hand-heart", "user"],
  DynamicIcon: ({ name }: { name: string }) => <svg data-testid={`icon-${name}`} />,
}));

import { adminService } from "@/services/adminService";
import { AdminPriorities } from "./AdminPriorities";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const prio = (p: object) => ({ id: 1, name: "Idoso", description: "", emoji: "x", icon: "hand-heart", code: "IDOSO", is_active: 1, display_order: 1, priority_level: 2, ...p });
const list = [prio({}), prio({ id: 2, name: "Agendado", code: "scheduled", display_order: 100, icon: null }), prio({ id: 3, name: "Lactante", code: "LACTANTE", is_active: 0, priority_level: 1, display_order: 2 })];
const services = [{ priority_criteria: "IDOSO,PCD" }, { priority_criteria: "IDOSO" }];
const view = () => render(<MemoryRouter><AdminPriorities priorities={list as never} services={services as never} onRefresh={() => {}} /></MemoryRouter>);

describe("AdminPriorities", () => {
  it("tabela com nível, ordem e situação; Normal fica fixa no nível 0", () => {
    view();
    expect(screen.getByRole("heading", { level: 1, name: "Prioridades" })).toBeInTheDocument();
    expect(screen.getByText("Normal")).toBeInTheDocument();
    expect(screen.getByText("Inativa")).toBeInTheDocument();
    expect(screen.getByText("Ativa")).toBeInTheDocument();
    expect(screen.getAllByText("Sistema")).toHaveLength(2); // Agendado e Normal
  });

  it("protege o tipo do sistema 'scheduled': sem excluir/desativar e código travado", () => {
    view();
    expect(screen.getByRole("button", { name: "Excluir Agendado" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Desativar Agendado" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Excluir Idoso" })).toBeEnabled();
    fireEvent.click(screen.getByRole("button", { name: "Editar Agendado" }));
    expect(screen.getByLabelText("Código único")).toBeDisabled();
  });

  it("tipo comum mantém o código editável; clicar na linha abre o painel", () => {
    view();
    fireEvent.click(screen.getByRole("button", { name: "Editar Idoso" }));
    expect(screen.getByLabelText("Código único")).toBeEnabled();
    expect(screen.getByText("Aceita em 2 serviços.")).toBeInTheDocument();
  });

  it("dica do nível acompanha o número digitado", () => {
    view();
    fireEvent.click(screen.getByRole("button", { name: "Editar Idoso" }));
    const panel = screen.getByRole("complementary", { name: "Editar prioridade" });
    expect(within(panel).getByText("Chamada antes dos níveis 1 e 0. No mesmo nível, vale a ordem de chegada.")).toBeInTheDocument();
    fireEvent.change(within(panel).getByLabelText("Nível na fila"), { target: { value: "4" } });
    expect(within(panel).getByText(/níveis 3, 2, 1 e 0/)).toBeInTheDocument();
  });

  it("nova prioridade: valida, escolhe ícone (busca em português) e grava nível e ícone", async () => {
    vi.mocked(adminService.createPriorityType).mockResolvedValue({});
    view();
    fireEvent.click(screen.getAllByRole("button", { name: /Nova prioridade/ })[0]);
    const panel = screen.getByRole("complementary", { name: "Nova prioridade" });
    fireEvent.click(within(panel).getByRole("button", { name: "Salvar" }));
    expect(await within(panel).findByText("Informe o código único.")).toBeInTheDocument();
    expect(adminService.createPriorityType).not.toHaveBeenCalled();

    fireEvent.change(within(panel).getByLabelText("Nome *"), { target: { value: "Gestante" } });
    fireEvent.change(within(panel).getByLabelText("Código único"), { target: { value: "gestante nova" } });
    expect(within(panel).getByLabelText("Código único")).toHaveValue("GESTANTE_NOVA");
    fireEvent.click(within(panel).getByRole("button", { name: "Escolher ícone" }));
    fireEvent.change(within(panel).getByLabelText("Buscar ícone"), { target: { value: "bebê" } });
    const opts = within(panel).getAllByRole("option");
    expect(opts).toHaveLength(1);
    fireEvent.click(opts[0]);
    expect(within(panel).getByText("Gestante", { selector: "strong" })).toBeInTheDocument(); // prévia do totem
    fireEvent.change(within(panel).getByLabelText("Nível na fila"), { target: { value: "3" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(adminService.createPriorityType).toHaveBeenCalled());
    expect(vi.mocked(adminService.createPriorityType).mock.calls[0][0]).toMatchObject({ name: "Gestante", code: "GESTANTE_NOVA", icon: "baby", priority_level: 3, display_order: 3 });
  });

  it("recusa código repetido e nível fora de 1 a 99", async () => {
    view();
    fireEvent.click(screen.getAllByRole("button", { name: /Nova prioridade/ })[0]);
    const panel = screen.getByRole("complementary", { name: "Nova prioridade" });
    fireEvent.change(within(panel).getByLabelText("Nome *"), { target: { value: "Outro" } });
    fireEvent.change(within(panel).getByLabelText("Código único"), { target: { value: "idoso" } });
    fireEvent.change(within(panel).getByLabelText("Nível na fila"), { target: { value: "0" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Salvar" }));
    expect(await within(panel).findByText("Já existe uma prioridade com este código.")).toBeInTheDocument();
    expect(within(panel).getByText(/número inteiro de 1 a 99/)).toBeInTheDocument();
    expect(adminService.createPriorityType).not.toHaveBeenCalled();
  });

  it("excluir em uso explica e oferece desativar; ocultar dicas e reabrir", async () => {
    vi.mocked(adminService.togglePriorityType).mockResolvedValue({});
    view();
    fireEvent.click(screen.getByRole("button", { name: "Excluir Idoso" }));
    const dlg = await screen.findByRole("alertdialog");
    expect(dlg).toHaveTextContent("Ela está em uso em 2 serviços");
    fireEvent.click(within(dlg).getByRole("button", { name: "Desativar em vez disso" }));
    await waitFor(() => expect(adminService.togglePriorityType).toHaveBeenCalledWith(1));

    fireEvent.click(screen.getByRole("button", { name: "Ocultar dicas" }));
    expect(screen.queryByRole("note")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Como funciona" }));
    expect(screen.getByRole("note")).toBeInTheDocument();
  });
});
