import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";

vi.mock("@/components/layout/Navbar", () => ({ Navbar: () => <nav aria-label="menu" /> }));
vi.mock("@/services/adminService", () => ({
  adminService: { createRoom: vi.fn(), updateRoom: vi.fn(), toggleRoom: vi.fn(), deleteRoom: vi.fn(), releaseRoomOccupant: vi.fn() },
}));

import { adminService } from "@/services/adminService";
import { AdminRooms } from "./AdminRooms";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const units = [{ id: 1, name: "HEMOSE", is_active: 1 }];
const room = (o: object) => ({ id: 1, unit_id: 1, name: "Coleta 1", room_type: "sala", max_capacity: 1, max_operators: 3, max_operators_override: 3, is_active: 1, can_finalize: 1, services: [{ id: 5, name: "Doação de sangue" }], occupants: [], ...o });
const rooms = [
  room({ occupants: [{ operator_id: 7, operator_name: "Mirela Costa", claimed_at: "2026-12-02T07:02:00Z" }, { operator_id: 8, operator_name: "Lucas Freitas" }] }),
  room({ id: 2, name: "Recepção 1", room_type: "guiche", max_operators: 1, max_operators_override: null, can_finalize: 0, services: [], is_active: 0 }),
];
const view = () => render(<MemoryRouter><AdminRooms rooms={rooms as never} units={units as never} onRefresh={() => {}} defaultMaxOperators={1} /></MemoryRouter>);

describe("AdminRooms", () => {
  it("tabela do protótipo: tipo, serviços, ocupantes, situação e FINALIZA GERAL", () => {
    view();
    expect(screen.getByRole("heading", { level: 1, name: "Salas e guichês" })).toBeInTheDocument();
    expect(screen.getByText("Finaliza geral")).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Sala" })).toBeInTheDocument();
    expect(screen.getByText("2 de 3")).toBeInTheDocument();
    expect(screen.getByText("Sem ocupante")).toBeInTheDocument();
    expect(screen.getByText("Sem serviço")).toBeInTheDocument();
    expect(screen.getByText("Inativo")).toBeInTheDocument();
  });

  it("Ocupantes abre a lista; Derrubar pede confirmação e só então libera", async () => {
    vi.mocked(adminService.releaseRoomOccupant).mockResolvedValue({});
    view();
    fireEvent.click(screen.getByRole("button", { name: "Ocupantes (2) da sala Coleta 1" }));
    const list = screen.getByRole("region", { name: "Ocupantes de Coleta 1" });
    expect(within(list).getByText("Mirela Costa")).toBeInTheDocument();
    fireEvent.click(within(list).getByRole("button", { name: "Derrubar Mirela Costa" }));
    expect(await screen.findByRole("alertdialog")).toHaveTextContent("Derrubar Mirela Costa?");
    expect(adminService.releaseRoomOccupant).not.toHaveBeenCalled();
    fireEvent.click(within(screen.getByRole("alertdialog")).getByRole("button", { name: "Derrubar" }));
    await waitFor(() => expect(adminService.releaseRoomOccupant).toHaveBeenCalledWith(1, 7));

    fireEvent.click(within(list).getByRole("button", { name: "Derrubar todos" }));
    fireEvent.click(within(await screen.findByRole("alertdialog")).getByRole("button", { name: "Derrubar todos" }));
    await waitFor(() => expect(adminService.releaseRoomOccupant).toHaveBeenCalledWith(1, undefined));
  });

  it("filtra por serviço", () => {
    view();
    fireEvent.change(screen.getByLabelText("Filtrar por serviço"), { target: { value: "5" } });
    expect(screen.queryByText("Recepção 1")).not.toBeInTheDocument();
    expect(screen.getByText("Coleta 1")).toBeInTheDocument();
  });

  it("painel: edita sem mexer em serviços e envia limites; operadores vazio = padrão", async () => {
    vi.mocked(adminService.updateRoom).mockResolvedValue({});
    view();
    fireEvent.click(screen.getByRole("button", { name: "Editar sala Recepção 1" }));
    const panel = screen.getByRole("complementary", { name: "Editar sala" });
    expect(within(panel).getByRole("link", { name: "Serviços › Gerenciar salas" })).toBeInTheDocument();
    fireEvent.change(within(panel).getByLabelText("Máx. de atendimentos simultâneos"), { target: { value: "2" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(adminService.updateRoom).toHaveBeenCalledWith(2, expect.objectContaining({ max_capacity: 2, max_operators: null, room_type: "guiche" })));
  });

  it("painel valida o limite de operadores", async () => {
    view();
    fireEvent.click(screen.getByRole("button", { name: "Editar sala Coleta 1" }));
    const panel = screen.getByRole("complementary", { name: "Editar sala" });
    fireEvent.change(within(panel).getByLabelText("Máx. de operadores simultâneos na sala"), { target: { value: "0" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Salvar" }));
    expect(await within(panel).findByText(/número inteiro de 1 em diante/)).toBeInTheDocument();
    expect(adminService.updateRoom).not.toHaveBeenCalled();
  });

  it("excluir oferece desativar em vez disso", async () => {
    vi.mocked(adminService.toggleRoom).mockResolvedValue({});
    view();
    fireEvent.click(screen.getByRole("button", { name: "Excluir sala Coleta 1" }));
    const dlg = await screen.findByRole("alertdialog");
    expect(dlg).toHaveTextContent("Só é possível excluir salas sem histórico");
    fireEvent.click(within(dlg).getByRole("button", { name: "Desativar em vez disso" }));
    await waitFor(() => expect(adminService.toggleRoom).toHaveBeenCalledWith(1));
  });
});
