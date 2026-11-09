import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { MemoryRouter } from "react-router";

vi.mock("@/services/captacaoPublicService", () => ({
  captacaoPublicService: {
    getAppointment: vi.fn(), confirm: vi.fn(), cancel: vi.fn(), erase: vi.fn(),
    getAgenda: vi.fn(), requestCode: vi.fn(), verifyCode: vi.fn(), eraseProfile: vi.fn(),
  },
}));
vi.mock("./turnstileConfig", () => ({ turnstileSiteKey: vi.fn(() => "site") }));
vi.mock("./TurnstileWidget", () => ({
  TurnstileWidget: ({ onToken }: { onToken: (t: string | null) => void }) => (
    <button type="button" onClick={() => onToken("tok-1")}>Resolver captcha</button>
  ),
}));

import { captacaoPublicService } from "@/services/captacaoPublicService";
import { ApiError } from "@/lib/apiClient";
import { ConsultaAgendamento } from "./ConsultaAgendamento";
import { makeAppointment, makePublicAgenda, TOKEN } from "./testFixtures";

const svc = vi.mocked(captacaoPublicService);
const renderIt = (token = TOKEN) => render(<MemoryRouter><ConsultaAgendamento token={token} /></MemoryRouter>);

// Sem isto o getAgenda do mock devolve undefined e a seção do cadastro some por acidente (TypeError engolido).
beforeEach(() => { svc.getAgenda.mockResolvedValue(makePublicAgenda()); });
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

describe("ConsultaAgendamento: seção 'Seu cadastro de doador'", () => {
  const CPF = "52998224725";
  const TITLE = "Seu cadastro de doador";
  const profileAgenda = (p = {}) => makePublicAgenda({
    donorProfileEnabled: true, fields: { name: "REQUIRED", email: "REQUIRED", cpf: "OPTIONAL" }, ...p,
  });
  const set = (id: string, value: string) => fireEvent.change(document.getElementById(id) as HTMLElement, { target: { value } });

  it("agenda com cadastro + CPF + e-mail: mostra a seção (só apagar) e consulta a agenda do próprio agendamento", async () => {
    svc.getAppointment.mockResolvedValue(makeAppointment());
    svc.getAgenda.mockResolvedValue(profileAgenda());
    renderIt();
    expect(await screen.findByText(TITLE)).toBeInTheDocument();
    expect(svc.getAgenda).toHaveBeenCalledWith("doacao-centro");
    expect(screen.getByRole("button", { name: /Apagar meu cadastro/ })).toBeInTheDocument();
    // Na consulta só se APAGA: recuperar/preencher não faz sentido aqui.
    expect(screen.queryByRole("button", { name: /Recuperar meus dados/ })).not.toBeInTheDocument();
  });

  it.each([
    ["recurso desligado na agenda", { donorProfileEnabled: false }],
    ["agenda não pede CPF", { fields: { name: "REQUIRED", email: "REQUIRED" } }],
    ["e-mail OFF", { fields: { name: "REQUIRED", email: "OFF", cpf: "REQUIRED" }, confirmation: "NOTIFY_ONLY" as const }],
  ])("não mostra a seção: %s", async (_n, patch) => {
    svc.getAppointment.mockResolvedValue(makeAppointment());
    svc.getAgenda.mockResolvedValue(profileAgenda(patch));
    renderIt();
    await screen.findByText("Doação Centro");
    await waitFor(() => expect(svc.getAgenda).toHaveBeenCalled());
    expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
  });

  it("falha ao ler a agenda: a consulta continua funcionando e a seção fica oculta (melhor esforço)", async () => {
    svc.getAppointment.mockResolvedValue(makeAppointment());
    svc.getAgenda.mockRejectedValue(new ApiError("x", 503, "SERVICE_UNAVAILABLE"));
    renderIt();
    await screen.findByText("Doação Centro");
    await waitFor(() => expect(svc.getAgenda).toHaveBeenCalled());
    expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Cancelar agendamento/ })).toBeEnabled();
  });

  it("agendamento que não carrega não consulta a agenda (sem slug)", async () => {
    svc.getAppointment.mockRejectedValue(new ApiError("x", 404, "NOT_FOUND"));
    renderIt();
    await screen.findByText(/Não encontramos o que você procurou/);
    expect(svc.getAgenda).not.toHaveBeenCalled();
  });

  it("apagar o cadastro: CPF + e-mail + captcha -> código ERASE -> confirmação -> eraseProfile; o agendamento NÃO é excluído", async () => {
    svc.getAppointment.mockResolvedValue(makeAppointment());
    svc.getAgenda.mockResolvedValue(profileAgenda());
    svc.requestCode.mockResolvedValue({ ok: true });
    svc.eraseProfile.mockResolvedValue({ erased: true });
    renderIt();
    await screen.findByText(TITLE);
    fireEvent.click(screen.getByRole("button", { name: /Apagar meu cadastro/ }));
    set("recover-cpf", CPF);
    set("recover-email", "joana@exemplo.com");
    fireEvent.click(screen.getByRole("button", { name: "Resolver captcha" }));
    fireEvent.click(screen.getByRole("button", { name: "Enviar código" }));
    await screen.findByText(/Se houver cadastro, enviamos um código/);
    expect(svc.requestCode).toHaveBeenCalledWith({ cpf: CPF, email: "joana@exemplo.com", purpose: "ERASE", captchaToken: "tok-1" });
    set("recover-code", "654321");
    fireEvent.click(screen.getByRole("button", { name: "Apagar meu cadastro" }));
    expect(svc.eraseProfile).not.toHaveBeenCalled();
    fireEvent.click(await screen.findByRole("button", { name: "Sim, apagar meu cadastro" }));
    await screen.findByText(/Seu cadastro foi apagado/);
    expect(svc.eraseProfile).toHaveBeenCalledWith({ cpf: CPF, email: "joana@exemplo.com", code: "654321" });
    // Ação distinta da exclusão do agendamento: nada de erase(token), e a consulta segue na tela.
    expect(svc.erase).not.toHaveBeenCalled();
    expect(screen.getByText("Doação Centro")).toBeInTheDocument();
    expect(screen.queryByText("Seus dados foram excluídos")).not.toBeInTheDocument();
    // CPF/e-mail/código não ficam em storage nem na URL.
    const dump = JSON.stringify({ ...localStorage }) + JSON.stringify({ ...sessionStorage }) + window.location.href;
    for (const secret of [CPF, "joana@exemplo.com", "654321"]) expect(dump).not.toContain(secret);
  });

  it("código errado ao apagar: mensagem genérica, cadastro permanece e dá para tentar de novo", async () => {
    svc.getAppointment.mockResolvedValue(makeAppointment());
    svc.getAgenda.mockResolvedValue(profileAgenda());
    svc.requestCode.mockResolvedValue({ ok: true });
    svc.eraseProfile.mockRejectedValueOnce(new ApiError("x", 400, "INVALID_CODE")).mockResolvedValueOnce({ erased: true });
    renderIt();
    await screen.findByText(TITLE);
    fireEvent.click(screen.getByRole("button", { name: /Apagar meu cadastro/ }));
    set("recover-cpf", CPF);
    set("recover-email", "joana@exemplo.com");
    fireEvent.click(screen.getByRole("button", { name: "Resolver captcha" }));
    fireEvent.click(screen.getByRole("button", { name: "Enviar código" }));
    await screen.findByText(/Se houver cadastro/);
    set("recover-code", "000000");
    fireEvent.click(screen.getByRole("button", { name: "Apagar meu cadastro" }));
    fireEvent.click(await screen.findByRole("button", { name: "Sim, apagar meu cadastro" }));
    expect(await screen.findByText("Código inválido ou expirado.")).toBeInTheDocument();
    expect(document.getElementById("recover-code")).toHaveValue("");
    set("recover-code", "654321");
    fireEvent.click(screen.getByRole("button", { name: "Apagar meu cadastro" }));
    fireEvent.click(await screen.findByRole("button", { name: "Sim, apagar meu cadastro" }));
    await screen.findByText(/Seu cadastro foi apagado/);
    expect(svc.eraseProfile).toHaveBeenCalledTimes(2);
  });

  it("depois de excluir o agendamento (estado final) a seção do cadastro não aparece mais", async () => {
    svc.getAppointment.mockResolvedValue(makeAppointment());
    svc.getAgenda.mockResolvedValue(profileAgenda());
    svc.erase.mockResolvedValue({ deleted: true });
    renderIt();
    await screen.findByText(TITLE);
    fireEvent.click(screen.getByRole("button", { name: /Excluir meus dados/ }));
    fireEvent.click(await screen.findByRole("button", { name: "Sim, excluir meus dados" }));
    await screen.findByText("Seus dados foram excluídos");
    expect(screen.queryByText(TITLE)).not.toBeInTheDocument();
  });
});
