import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("@/components/layout/Navbar", () => ({ Navbar: () => <nav aria-label="menu" /> }));
vi.mock("@/services/adminService", () => ({
  adminService: { updateWorkflow: vi.fn(), createWorkflow: vi.fn(), deleteWorkflow: vi.fn(), toggleWorkflow: vi.fn(), getWorkflowDiagram: vi.fn() },
}));

import { adminService } from "@/services/adminService";
import AdminWorkflows from "./AdminWorkflows";

const rooms: any[] = [
  { id: 1, name: "Guichê 1", room_type: "guiche", unit_id: 1, max_capacity: 1, priority_alternation_count: 0, services: [{ id: 10 }] },
  { id: 2, name: "Guichê 2", room_type: "guiche", unit_id: 1, max_capacity: 1, priority_alternation_count: 0, services: [{ id: 10 }] },
  { id: 3, name: "Sala outra", room_type: "sala", unit_id: 1, max_capacity: 1, priority_alternation_count: 4, services: [{ id: 99 }] },
];
const services: any[] = [{ id: 10, name: "Coleta", prefix: "C" }];
const workflow: any = {
  id: 5, name: "Fluxo coleta", description: "", is_active: 1, service_id: 10, service_name: "Coleta",
  steps: [
    { id: 70, name: "Triagem", step_order: 1, is_optional: 0, priority_alternation_count: 2, rooms: [{ id: 1, name: "Guichê 1", room_type: "guiche" }] },
    { id: 71, name: "Coleta", step_order: 2, is_optional: 0, priority_alternation_count: null, rooms: [{ id: 3, name: "Sala outra", room_type: "sala" }] },
  ],
};
const view = (list = [workflow]) => render(<AdminWorkflows workflows={list} services={services} rooms={rooms} onRefresh={() => {}} />);

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

describe("AdminWorkflows", () => {
  it("tabela do protótipo com serviço, número de etapas e situação", () => {
    view();
    expect(screen.getByRole("heading", { level: 1, name: "Fluxos de atendimento" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Coleta" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "2" })).toBeInTheDocument();
    expect(screen.getByText("Ativo")).toBeInTheDocument();
  });

  it("novo fluxo: o botão avisa o que falta e etapa só depois de escolher o serviço", () => {
    view();
    fireEvent.click(screen.getAllByRole("button", { name: /Novo fluxo/ })[0]);
    const panel = screen.getByRole("complementary", { name: "Novo fluxo" });
    expect(within(panel).getByRole("status")).toHaveTextContent("Para salvar falta: nome do fluxo, serviço, ao menos uma etapa.");
    expect(within(panel).getByRole("button", { name: "Salvar" })).toBeDisabled();
    expect(within(panel).getByRole("button", { name: "Adicionar etapa" })).toBeDisabled();
  });

  it("cria fluxo com etapa nova, sala e alternância", async () => {
    vi.mocked(adminService.createWorkflow).mockResolvedValue({});
    view();
    fireEvent.click(screen.getAllByRole("button", { name: /Novo fluxo/ })[0]);
    const panel = screen.getByRole("complementary", { name: "Novo fluxo" });
    fireEvent.change(within(panel).getByLabelText("Nome do fluxo *"), { target: { value: "Doação" } });
    fireEvent.change(within(panel).getByLabelText("Serviço vinculado *"), { target: { value: "10" } });
    fireEvent.click(within(panel).getByRole("button", { name: "Adicionar etapa" }));
    fireEvent.change(await within(panel).findByLabelText("Nome da etapa"), { target: { value: "Recepção" } });
    fireEvent.click(within(panel).getByRole("checkbox", { name: /Guichê 1/ }));
    fireEvent.click(within(panel).getAllByRole("button", { name: "Adicionar etapa" }).find((b) => !(b as HTMLButtonElement).disabled)!);
    const alt = within(panel).getByRole("group", { name: "Alternância de prioridade da etapa Recepção" });
    expect(within(alt).getByRole("status")).toHaveTextContent("0");
    fireEvent.click(within(alt).getByRole("button", { name: "Aumentar" }));
    fireEvent.click(within(alt).getByRole("button", { name: "Aumentar" }));
    expect(within(panel).getByText("Chama 1 normal após 2 prioridades seguidas")).toBeInTheDocument();
    fireEvent.click(within(panel).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(adminService.createWorkflow).toHaveBeenCalled());
    expect(vi.mocked(adminService.createWorkflow).mock.calls[0][0]).toMatchObject({
      name: "Doação", service_id: 10, is_active: true,
      steps: [{ name: "Recepção", step_order: 1, room_ids: [1], priority_alternation_count: 2, is_optional: 0 }],
    });
  });

  it("editar: etapa antiga herda a alternância da sala; mover reordena; salva a regra de cada etapa", async () => {
    vi.mocked(adminService.updateWorkflow).mockResolvedValue({});
    view();
    fireEvent.click(screen.getByRole("button", { name: "Editar fluxo Fluxo coleta" }));
    const panel = screen.getByRole("complementary", { name: "Editar fluxo" });
    const first = within(panel).getByRole("group", { name: "Alternância de prioridade da etapa Triagem" });
    const second = within(panel).getByRole("group", { name: "Alternância de prioridade da etapa Coleta" });
    expect(first).toHaveTextContent("2");
    expect(second).toHaveTextContent("4"); // sem regra própria: vale a da sala (4)

    fireEvent.click(within(panel).getAllByRole("button", { name: "Mover etapa para baixo" })[0]);
    fireEvent.click(within(panel).getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(adminService.updateWorkflow).toHaveBeenCalled());
    const [id, body] = vi.mocked(adminService.updateWorkflow).mock.calls[0];
    expect(id).toBe(5);
    expect(body.steps.map((s: any) => [s.name, s.step_order, s.room_ids, s.priority_alternation_count])).toEqual([["Coleta", 1, [3], 4], ["Triagem", 2, [1], 2]]);
  });

  it("editar nome/salas da etapa na própria linha; sem sala não conclui", async () => {
    view();
    fireEvent.click(screen.getByRole("button", { name: "Editar fluxo Fluxo coleta" }));
    const panel = screen.getByRole("complementary", { name: "Editar fluxo" });
    fireEvent.click(within(panel).getByRole("button", { name: "Editar etapa Triagem" }));
    fireEvent.click(within(panel).getByRole("checkbox", { name: /Guichê 1/ }));
    expect(within(panel).getByRole("alert")).toHaveTextContent(/ao menos uma sala/i);
    expect(within(panel).getByRole("button", { name: "Concluir edição" })).toBeDisabled();
    expect(within(panel).getByRole("button", { name: "Salvar" })).toBeDisabled(); // etapa em edição
    fireEvent.click(within(panel).getByRole("checkbox", { name: /Guichê 2/ }));
    fireEvent.click(within(panel).getByRole("button", { name: "Concluir edição" }));
    expect(within(panel).getByRole("button", { name: "Salvar" })).toBeEnabled();
  });

  it("desativar e excluir (com a alternativa de desativar)", async () => {
    vi.mocked(adminService.toggleWorkflow).mockResolvedValue({});
    view();
    fireEvent.click(screen.getByRole("button", { name: "Desativar fluxo Fluxo coleta" }));
    fireEvent.click(await screen.findByRole("button", { name: "Desativar", exact: true }));
    await waitFor(() => expect(adminService.toggleWorkflow).toHaveBeenCalledWith(5));
    fireEvent.click(screen.getByRole("button", { name: "Excluir fluxo Fluxo coleta" }));
    const dlg = await screen.findByRole("alertdialog");
    expect(dlg).toHaveTextContent("Senhas que já estão no fluxo terminam o caminho normalmente");
    fireEvent.click(within(dlg).getByRole("button", { name: "Desativar em vez disso" }));
    await waitFor(() => expect(adminService.toggleWorkflow).toHaveBeenCalledTimes(2));
  });
});

const diagram = (o: object = {}) => ({
  workflowId: 5, name: "Fluxo coleta", serviceName: "Coleta", period: "today", from: "", to: "", truncated: false,
  entries: 100, concluded: 80, exitedBefore: 6, absent: 4, inProgress: 10, avgTotalMin: 31,
  steps: [
    { order: 1, name: "Triagem", rooms: ["Guichê 1"], waitAvgMin: 6, waitP90Min: 11, serviceAvgMin: 4, queue: 3, serving: 2, exited: 2, exitReasons: [{ reason: "Inapto", count: 2 }], absent: 1, bottleneck: false },
    { order: 2, name: "Coleta", rooms: ["Sala outra"], waitAvgMin: 24, waitP90Min: null, serviceAvgMin: 11, queue: 0, serving: 0, exited: 0, exitReasons: [], absent: 0, bottleneck: true },
  ],
  ...o,
});

describe("AdminWorkflows: Visualizar", () => {
  it("abre o diagrama com KPIs, etapas, saídas e o selo de maior espera", async () => {
    vi.mocked(adminService.getWorkflowDiagram).mockResolvedValue(diagram() as never);
    view();
    fireEvent.click(screen.getByRole("button", { name: "Visualizar fluxo Fluxo coleta" }));
    const dlg = await screen.findByRole("dialog");
    expect(adminService.getWorkflowDiagram).toHaveBeenCalledWith(5, "today");
    expect(await within(dlg).findByText("Tempo total médio")).toBeInTheDocument();
    expect(within(dlg).getByText("31 min")).toBeInTheDocument();
    expect(within(dlg).getByText("24 min de espera")).toBeInTheDocument();
    expect(within(dlg).getByText("Maior espera", { selector: "span.rounded-full" })).toBeInTheDocument();
    expect(within(dlg).getByText("Inapto 2")).toBeInTheDocument();
    expect(within(dlg).getByText("Finalizados aqui: 2")).toBeInTheDocument();
    expect(within(dlg).getByText("80 (80%)")).toBeInTheDocument();
    expect(within(dlg).getByRole("img")).toHaveAccessibleName(/80 concluíram/);
  });

  it("troca o período e refaz a consulta; erro mostra aviso", async () => {
    vi.mocked(adminService.getWorkflowDiagram).mockResolvedValueOnce(diagram() as never).mockRejectedValueOnce(new Error("falhou"));
    view();
    fireEvent.click(screen.getByRole("button", { name: "Visualizar fluxo Fluxo coleta" }));
    const dlg = await screen.findByRole("dialog");
    await within(dlg).findByText("Tempo total médio");
    fireEvent.click(within(dlg).getByRole("button", { name: "Semana" }));
    expect(adminService.getWorkflowDiagram).toHaveBeenLastCalledWith(5, "week");
    expect(await within(dlg).findByRole("alert")).toHaveTextContent("falhou");
  });

  it("Editar fluxo fecha o diagrama e abre o painel", async () => {
    vi.mocked(adminService.getWorkflowDiagram).mockResolvedValue(diagram() as never);
    view();
    fireEvent.click(screen.getByRole("button", { name: "Visualizar fluxo Fluxo coleta" }));
    fireEvent.click(await screen.findByRole("button", { name: "Editar fluxo" }));
    expect(await screen.findByRole("complementary", { name: "Editar fluxo" })).toBeInTheDocument();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
