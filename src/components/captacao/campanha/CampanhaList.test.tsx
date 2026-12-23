import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

const navigate = vi.fn();
vi.mock("react-router", () => ({ useNavigate: () => navigate }));
vi.mock("@/services/captacaoService", () => ({ captacaoService: { listCampanhas: vi.fn(), listActionTypes: vi.fn() } }));

import { captacaoService } from "@/services/captacaoService";
import { ApiError } from "@/lib/apiClient";
import { services, units } from "../testFixtures";
import { CampanhaList } from "./CampanhaList";
import { makeListItem } from "./testFixtures";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const list = vi.mocked(captacaoService.listCampanhas);
const tipo = (id: number, nome: string, ativo = true) => ({ id, nome, descricao: null, ativo, campaignCount: 1, createdAt: "2026-11-01T00:00:00Z", updatedAt: "2026-11-01T00:00:00Z" });
beforeEach(() => vi.mocked(captacaoService.listActionTypes).mockResolvedValue({ items: [tipo(2, "Mutirão"), tipo(6, "Estoque crítico"), tipo(9, "Antigo", false)], total: 3 }));
const page = (items = [makeListItem()], total = items.length, p = 1) => ({ items, total, page: p, limit: 12 });
const renderList = () => render(<CampanhaList units={units} services={services} />);

describe("CampanhaList", () => {
  it("lista as campanhas em tabela com status efetivo, tipo, unidade, período e progresso da meta", async () => {
    list.mockResolvedValue(page([
      makeListItem(),
      makeListItem({ id: 4, name: "Estoque Crítico", campaignCode: "CRITICO", status: "ACTIVE", effectiveStatus: "ENDED", actionTypeId: 6, actionTypeName: "Estoque crítico", unitId: 2, unitName: "Unidade Norte", serviceId: 20, serviceName: "Triagem Norte" }),
    ]));
    renderList();
    const cards = within(await screen.findByRole("list", { name: "Campanhas" })).getAllByRole("listitem");
    expect(cards).toHaveLength(2);
    expect(within(cards[0]).getByText("Ativa")).toBeInTheDocument();
    expect(within(cards[0]).getByText("Mutirão")).toBeInTheDocument();
    expect(cards[0]).toHaveTextContent("Hemocentro");
    expect(within(cards[0]).getByText(/01\/11\/2026 a 30\/11\/2026/)).toBeInTheDocument();
    expect(within(cards[0]).getByRole("progressbar", { name: /Doadores \(compareceram\): 150 de 300 \(50%\)/ })).toBeInTheDocument();
    // O badge usa o status EFETIVO: ACTIVE com período vencido aparece como Encerrada.
    expect(within(cards[1]).getByText("Encerrada")).toBeInTheDocument();
    expect(within(cards[1]).queryByText("Ativa")).not.toBeInTheDocument();
  });

  it("mostra os nomes de unidade e serviço que o back manda, inclusive os de item removido", async () => {
    list.mockResolvedValue(page([
      // Nome vindo do back vence a lista local (unidade 1 aqui é "Hemocentro"): o front não resolve mais por id.
      makeListItem({ unitName: "Hemocentro Regional", serviceName: "Doação de sangue" }),
      makeListItem({ id: 7, name: "Antiga", unitId: 99, unitName: "Unidade removida", serviceId: 98, serviceName: "Serviço removido" }),
    ]));
    renderList();
    const cards = within(await screen.findByRole("list", { name: "Campanhas" })).getAllByRole("listitem");
    expect(cards[0]).toHaveTextContent("Hemocentro Regional · Doação de sangue");
    expect(cards[1]).toHaveTextContent("Unidade removida · Serviço removido");
    expect(cards[1]).not.toHaveTextContent("#99");
  });

  it("mostra os indicadores agregados da página e avisa quando a meta é superada", async () => {
    const over = makeListItem({ id: 5, name: "Superada", indicators: { ...makeListItem().indicators, attended: 400, progress: { donors: { goal: 300, value: 400, pct: 133 }, appointments: { goal: null, value: 0, pct: null } } } });
    list.mockResolvedValue(page([makeListItem(), over]));
    renderList();
    const totals = await screen.findByLabelText("Indicadores desta página");
    expect(within(totals).getByText("Campanhas ativas").nextElementSibling).toHaveTextContent("2 de 2");
    expect(within(totals).getByText("Agendas vinculadas").nextElementSibling).toHaveTextContent("4");
    expect(screen.getByText("Meta superada.")).toBeInTheDocument();
  });

  it("filtra no servidor por situação, tipo, unidade e serviço, volta à página 1 e limpa os filtros", async () => {
    list.mockResolvedValue(page());
    renderList();
    await screen.findByRole("list", { name: "Campanhas" });
    expect(list).toHaveBeenLastCalledWith({ status: undefined, actionTypeId: undefined, unitId: undefined, serviceId: undefined, q: undefined, page: 1, limit: 12 });

    fireEvent.change(screen.getByLabelText("Situação"), { target: { value: "PAUSED" } });
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ status: "PAUSED", page: 1 })));
    await screen.findByRole("option", { name: "Antigo (inativo)" });
    fireEvent.change(screen.getByLabelText("Tipo de ação"), { target: { value: "2" } });
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ status: "PAUSED", actionTypeId: 2 })));
    fireEvent.change(screen.getByLabelText("Unidade"), { target: { value: "2" } });
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ unitId: 2 })));
    // Só serviços da unidade escolhida.
    expect(within(screen.getByLabelText("Serviço")).queryByRole("option", { name: "Coleta" })).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Serviço"), { target: { value: "20" } });
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ unitId: 2, serviceId: 20 })));

    fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }));
    await waitFor(() => expect(list).toHaveBeenLastCalledWith({ status: undefined, actionTypeId: undefined, unitId: undefined, serviceId: undefined, q: undefined, page: 1, limit: 12 }));
  });

  it("busca por nome/código só vai ao servidor com 2+ letras, depois de uma pausa", async () => {
    list.mockResolvedValue(page());
    renderList();
    await screen.findByRole("list", { name: "Campanhas" });
    const calls = list.mock.calls.length;
    fireEvent.change(screen.getByLabelText(/Buscar por nome ou código/), { target: { value: "m" } });
    await new Promise((r) => setTimeout(r, 400));
    expect(list.mock.calls.length).toBe(calls);
    fireEvent.change(screen.getByLabelText(/Buscar por nome ou código/), { target: { value: "mutirão" } });
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ q: "mutirão" })));
  });

  it("pagina: Anterior desabilitado na 1ª, Próxima pede a página 2", async () => {
    list.mockResolvedValue(page([makeListItem()], 30, 1));
    renderList();
    expect(await screen.findByText("Página 1 de 3")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Anterior/ })).toBeDisabled();
    list.mockResolvedValue(page([makeListItem({ id: 9, name: "Segunda página" })], 30, 2));
    fireEvent.click(screen.getByRole("button", { name: /Próxima/ }));
    await waitFor(() => expect(list).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 })));
    expect(await screen.findByText("Segunda página")).toBeInTheDocument();
    expect(screen.getByText("Página 2 de 3")).toBeInTheDocument();
  });

  it("sem campanhas: estado vazio amigável leva ao assistente; com filtro, mensagem de filtro", async () => {
    list.mockResolvedValue(page([], 0));
    renderList();
    fireEvent.click(await screen.findByRole("button", { name: /Criar primeira campanha/ }));
    expect(navigate).toHaveBeenLastCalledWith("/captacao/campanhas/nova");
    fireEvent.change(screen.getByLabelText("Situação"), { target: { value: "ENDED" } });
    expect(await screen.findByText(/Nenhuma campanha para os filtros selecionados/)).toBeInTheDocument();
  });

  it("erro de carregamento mostra alerta com nova tentativa", async () => {
    list.mockRejectedValueOnce(new ApiError("Fora do ar", 500));
    renderList();
    expect(await screen.findByRole("alert")).toHaveTextContent("Fora do ar");
    list.mockResolvedValue(page());
    fireEvent.click(screen.getByRole("button", { name: /Tentar novamente/ }));
    expect(await screen.findByRole("list", { name: "Campanhas" })).toBeInTheDocument();
  });

  it("Nova campanha e Gerenciar navegam pelas rotas", async () => {
    list.mockResolvedValue(page());
    renderList();
    fireEvent.click(await screen.findByRole("button", { name: /Nova campanha/ }));
    expect(navigate).toHaveBeenLastCalledWith("/captacao/campanhas/nova");
    fireEvent.click(screen.getByRole("button", { name: "Gerenciar campanha Mutirão de Verão" }));
    expect(navigate).toHaveBeenLastCalledWith("/captacao/campanhas/3");
  });

  it("Duplicar leva ao assistente com ?clone=id e Exportar CSV baixa só agregados da página", async () => {
    const dl = await import("@/lib/downloadFile");
    const spy = vi.spyOn(dl, "downloadText").mockImplementation(() => {});
    list.mockResolvedValue(page());
    renderList();
    fireEvent.click(await screen.findByRole("button", { name: "Duplicar campanha Mutirão de Verão" }));
    expect(navigate).toHaveBeenLastCalledWith("/captacao/campanhas/nova?clone=3");
    fireEvent.click(screen.getByRole("button", { name: /Exportar CSV das campanhas desta página/ }));
    expect(spy.mock.calls[0][1]).toMatch(/^campanhas-\d{8}\.csv$/);
    expect(spy.mock.calls[0][0]).toContain("Mutirão de Verão");
    spy.mockRestore();
  });
});
