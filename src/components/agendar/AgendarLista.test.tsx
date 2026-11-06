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

const renderIt = () => render(<MemoryRouter><AgendarLista /></MemoryRouter>);

beforeEach(() => { svc.getFilters.mockResolvedValue(filters); });
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe("AgendarLista", () => {
  it("mostra skeleton e depois os cards com link para a agenda", async () => {
    svc.listAgendas.mockResolvedValue({ agendas: [item(1), item(2)], nextCursor: null });
    renderIt();
    expect(screen.getByText("Carregando…")).toBeInTheDocument();
    const list = await screen.findByRole("list", { name: "Agendas disponíveis" });
    const cards = within(list).getAllByRole("listitem");
    expect(cards).toHaveLength(2);
    expect(within(cards[0]).getByText("Doação de sangue")).toBeInTheDocument();
    expect(within(cards[0]).getByRole("link", { name: "Agendar: Agenda 1" })).toHaveAttribute("href", "/agendar/agenda-1");
    expect(screen.queryByRole("button", { name: /Carregar mais/ })).not.toBeInTheDocument();
  });

  it("filtra por serviço e unidade no servidor", async () => {
    svc.listAgendas.mockResolvedValue({ agendas: [item(1)], nextCursor: null });
    renderIt();
    await screen.findByRole("list", { name: "Agendas disponíveis" });
    expect(svc.listAgendas).toHaveBeenLastCalledWith({ serviceId: undefined, unitId: undefined, limit: 12 });
    fireEvent.change(await screen.findByLabelText("Serviço"), { target: { value: "20" } });
    await waitFor(() => expect(svc.listAgendas).toHaveBeenLastCalledWith({ serviceId: 20, unitId: undefined, limit: 12 }));
    fireEvent.change(screen.getByLabelText("Unidade"), { target: { value: "2" } });
    await waitFor(() => expect(svc.listAgendas).toHaveBeenLastCalledWith({ serviceId: 20, unitId: 2, limit: 12 }));
  });

  it("carregar mais usa o cursor e acrescenta sem duplicar", async () => {
    svc.listAgendas
      .mockResolvedValueOnce({ agendas: [item(1), item(2)], nextCursor: "cur1" })
      .mockResolvedValueOnce({ agendas: [item(2), item(3)], nextCursor: null });
    renderIt();
    fireEvent.click(await screen.findByRole("button", { name: "Carregar mais agendas" }));
    await waitFor(() => expect(within(screen.getByRole("list", { name: "Agendas disponíveis" })).getAllByRole("listitem")).toHaveLength(3));
    expect(svc.listAgendas).toHaveBeenLastCalledWith({ serviceId: undefined, unitId: undefined, limit: 12, cursor: "cur1" });
    expect(screen.queryByRole("button", { name: "Carregar mais agendas" })).not.toBeInTheDocument();
  });

  it("estado vazio sem filtros e com filtros (com limpar)", async () => {
    svc.listAgendas.mockResolvedValueOnce({ agendas: [], nextCursor: null });
    renderIt();
    expect(await screen.findByText("Nenhuma agenda aberta no momento")).toBeInTheDocument();
    cleanup();

    svc.listAgendas.mockResolvedValue({ agendas: [item(1)], nextCursor: null });
    renderIt();
    await screen.findByRole("list", { name: "Agendas disponíveis" });
    svc.listAgendas.mockResolvedValue({ agendas: [], nextCursor: null });
    fireEvent.change(screen.getByLabelText("Serviço"), { target: { value: "20" } });
    expect(await screen.findByText("Nenhuma agenda para os filtros selecionados.")).toBeInTheDocument();
    svc.listAgendas.mockResolvedValue({ agendas: [item(1)], nextCursor: null });
    fireEvent.click(screen.getAllByRole("button", { name: "Limpar filtros" })[0]);
    await screen.findByRole("list", { name: "Agendas disponíveis" });
  });

  it("erro amigável com tentar novamente (sem mensagem técnica)", async () => {
    svc.listAgendas.mockRejectedValueOnce(new ApiError("stack interna", 500));
    renderIt();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent(/indisponível/);
    expect(alert).not.toHaveTextContent("stack interna");
    svc.listAgendas.mockResolvedValue({ agendas: [item(1)], nextCursor: null });
    fireEvent.click(screen.getByRole("button", { name: /Tentar novamente/ }));
    await screen.findByRole("list", { name: "Agendas disponíveis" });
  });

  it("se /filtros falhar a lista continua e os selects somem", async () => {
    svc.getFilters.mockRejectedValue(new Error("x"));
    svc.listAgendas.mockResolvedValue({ agendas: [item(1)], nextCursor: null });
    renderIt();
    await screen.findByRole("list", { name: "Agendas disponíveis" });
    expect(screen.queryByLabelText("Serviço")).not.toBeInTheDocument();
  });
});
