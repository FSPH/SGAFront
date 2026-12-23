import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";

vi.mock("@/components/layout/Navbar", () => ({ Navbar: () => <nav aria-label="menu" /> }));
vi.mock("@/services/adminService", () => ({
  adminService: {
    createService: vi.fn(), updateService: vi.fn(), toggleService: vi.fn(), deleteService: vi.fn(), saveServiceRooms: vi.fn(),
    getServiceCancelReasons: vi.fn(), saveServiceCancelReasons: vi.fn(),
  },
}));

import { adminService } from "@/services/adminService";
import { AdminServices } from "./AdminServices";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const units = [{ id: 1, name: "HEMOSE", is_active: 1 }, { id: 2, name: "Lagarto", is_active: 1 }];
const svc = (o: object) => ({ id: 4, name: "Doação de sangue", prefix: "DS", color: "#2563EB", sla_minutes: 20, priority_criteria: "IDOSO,PCD", unit_id: 1, allow_normal: true, is_active: 1, ...o });
const services = [svc({}), svc({ id: 5, name: "Ambulatório", prefix: "AM", allow_normal: false, is_active: 0, unit_id: 2, priority_criteria: null })];
const rooms = [
  { id: 10, unit_id: 1, name: "Coleta 1", room_type: "sala", is_active: 1, services: [{ id: 4, name: "Doação de sangue" }] },
  { id: 11, unit_id: 1, name: "Recepção 1", room_type: "guiche", is_active: 1, services: [] },
];
const priorities = [
  { id: 1, name: "Idoso 60+", code: "IDOSO", is_active: 1, priority_level: 2 },
  { id: 2, name: "PCD", code: "PCD", is_active: 1, priority_level: 2 },
  { id: 3, name: "Lactante", code: "LACT", is_active: 0, priority_level: 1 },
];
const view = (onRefresh = () => {}) => render(<MemoryRouter><AdminServices services={services as never} units={units as never} rooms={rooms as never} priorities={priorities as never} onRefresh={onRefresh} /></MemoryRouter>);

describe("AdminServices", () => {
  it("tabela com unidade, SLA, atendimento normal e resumo de salas", () => {
    view();
    expect(screen.getByRole("heading", { level: 1, name: "Serviços" })).toBeInTheDocument();
    expect(screen.getByText("1 sala: Coleta 1")).toBeInTheDocument();
    expect(screen.getByText("Nenhuma sala")).toBeInTheDocument();
    expect(screen.getByText("Só prioridades")).toBeInTheDocument();
    expect(screen.getAllByText("20 min").length).toBeGreaterThan(0);
    expect(screen.getByText("Inativo")).toBeInTheDocument();
  });

  it("filtra por unidade", () => {
    view();
    fireEvent.change(screen.getByLabelText("Unidade"), { target: { value: "2" } });
    expect(screen.queryByText("Doação de sangue")).not.toBeInTheDocument();
    expect(screen.getByText("Ambulatório")).toBeInTheDocument();
  });

  it("Gerenciar salas: marca, filtra e salva só as salas escolhidas", async () => {
    vi.mocked(adminService.saveServiceRooms).mockResolvedValue({});
    view();
    fireEvent.click(screen.getByRole("button", { name: "Gerenciar salas de Doação de sangue" }));
    const dlg = await screen.findByRole("dialog");
    expect(within(dlg).getByText("1 selecionada(s)")).toBeInTheDocument();
    fireEvent.click(within(dlg).getByRole("checkbox", { name: /Recepção 1/ }));
    expect(within(dlg).getByText("2 selecionada(s)")).toBeInTheDocument();
    fireEvent.click(within(dlg).getByRole("button", { name: "Selecionadas" }));
    expect(within(dlg).getAllByRole("checkbox")).toHaveLength(2);
    fireEvent.click(within(dlg).getByRole("button", { name: "Salvar salas" }));
    await waitFor(() => expect(adminService.saveServiceRooms).toHaveBeenCalledWith(4, [10, 11]));
  });

  it("painel: carrega motivos, edita e salva dados + prioridades + motivos", async () => {
    vi.mocked(adminService.getServiceCancelReasons).mockResolvedValue([{ id: 1, label: "Usuário desistiu", is_active: 1, sort_order: 0 }]);
    vi.mocked(adminService.updateService).mockResolvedValue({});
    vi.mocked(adminService.saveServiceCancelReasons).mockResolvedValue([]);
    view();
    fireEvent.click(screen.getByRole("button", { name: "Editar Doação de sangue" }));
    const panel = screen.getByRole("complementary", { name: "Editar serviço" });
    expect(await within(panel).findByDisplayValue("Usuário desistiu")).toBeInTheDocument();
    expect(within(panel).getByText("2 de 2")).toBeInTheDocument();
    expect(within(panel).getByRole("checkbox", { name: /Lactante/ })).toBeDisabled();

    fireEvent.click(within(panel).getByRole("checkbox", { name: /PCD/ }));
    fireEvent.change(within(panel).getByLabelText("Novo motivo"), { target: { value: "Inapto na triagem" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Adicionar" }));
    fireEvent.click(within(panel).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(adminService.updateService).toHaveBeenCalledWith(4, expect.objectContaining({ prefix: "DS", priority_criteria: "IDOSO", allow_normal: true })));
    expect(adminService.saveServiceCancelReasons).toHaveBeenCalledWith(4, [{ id: 1, label: "Usuário desistiu" }, { label: "Inapto na triagem" }]);
  });

  it("não regrava motivos se a lista não carregou (evita apagar o catálogo)", async () => {
    vi.mocked(adminService.getServiceCancelReasons).mockRejectedValue(new Error("rede"));
    vi.mocked(adminService.updateService).mockResolvedValue({});
    view();
    fireEvent.click(screen.getByRole("button", { name: "Editar Doação de sangue" }));
    const panel = screen.getByRole("complementary", { name: "Editar serviço" });
    expect(await within(panel).findByText(/Não foi possível carregar os motivos/)).toBeInTheDocument();
    fireEvent.click(within(panel).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(adminService.updateService).toHaveBeenCalled());
    expect(adminService.saveServiceCancelReasons).not.toHaveBeenCalled();
  });

  const openNew = (onRefresh?: () => void) => {
    view(onRefresh);
    fireEvent.click(screen.getByRole("button", { name: /Novo serviço/ }));
    const panel = screen.getByRole("complementary", { name: "Novo serviço" });
    fireEvent.change(within(panel).getByLabelText("Nome do serviço *"), { target: { value: "Plaquetas" } });
    fireEvent.change(within(panel).getByLabelText("Sigla da senha *"), { target: { value: "PL" } });
    return panel;
  };

  it("novo serviço sem motivo: cria uma vez e nunca chama o PUT de motivos", async () => {
    vi.mocked(adminService.createService).mockResolvedValue({ id: 77 } as never);
    const onRefresh = vi.fn();
    const panel = openNew(onRefresh);
    fireEvent.click(within(panel).getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText("Serviço salvo.")).toBeInTheDocument();
    expect(adminService.createService).toHaveBeenCalledTimes(1);
    expect(adminService.createService).toHaveBeenCalledWith(expect.objectContaining({ name: "Plaquetas", prefix: "PL", unit_id: 1 }));
    expect(adminService.saveServiceCancelReasons).not.toHaveBeenCalled();
    expect(onRefresh).toHaveBeenCalled();
  });

  it("novo serviço com motivo: se o PUT de motivos falhar, avisa sucesso parcial e o reenvio edita o mesmo id (não duplica)", async () => {
    vi.mocked(adminService.createService).mockResolvedValue({ id: 77 } as never);
    vi.mocked(adminService.updateService).mockResolvedValue({});
    vi.mocked(adminService.saveServiceCancelReasons).mockRejectedValueOnce(new Error("rede")).mockResolvedValueOnce([]);
    const panel = openNew();
    fireEvent.change(within(panel).getByLabelText("Novo motivo"), { target: { value: "Desistiu" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Adicionar" }));
    fireEvent.click(within(panel).getByRole("button", { name: "Salvar" }));

    expect(await within(panel).findByRole("alert")).toHaveTextContent("Serviço criado; não foi possível salvar os motivos de finalização.");
    expect(adminService.createService).toHaveBeenCalledTimes(1);
    expect(adminService.saveServiceCancelReasons).toHaveBeenCalledWith(77, [{ label: "Desistiu" }]);
    // O painel segue aberto, agora editando o serviço criado.
    expect(within(panel).getByRole("form", { name: "Editar serviço" })).toBeInTheDocument();

    fireEvent.click(within(panel).getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText("Serviço salvo.")).toBeInTheDocument();
    expect(adminService.createService).toHaveBeenCalledTimes(1);
    expect(adminService.updateService).toHaveBeenCalledWith(77, expect.objectContaining({ name: "Plaquetas", prefix: "PL" }));
    expect(adminService.saveServiceCancelReasons).toHaveBeenCalledTimes(2);
    expect(adminService.saveServiceCancelReasons).toHaveBeenLastCalledWith(77, [{ label: "Desistiu" }]);
  });

  it("duplo submit real: com a criação pendente, novos cliques/submits não criam outro serviço nem regravam motivos", async () => {
    let resolveCreate!: (v: unknown) => void;
    vi.mocked(adminService.createService).mockReturnValue(new Promise((r) => { resolveCreate = r; }) as never);
    vi.mocked(adminService.saveServiceCancelReasons).mockResolvedValue([]);
    const panel = openNew();
    fireEvent.change(within(panel).getByLabelText("Novo motivo"), { target: { value: "Desistiu" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Adicionar" }));
    const save = within(panel).getByRole("button", { name: "Salvar" });
    fireEvent.click(save);
    fireEvent.click(save);
    // Mesmo contornando o botão (Enter num campo dispara submit direto no form), o guard do handler segura.
    fireEvent.submit(within(panel).getByRole("form", { name: "Novo serviço" }));
    expect(adminService.createService).toHaveBeenCalledTimes(1);

    resolveCreate({ id: 77 });
    expect(await screen.findByText("Serviço salvo.")).toBeInTheDocument();
    expect(adminService.createService).toHaveBeenCalledTimes(1);
    expect(adminService.saveServiceCancelReasons).toHaveBeenCalledTimes(1);
    expect(adminService.saveServiceCancelReasons).toHaveBeenCalledWith(77, [{ label: "Desistiu" }]);
  });

  it("edição sem mexer nos motivos não regrava a lista", async () => {
    vi.mocked(adminService.getServiceCancelReasons).mockResolvedValue([{ id: 1, label: "Usuário desistiu", is_active: 1, sort_order: 0 }]);
    vi.mocked(adminService.updateService).mockResolvedValue({});
    view();
    fireEvent.click(screen.getByRole("button", { name: "Editar Doação de sangue" }));
    const panel = screen.getByRole("complementary", { name: "Editar serviço" });
    await within(panel).findByDisplayValue("Usuário desistiu");
    fireEvent.change(within(panel).getByLabelText("Nome do serviço *"), { target: { value: "Doação" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(adminService.updateService).toHaveBeenCalledWith(4, expect.objectContaining({ name: "Doação" })));
    expect(adminService.saveServiceCancelReasons).not.toHaveBeenCalled();
  });

  it("valida sigla, SLA e motivo repetido sem gravar", async () => {
    vi.mocked(adminService.getServiceCancelReasons).mockResolvedValue([]);
    view();
    fireEvent.click(screen.getByRole("button", { name: "Editar Doação de sangue" }));
    const panel = screen.getByRole("complementary", { name: "Editar serviço" });
    await waitFor(() => expect(adminService.getServiceCancelReasons).toHaveBeenCalled());
    fireEvent.change(within(panel).getByLabelText("Sigla da senha *"), { target: { value: "" } });
    fireEvent.change(within(panel).getByLabelText("Novo motivo"), { target: { value: "Igual" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Adicionar" }));
    fireEvent.change(within(panel).getByLabelText("Novo motivo"), { target: { value: "igual" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Adicionar" }));
    fireEvent.click(within(panel).getByRole("button", { name: "Salvar" }));
    expect(await within(panel).findByText("Prefixo obrigatório")).toBeInTheDocument();
    expect(within(panel).getByText(/repetido/)).toBeInTheDocument();
    expect(adminService.updateService).not.toHaveBeenCalled();
  });

  it("desativar mostra o aviso do protótipo; excluir oferece desativar", async () => {
    vi.mocked(adminService.toggleService).mockResolvedValue({});
    view();
    fireEvent.click(screen.getByRole("button", { name: "Desativar Doação de sangue" }));
    fireEvent.click(await screen.findByRole("button", { name: "Desativar" }));
    expect(await screen.findByRole("status")).toHaveTextContent(/Doação de sangue desativado\. Deixa de gerar senhas/);

    fireEvent.click(screen.getByRole("button", { name: "Excluir Doação de sangue" }));
    const dlg = await screen.findByRole("alertdialog");
    expect(dlg).toHaveTextContent("vinculado a 1 sala");
    fireEvent.click(within(dlg).getByRole("button", { name: "Desativar em vez disso" }));
    await waitFor(() => expect(adminService.toggleService).toHaveBeenCalledTimes(2));
  });
});
