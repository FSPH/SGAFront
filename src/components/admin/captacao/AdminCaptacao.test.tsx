import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("@/services/captacaoService", () => ({
  captacaoService: { listAgendas: vi.fn(), deleteAgenda: vi.fn(), getAgenda: vi.fn(), getQuestionnaire: vi.fn(), preview: vi.fn() },
}));

import { captacaoService } from "@/services/captacaoService";
import { ApiError } from "@/lib/apiClient";
import { AdminCaptacao } from "./AdminCaptacao";
import { makeAgenda, services, units } from "./testFixtures";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const agendas = [
  makeAgenda(),
  makeAgenda({ id: 8, name: "Coleta Norte", slug: "coleta-norte", unitId: 2, serviceId: 20, status: "DRAFT", publishedQuestionnaireId: 3 }),
];

describe("AdminCaptacao", () => {
  it("lista as agendas em cards com unidade, serviço, situação e triagem", async () => {
    vi.mocked(captacaoService.listAgendas).mockResolvedValue(agendas);
    render(<AdminCaptacao units={units} services={services} />);
    const list = await screen.findByRole("list", { name: "Agendas" });
    const cards = within(list).getAllByRole("listitem");
    expect(cards).toHaveLength(2);
    expect(within(cards[0]).getByText("Doação Centro")).toBeInTheDocument();
    expect(within(cards[0]).getByText("Hemocentro")).toBeInTheDocument();
    expect(within(cards[0]).getByText("Ativa")).toBeInTheDocument();
    expect(within(cards[0]).getByText(/Sem triagem publicada/)).toBeInTheDocument();
    expect(within(cards[1]).getByText("Rascunho")).toBeInTheDocument();
    expect(within(cards[1]).getByText(/^\s*Triagem publicada/)).toBeInTheDocument();
  });

  it("filtra por unidade/situação no servidor e por serviço no cliente", async () => {
    vi.mocked(captacaoService.listAgendas).mockResolvedValue(agendas);
    render(<AdminCaptacao units={units} services={services} />);
    await screen.findByRole("list", { name: "Agendas" });
    expect(captacaoService.listAgendas).toHaveBeenLastCalledWith({ unitId: undefined, status: undefined });

    fireEvent.change(screen.getByLabelText("Situação"), { target: { value: "DRAFT" } });
    await waitFor(() => expect(captacaoService.listAgendas).toHaveBeenLastCalledWith({ unitId: undefined, status: "DRAFT" }));
    fireEvent.change(screen.getByLabelText("Unidade"), { target: { value: "2" } });
    await waitFor(() => expect(captacaoService.listAgendas).toHaveBeenLastCalledWith({ unitId: 2, status: "DRAFT" }));
    // As opções de serviço seguem a unidade escolhida.
    expect(within(screen.getByLabelText("Serviço")).queryByRole("option", { name: "Coleta" })).not.toBeInTheDocument();

    fireEvent.change(screen.getByLabelText("Serviço"), { target: { value: "20" } });
    const list = await screen.findByRole("list", { name: "Agendas" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
    expect(within(list).getByText("Coleta Norte")).toBeInTheDocument();
  });

  it("mostra estado vazio amigável com ação de criar", async () => {
    vi.mocked(captacaoService.listAgendas).mockResolvedValue([]);
    render(<AdminCaptacao units={units} services={services} />);
    expect(await screen.findByText("Nenhuma agenda de captação")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Criar primeira agenda/ }));
    expect(await screen.findByRole("dialog", { name: "Nova agenda de captação" })).toBeInTheDocument();
  });

  it("mostra erro de carga com tentar novamente", async () => {
    vi.mocked(captacaoService.listAgendas).mockRejectedValueOnce(new ApiError("Acesso negado", 403)).mockResolvedValue(agendas);
    render(<AdminCaptacao units={units} services={services} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Acesso negado");
    fireEvent.click(screen.getByRole("button", { name: /Tentar novamente/ }));
    expect(await screen.findByRole("list", { name: "Agendas" })).toBeInTheDocument();
  });

  it("confirma a exclusão e informa quando o back recusa (agenda com agendamentos)", async () => {
    vi.mocked(captacaoService.listAgendas).mockResolvedValue(agendas);
    vi.mocked(captacaoService.deleteAgenda).mockRejectedValue(
      new ApiError("A agenda tem agendamentos; inative-a em vez de excluir", 409, "HAS_APPOINTMENTS"),
    );
    render(<AdminCaptacao units={units} services={services} />);
    fireEvent.click(await screen.findByRole("button", { name: "Excluir agenda Doação Centro" }));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Sim, Excluir" }));
    await waitFor(() => expect(captacaoService.deleteAgenda).toHaveBeenCalledWith(7));
    expect(await screen.findByText(/inative-a em vez de excluir/)).toBeInTheDocument();
  });

  it("sinaliza agenda ativa fora do ar no site (texto exigido ausente) no card e no gerenciador", async () => {
    const offline = makeAgenda({ publishedQuestionnaireId: 3, healthConsentText: null });
    vi.mocked(captacaoService.listAgendas).mockResolvedValue([offline]);
    vi.mocked(captacaoService.getAgenda).mockResolvedValue(offline);
    vi.mocked(captacaoService.getQuestionnaire).mockResolvedValue({ draft: null, published: null, versions: [] });
    render(<AdminCaptacao units={units} services={services} />);
    const card = within(await screen.findByRole("list", { name: "Agendas" })).getByRole("listitem");
    expect(within(card).getByText(/Fora do ar no site/)).toHaveTextContent("falta texto do consentimento de dados de saúde");

    fireEvent.click(within(card).getByRole("button", { name: /Configurar agenda/ }));
    const banner = await screen.findByRole("alert");
    expect(banner).toHaveTextContent(/fora do ar no site.*falta texto do consentimento de dados de saúde/);
    fireEvent.click(within(banner).getByRole("button", { name: /Corrigir agora/ }));
    expect(await screen.findByRole("dialog", { name: "Editar agenda" })).toBeInTheDocument();
  });

  it("abre a busca por titular", async () => {
    vi.mocked(captacaoService.listAgendas).mockResolvedValue(agendas);
    render(<AdminCaptacao units={units} services={services} />);
    await screen.findByRole("list", { name: "Agendas" });
    fireEvent.click(screen.getByRole("button", { name: /Buscar titular/ }));
    expect(await screen.findByRole("dialog", { name: "Buscar agendamentos de um titular" })).toBeInTheDocument();
  });

  it("não filtra pela unidade do operador: sem filtro escolhido, pede todas as agendas", async () => {
    vi.mocked(captacaoService.listAgendas).mockResolvedValue(agendas);
    render(<AdminCaptacao units={units} services={services} />);
    await screen.findByRole("list", { name: "Agendas" });
    expect(captacaoService.listAgendas).toHaveBeenCalledWith({ unitId: undefined, status: undefined });
  });

  it("abre a configuração da agenda com as abas e volta para a lista", async () => {
    vi.mocked(captacaoService.listAgendas).mockResolvedValue(agendas);
    vi.mocked(captacaoService.getAgenda).mockResolvedValue(agendas[0]);
    vi.mocked(captacaoService.getQuestionnaire).mockResolvedValue({ draft: null, published: null, versions: [] });
    render(<AdminCaptacao units={units} services={services} />);
    fireEvent.click(await screen.findByRole("button", { name: "Configurar agenda Doação Centro" }));
    expect(await screen.findByRole("tab", { name: /Horários/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getByRole("tab", { name: /Agendamentos/ })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Agendas$/ }));
    expect(await screen.findByRole("list", { name: "Agendas" })).toBeInTheDocument();
  });
});
