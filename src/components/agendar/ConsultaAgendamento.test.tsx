import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";

vi.mock("@/services/captacaoPublicService", () => ({
  captacaoPublicService: { getAppointment: vi.fn(), confirm: vi.fn(), cancel: vi.fn(), erase: vi.fn() },
}));

import { captacaoPublicService } from "@/services/captacaoPublicService";
import { ApiError } from "@/lib/apiClient";
import { ConsultaAgendamento } from "./ConsultaAgendamento";
import { makeAppointment, TOKEN } from "./testFixtures";

const svc = vi.mocked(captacaoPublicService);
const renderIt = (token = TOKEN) => render(<MemoryRouter><ConsultaAgendamento token={token} /></MemoryRouter>);

afterEach(() => { cleanup(); vi.clearAllMocks(); localStorage.clear(); sessionStorage.clear(); });

describe("ConsultaAgendamento", () => {
  it("mostra status, horário e as ações possíveis", async () => {
    svc.getAppointment.mockResolvedValue(makeAppointment());
    renderIt();
    expect(await screen.findByText("Doação Centro")).toBeInTheDocument();
    expect(screen.getByText("Agendado")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Cancelar agendamento/ })).toBeEnabled();
    expect(screen.queryByRole("button", { name: /Confirmar agendamento/ })).not.toBeInTheDocument();
    expect(svc.getAppointment).toHaveBeenCalledWith(TOKEN);
  });

  it("PENDENTE: confirma por botão (nunca automaticamente)", async () => {
    svc.getAppointment.mockResolvedValue(makeAppointment({ status: "PENDENTE_CONFIRMACAO", confirmable: true, confirmExpiresAt: "2026-11-12T12:30:00.000Z" }));
    svc.confirm.mockResolvedValue({ appointment: makeAppointment(), alreadyConfirmed: false, emailStatus: "PENDING" });
    renderIt();
    const btn = await screen.findByRole("button", { name: /Confirmar agendamento/ });
    expect(screen.getByText("Aguardando sua confirmação")).toBeInTheDocument();
    expect(svc.confirm).not.toHaveBeenCalled();
    fireEvent.click(btn);
    expect(await screen.findByText(/Agendamento confirmado!/)).toBeInTheDocument();
    expect(screen.getByText("Agendado")).toBeInTheDocument();
    expect(svc.confirm).toHaveBeenCalledWith(TOKEN);
  });

  it("cancelar pede confirmação e depois mostra o cancelamento", async () => {
    svc.getAppointment.mockResolvedValue(makeAppointment());
    svc.cancel.mockResolvedValue(makeAppointment({ status: "CANCELADO", cancelable: false }));
    renderIt();
    fireEvent.click(await screen.findByRole("button", { name: /Cancelar agendamento/ }));
    expect(svc.cancel).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Sim, cancelar" }));
    expect(await screen.findByText(/Agendamento cancelado/)).toBeInTheDocument();
    expect(screen.getByText("Cancelado")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Cancelar agendamento/ })).not.toBeInTheDocument();
  });

  it("excluir meus dados pede confirmação e termina em estado final sem dados", async () => {
    svc.getAppointment.mockResolvedValue(makeAppointment());
    svc.erase.mockResolvedValue({ deleted: true });
    renderIt();
    fireEvent.click(await screen.findByRole("button", { name: /Excluir meus dados/ }));
    expect(svc.erase).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Sim, excluir meus dados" }));
    expect(await screen.findByText("Seus dados foram excluídos")).toBeInTheDocument();
    expect(screen.queryByText("Doação Centro")).not.toBeInTheDocument();
  });

  it("erro de ação mostra mensagem amigável (prazo vencido)", async () => {
    svc.getAppointment.mockResolvedValue(makeAppointment({ status: "PENDENTE_CONFIRMACAO", confirmable: true }));
    svc.confirm.mockRejectedValue(new ApiError("interno", 410, "CONFIRMATION_EXPIRED"));
    renderIt();
    fireEvent.click(await screen.findByRole("button", { name: /Confirmar agendamento/ }));
    expect(await screen.findByText(/prazo para confirmar terminou/)).toBeInTheDocument();
  });

  it("token inexistente (404) e token malformado mostram erro sem chamar a rede", async () => {
    svc.getAppointment.mockRejectedValue(new ApiError("x", 404, "NOT_FOUND"));
    renderIt();
    expect(await screen.findByText(/Não encontramos o que você procurou/)).toBeInTheDocument();
    cleanup();
    svc.getAppointment.mockClear();
    renderIt("curto");
    expect(await screen.findByText("O código informado não é válido.")).toBeInTheDocument();
    expect(svc.getAppointment).not.toHaveBeenCalled();
  });

  it("não grava o token em storage nem o coloca em query", async () => {
    svc.getAppointment.mockResolvedValue(makeAppointment());
    renderIt();
    await screen.findByText("Doação Centro");
    expect(JSON.stringify({ ...localStorage })).not.toContain(TOKEN);
    expect(JSON.stringify({ ...sessionStorage })).not.toContain(TOKEN);
    expect(window.location.search).not.toContain(TOKEN);
    await waitFor(() => expect(svc.getAppointment).toHaveBeenCalledTimes(1));
  });
});
