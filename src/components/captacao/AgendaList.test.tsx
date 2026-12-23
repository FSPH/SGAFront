import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const navigate = vi.fn();
vi.mock("react-router", () => ({ useNavigate: () => navigate }));
vi.mock("@/services/captacaoService", () => ({ captacaoService: { listAgendas: vi.fn(), deleteAgenda: vi.fn(), updateAgenda: vi.fn() } }));

import { captacaoService } from "@/services/captacaoService";
import { ApiError } from "@/lib/apiClient";
import { AgendaList } from "./AgendaList";
import { makeAgenda, services, units } from "./testFixtures";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const agendas = [
  makeAgenda(),
  makeAgenda({ id: 8, name: "Coleta Norte", slug: "coleta-norte", unitId: 2, serviceId: 20, status: "DRAFT", publishedQuestionnaireId: 3 }),
];

describe("AgendaList", () => {
  it("lista as agendas em tabela com unidade, serviço, situação e triagem", async () => {
    vi.mocked(captacaoService.listAgendas).mockResolvedValue(agendas);
    render(<AgendaList units={units} services={services} />);
    const cards = within(await screen.findByRole("list", { name: "Agendas" })).getAllByRole("listitem");
    expect(cards).toHaveLength(2);
    expect(cards[0]).toHaveTextContent("Hemocentro");
    expect(within(cards[0]).getByText("Ativa")).toBeInTheDocument();
    expect(within(cards[0]).getByText(/Sem triagem publicada/)).toBeInTheDocument();
    expect(within(cards[1]).getByText("Rascunho")).toBeInTheDocument();
  });

  it("filtra por unidade/situação no servidor e por serviço no cliente", async () => {
    vi.mocked(captacaoService.listAgendas).mockResolvedValue(agendas);
    render(<AgendaList units={units} services={services} />);
    await screen.findByRole("list", { name: "Agendas" });
    expect(captacaoService.listAgendas).toHaveBeenLastCalledWith({ unitId: undefined, status: undefined });
    fireEvent.change(screen.getByLabelText("Situação"), { target: { value: "DRAFT" } });
    await waitFor(() => expect(captacaoService.listAgendas).toHaveBeenLastCalledWith({ unitId: undefined, status: "DRAFT" }));
    fireEvent.change(screen.getByLabelText("Unidade"), { target: { value: "2" } });
    await waitFor(() => expect(captacaoService.listAgendas).toHaveBeenLastCalledWith({ unitId: 2, status: "DRAFT" }));
    fireEvent.change(screen.getByLabelText("Serviço"), { target: { value: "20" } });
    const list = await screen.findByRole("list", { name: "Agendas" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
  });

  it("agenda gerada por campanha ganha um selo com link para a campanha; avulsa não", async () => {
    vi.mocked(captacaoService.listAgendas).mockResolvedValue([makeAgenda({ campanhaId: 3 }), makeAgenda({ id: 8, name: "Avulsa", slug: "avulsa", campanhaId: null })]);
    render(<AgendaList units={units} services={services} />);
    const cards = within(await screen.findByRole("list", { name: "Agendas" })).getAllByRole("listitem");
    const link = within(cards[0]).getByRole("link", { name: /Campanha vinculada da agenda Doação Centro/ });
    expect(link).toHaveAttribute("href", "#/captacao/campanhas/3");
    expect(within(cards[1]).queryByRole("link")).not.toBeInTheDocument();
  });

  it("estado vazio leva ao wizard de nova agenda", async () => {
    vi.mocked(captacaoService.listAgendas).mockResolvedValue([]);
    render(<AgendaList units={units} services={services} />);
    fireEvent.click(await screen.findByRole("button", { name: /Criar primeira agenda/ }));
    expect(navigate).toHaveBeenCalledWith("/captacao/agendas/nova");
  });

  it("Criar agenda e Editar navegam pelas rotas", async () => {
    vi.mocked(captacaoService.listAgendas).mockResolvedValue(agendas);
    render(<AgendaList units={units} services={services} />);
    fireEvent.click(await screen.findByRole("button", { name: /Criar agenda/ }));
    expect(navigate).toHaveBeenLastCalledWith("/captacao/agendas/nova");
    fireEvent.click(screen.getByRole("button", { name: "Configurar agenda Doação Centro" }));
    expect(navigate).toHaveBeenLastCalledWith("/captacao/agendas/7/configurar");
    fireEvent.click(screen.getByRole("button", { name: "Configurar agenda Coleta Norte" }));
    expect(navigate).toHaveBeenLastCalledWith("/captacao/agendas/8/configurar");
  });

  it("mostra erro de carga com tentar novamente", async () => {
    vi.mocked(captacaoService.listAgendas).mockRejectedValueOnce(new ApiError("Acesso negado", 403)).mockResolvedValue(agendas);
    render(<AgendaList units={units} services={services} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Acesso negado");
    fireEvent.click(screen.getByRole("button", { name: /Tentar novamente/ }));
    expect(await screen.findByRole("list", { name: "Agendas" })).toBeInTheDocument();
  });

  it("confirma a exclusão e informa quando o back recusa", async () => {
    vi.mocked(captacaoService.listAgendas).mockResolvedValue(agendas);
    vi.mocked(captacaoService.deleteAgenda).mockRejectedValue(new ApiError("A agenda tem agendamentos; inative-a em vez de excluir", 409, "HAS_APPOINTMENTS"));
    render(<AgendaList units={units} services={services} />);
    fireEvent.click(await screen.findByRole("button", { name: "Excluir agenda Doação Centro" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Sim, Excluir" }));
    await waitFor(() => expect(captacaoService.deleteAgenda).toHaveBeenCalledWith(7));
    expect(await screen.findByText(/inative-a em vez de excluir/)).toBeInTheDocument();
  });

  it("409 AGENDA_EM_CONVOCACAO: explica que a agenda está ligada a convocações", async () => {
    vi.mocked(captacaoService.listAgendas).mockResolvedValue(agendas);
    vi.mocked(captacaoService.deleteAgenda).mockRejectedValue(new ApiError(
      "A agenda está ligada a convocações de doadores por WhatsApp; inative-a em vez de excluir", 409, "AGENDA_EM_CONVOCACAO",
    ));
    render(<AgendaList units={units} services={services} />);
    fireEvent.click(await screen.findByRole("button", { name: "Excluir agenda Doação Centro" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Sim, Excluir" }));
    await waitFor(() => expect(captacaoService.deleteAgenda).toHaveBeenCalledWith(7));
    expect(await screen.findByText(/ligada a convocações de doadores por WhatsApp/)).toBeInTheDocument();
  });

  it("exclui com sucesso e remove o card", async () => {
    vi.mocked(captacaoService.listAgendas).mockResolvedValue(agendas);
    vi.mocked(captacaoService.deleteAgenda).mockResolvedValue({ success: true });
    render(<AgendaList units={units} services={services} />);
    fireEvent.click(await screen.findByRole("button", { name: "Excluir agenda Doação Centro" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Sim, Excluir" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Excluir agenda Doação Centro" })).not.toBeInTheDocument());
  });

  it("a linha mostra só vagas e antecedência (o intervalo vive nas janelas) e abre a busca por titular", async () => {
    vi.mocked(captacaoService.listAgendas).mockResolvedValue([makeAgenda({ slotCapacity: 2, maxAdvanceDays: 30 })]);
    render(<AgendaList units={units} services={services} />);
    const card = within(await screen.findByRole("list", { name: "Agendas" })).getByRole("listitem");
    expect(card).toHaveTextContent("2 vaga(s)/horário · até 30 dia(s)");
    expect(card).not.toHaveTextContent(/\d+ min ·/);
    fireEvent.click(screen.getByRole("button", { name: /Buscar titular/ }));
    expect(await screen.findByRole("dialog", { name: "Buscar agendamentos de um titular" })).toBeInTheDocument();
  });

  it("cada agenda tem Editar, Desativar (ativa) ou Ativar (rascunho e inativa) e Excluir", async () => {
    vi.mocked(captacaoService.listAgendas).mockResolvedValue([...agendas, makeAgenda({ id: 9, name: "Parada", slug: "parada", status: "INACTIVE" })]);
    render(<AgendaList units={units} services={services} />);
    const cards = within(await screen.findByRole("list", { name: "Agendas" })).getAllByRole("listitem");
    expect(within(cards[0]).getAllByRole("button").map((b) => b.textContent?.trim())).toEqual(["Editar", "Desativar", "Excluir"]);
    expect(within(cards[1]).getAllByRole("button").map((b) => b.textContent?.trim())).toEqual(["Editar", "Ativar", "Excluir"]);
    expect(within(cards[2]).getAllByRole("button").map((b) => b.textContent?.trim())).toEqual(["Editar", "Ativar", "Excluir"]);
  });

  it("Desativar e Ativar mudam a situação pelo servidor e atualizam a linha; erro do servidor é mostrado", async () => {
    vi.mocked(captacaoService.listAgendas).mockResolvedValue(agendas);
    vi.mocked(captacaoService.updateAgenda).mockResolvedValueOnce(makeAgenda({ status: "INACTIVE" }));
    render(<AgendaList units={units} services={services} />);
    fireEvent.click(await screen.findByRole("button", { name: "Desativar agenda Doação Centro" }));
    await waitFor(() => expect(captacaoService.updateAgenda).toHaveBeenCalledWith(7, { status: "INACTIVE" }));
    const activate = await screen.findByRole("button", { name: "Ativar agenda Doação Centro", hidden: true });
    vi.mocked(captacaoService.updateAgenda).mockRejectedValueOnce(new ApiError("Falta uma janela de horário", 422));
    fireEvent.click(activate);
    expect(await screen.findByText(/Falta uma janela de horário/)).toBeInTheDocument();
  });
});
