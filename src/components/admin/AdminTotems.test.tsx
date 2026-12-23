import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("@/components/layout/Navbar", () => ({ Navbar: () => <nav aria-label="menu" /> }));
const ws = vi.hoisted(() => ({ cb: null as null | ((m: Record<string, unknown>) => void) }));
vi.mock("@/hooks/useWebSocket", () => ({ useWebSocket: (cb: (m: Record<string, unknown>) => void) => { ws.cb = cb; return { isConnected: true }; } }));
vi.mock("@/hooks/useAdminData", () => ({
  useAdminData: () => ({
    units: [{ id: 1, name: "HEMOSE" }, { id: 2, name: "Lagarto" }],
    services: [
      { id: 10, name: "Doação de sangue", prefix: "DS", color: "#2563EB", unit_id: 1, is_active: 1 },
      { id: 11, name: "Cadastro", prefix: "CD", color: "#0EA5E9", unit_id: 1, is_active: 1 },
      { id: 12, name: "Ambulatório", prefix: "AM", color: "#D97706", unit_id: 1, is_active: 0 },
      { id: 20, name: "Outra unidade", prefix: "OU", color: "#000000", unit_id: 2, is_active: 1 },
    ],
  }),
}));
vi.mock("@/services/adminService", () => ({
  adminService: { getTotems: vi.fn(), createTotem: vi.fn(), updateTotem: vi.fn(), setTotemServices: vi.fn(), toggleTotem: vi.fn(), deleteTotem: vi.fn() },
}));

import { adminService } from "@/services/adminService";
import AdminTotems from "./AdminTotems";

const totems = [
  { id: 1, name: "Totem principal", unit_id: 1, is_active: 1, services: [] },
  { id: 2, name: "Entrada lateral", unit_id: 1, is_active: 1, services: [10] },
  { id: 3, name: "Totem Lagarto", unit_id: 2, is_active: 0, services: [] },
];

beforeEach(() => { vi.mocked(adminService.getTotems).mockResolvedValue(totems as never); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

const view = async () => { render(<AdminTotems />); await screen.findByText("Totem principal"); };

describe("AdminTotems", () => {
  it("tabela com serviços vinculados, situação e link", async () => {
    await view();
    expect(screen.getByRole("heading", { level: 1, name: "Totens" })).toBeInTheDocument();
    expect(screen.getAllByText("Todos os serviços da unidade")).toHaveLength(2);
    expect(screen.getByText("Doação de sangue")).toBeInTheDocument();
    expect(screen.getByText("Inativo")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Copiar link do totem Totem principal" })).toBeInTheDocument();
  });

  it("copia o link do totem e mostra 'Link copiado'", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, { clipboard: { writeText } });
    await view();
    fireEvent.click(screen.getByRole("button", { name: "Copiar link do totem Totem principal" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/#\/totem\/1\?totemId=1$/)));
    expect(await screen.findByText("Link copiado")).toBeInTheDocument();
  });

  it("mostra Online quando o totem manda sinal", async () => {
    await view();
    expect(screen.queryByText("● Online agora")).not.toBeInTheDocument();
    act(() => ws.cb?.({ type: "totem_heartbeat", totem_id: 1 }));
    expect(await screen.findByText("● Online agora")).toBeInTheDocument();
  });

  it("criar totem escolhendo serviços: exige ao menos um e só oferece os ativos da unidade", async () => {
    vi.mocked(adminService.createTotem).mockResolvedValue({} as never);
    await view();
    fireEvent.click(screen.getAllByRole("button", { name: /Criar novo totem/ })[0]);
    const panel = screen.getByRole("complementary", { name: "Criar novo totem" });
    fireEvent.change(within(panel).getByLabelText("Nome do totem *"), { target: { value: "Totem recepção" } });
    fireEvent.click(within(panel).getByRole("radio", { name: "Escolher serviços" }));
    expect(within(panel).queryByRole("checkbox", { name: /Ambulatório/ })).not.toBeInTheDocument(); // inativo
    expect(within(panel).queryByRole("checkbox", { name: /Outra unidade/ })).not.toBeInTheDocument(); // outra unidade
    fireEvent.click(within(panel).getByRole("button", { name: "Salvar configuração" }));
    expect(await within(panel).findByText("Marque pelo menos um serviço para o totem funcionar.")).toBeInTheDocument();
    expect(adminService.createTotem).not.toHaveBeenCalled();
    fireEvent.click(within(panel).getByRole("checkbox", { name: /Cadastro/ }));
    fireEvent.click(within(panel).getByRole("button", { name: "Salvar configuração" }));
    await waitFor(() => expect(adminService.createTotem).toHaveBeenCalledWith({ unit_id: 1, name: "Totem recepção", service_ids: [11] }));
  });

  it("editar: 'Todos da unidade' grava lista vazia; o painel traz o link e os botões", async () => {
    vi.mocked(adminService.updateTotem).mockResolvedValue({});
    vi.mocked(adminService.setTotemServices).mockResolvedValue({});
    await view();
    fireEvent.click(screen.getByRole("button", { name: "Editar totem Entrada lateral" }));
    const panel = screen.getByRole("complementary", { name: "Editar totem" });
    expect(within(panel).getByText(/#\/totem\/1\?totemId=2/)).toBeInTheDocument();
    fireEvent.click(within(panel).getByRole("radio", { name: "Todos da unidade" }));
    fireEvent.click(within(panel).getByRole("button", { name: "Salvar configuração" }));
    await waitFor(() => expect(adminService.setTotemServices).toHaveBeenCalledWith(2, []));
    expect(adminService.updateTotem).toHaveBeenCalledWith(2, { unit_id: 1, name: "Entrada lateral" });
  });

  it("desativar e excluir (com alternativa de desativar)", async () => {
    vi.mocked(adminService.toggleTotem).mockResolvedValue({});
    await view();
    fireEvent.click(screen.getByRole("button", { name: "Desativar totem Totem principal" }));
    fireEvent.click(await screen.findByRole("button", { name: "Desativar", exact: true }));
    await waitFor(() => expect(adminService.toggleTotem).toHaveBeenCalledWith(1));
    expect(await screen.findByRole("status")).toHaveTextContent(/link dele ficou fora do ar/);
    fireEvent.click(screen.getByRole("button", { name: "Excluir totem Totem principal" }));
    const dlg = await screen.findByRole("alertdialog");
    expect(dlg).toHaveTextContent("o link fica fora do ar e a configuração é mantida");
    fireEvent.click(within(dlg).getByRole("button", { name: "Excluir totem" }));
    await waitFor(() => expect(adminService.deleteTotem).toHaveBeenCalledWith(1));
  });
});
