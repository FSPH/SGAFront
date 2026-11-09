import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router";

vi.mock("@/services/captacaoPublicService", () => ({
  captacaoPublicService: { listAgendas: vi.fn(), getFilters: vi.fn() },
}));

import { captacaoPublicService } from "@/services/captacaoPublicService";
import { ApiError } from "@/lib/apiClient";
import { AgendarLista } from "./AgendarLista";

const svc = vi.mocked(captacaoPublicService);
const item = (n: number, extra = {}) => ({
  slug: `agenda-${n}`, name: `Agenda ${n}`, description: n === 1 ? "Doação de sangue" : null,
  unit: { id: 1, name: "Hemocentro" }, service: { id: 10, name: "Doação" }, ...extra,
});
const filters = { services: [{ id: 10, name: "Doação" }, { id: 20, name: "Plaquetas" }], units: [{ id: 1, name: "Hemocentro" }, { id: 2, name: "Norte" }] };

const renderIt = (path = "/agendar?servico=10") => render(<MemoryRouter initialEntries={[path]}><AgendarLista /></MemoryRouter>);

beforeEach(() => { svc.getFilters.mockResolvedValue(filters); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("AgendarLista", () => {
  it("passo 1: mostra os serviços (sem listar agendas) e cada um leva às agendas daquele serviço", async () => {
    renderIt("/agendar");
    const list = await screen.findByRole("list", { name: "Serviços disponíveis" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(2);
    expect(within(list).getByRole("link", { name: "Ver agendas de Plaquetas" })).toHaveAttribute("href", "/agendar?servico=20");
    expect(svc.listAgendas).not.toHaveBeenCalled();
  });

  it("passo 1 sem serviços: mensagem de nenhuma agenda aberta", async () => {
    svc.getFilters.mockResolvedValue({ services: [], units: [] });
    renderIt("/agendar");
    expect(await screen.findByText("Nenhuma agenda aberta no momento")).toBeInTheDocument();
  });

  it("serviço desconhecido na URL volta para a escolha de serviços", async () => {
    renderIt("/agendar?servico=999");
    expect(await screen.findByRole("list", { name: "Serviços disponíveis" })).toBeInTheDocument();
    expect(svc.listAgendas).not.toHaveBeenCalled();
  });

  it("mesmo com um único serviço mostra a escolha de serviços primeiro", async () => {
    svc.getFilters.mockResolvedValue({ services: [{ id: 10, name: "Doação" }], units: [{ id: 1, name: "Hemocentro" }] });
    renderIt("/agendar");
    const list = await screen.findByRole("list", { name: "Serviços disponíveis" });
    expect(within(list).getAllByRole("listitem")).toHaveLength(1);
    expect(svc.listAgendas).not.toHaveBeenCalled();
  });

  it("passo 2: lista só as agendas do serviço, com cards e link de voltar", async () => {
    svc.listAgendas.mockResolvedValue({ agendas: [item(1), item(2)], nextCursor: null });
    renderIt();
    expect(screen.getByText("Carregando…")).toBeInTheDocument();
    const list = await screen.findByRole("list", { name: "Agendas disponíveis" });
    expect(svc.listAgendas).toHaveBeenLastCalledWith({ serviceId: 10, unitId: undefined, limit: 12 });
    const cards = within(list).getAllByRole("listitem");
    expect(cards).toHaveLength(2);
    expect(within(cards[0]).getByText("Doação de sangue")).toBeInTheDocument();
    expect(within(cards[0]).getByRole("link", { name: "Agendar: Agenda 1" })).toHaveAttribute("href", "/agendar/agenda-1");
    expect(screen.getByRole("heading", { name: "Doação" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Todos os serviços/ })).toHaveAttribute("href", "/agendar");
    expect(screen.queryByRole("button", { name: /Carregar mais/ })).not.toBeInTheDocument();
  });

  it("filtra por unidade dentro do serviço, no servidor", async () => {
    svc.listAgendas.mockResolvedValue({ agendas: [item(1)], nextCursor: null });
    renderIt();
    await screen.findByRole("list", { name: "Agendas disponíveis" });
    expect(screen.queryByLabelText("Serviço")).not.toBeInTheDocument();
    fireEvent.change(await screen.findByLabelText("Unidade"), { target: { value: "2" } });
    await waitFor(() => expect(svc.listAgendas).toHaveBeenLastCalledWith({ serviceId: 10, unitId: 2, limit: 12 }));
  });

  it("carregar mais usa o cursor e acrescenta sem duplicar", async () => {
    svc.listAgendas
      .mockResolvedValueOnce({ agendas: [item(1), item(2)], nextCursor: "cur1" })
      .mockResolvedValueOnce({ agendas: [item(2), item(3)], nextCursor: null });
    renderIt();
    fireEvent.click(await screen.findByRole("button", { name: "Carregar mais agendas" }));
    await waitFor(() => expect(within(screen.getByRole("list", { name: "Agendas disponíveis" })).getAllByRole("listitem")).toHaveLength(3));
    expect(svc.listAgendas).toHaveBeenLastCalledWith({ serviceId: 10, unitId: undefined, limit: 12, cursor: "cur1" });
    expect(screen.queryByRole("button", { name: "Carregar mais agendas" })).not.toBeInTheDocument();
  });

  it("estado vazio no serviço e vazio com unidade (com limpar)", async () => {
    svc.listAgendas.mockResolvedValue({ agendas: [], nextCursor: null });
    renderIt();
    expect(await screen.findByText("Nenhuma agenda aberta no momento")).toBeInTheDocument();
    fireEvent.change(await screen.findByLabelText("Unidade"), { target: { value: "2" } });
    expect(await screen.findByText("Nenhuma agenda para a unidade selecionada.")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Limpar filtros" })[0]);
    await waitFor(() => expect(svc.listAgendas).toHaveBeenLastCalledWith({ serviceId: 10, unitId: undefined, limit: 12 }));
  });

  it("erro amigável com tentar novamente (sem mensagem técnica)", async () => {
    svc.listAgendas.mockRejectedValueOnce(new ApiError("HTTP 500 stack...", 500, "INTERNAL"));
    renderIt();
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).not.toMatch(/stack|HTTP 500/);
    svc.listAgendas.mockResolvedValueOnce({ agendas: [item(1)], nextCursor: null });
    fireEvent.click(screen.getByRole("button", { name: /Tentar novamente/i }));
    expect(await screen.findByRole("list", { name: "Agendas disponíveis" })).toBeInTheDocument();
  });

  it("sem os filtros (falha em /filtros) ainda lista todas as agendas", async () => {
    svc.getFilters.mockRejectedValue(new ApiError("x", 500, "INTERNAL"));
    svc.listAgendas.mockResolvedValue({ agendas: [item(1)], nextCursor: null });
    renderIt("/agendar");
    expect(await screen.findByRole("list", { name: "Agendas disponíveis" })).toBeInTheDocument();
    expect(svc.listAgendas).toHaveBeenLastCalledWith({ serviceId: undefined, unitId: undefined, limit: 12 });
  });
});
