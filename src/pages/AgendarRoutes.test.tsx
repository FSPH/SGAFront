import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";

const restoreSession = vi.fn();
const getSaLoginUrl = vi.fn(() => "http://login.exemplo");
vi.mock("@/utils/authHelpers", () => ({
  restoreSession: (...a: unknown[]) => restoreSession(...a),
  getSaLoginUrl: () => getSaLoginUrl(),
  logoutRedirect: vi.fn(),
  registerBeforeLogout: vi.fn(() => () => {}),
}));
vi.mock("@/utils/authPermissions", () => ({ syncPermissions: vi.fn() }));
vi.mock("@/services/captacaoPublicService", () => ({
  captacaoPublicService: {
    listAgendas: vi.fn().mockResolvedValue({ agendas: [], nextCursor: null }),
    getFilters: vi.fn().mockResolvedValue({ services: [], units: [] }),
    getPage: vi.fn().mockResolvedValue({ published: true, title: "Agende seu atendimento", subtitle: "x", headerName: "", logoUrl: null, serviceIds: null, emptyMessage: "", receiptMessage: "", rules: { saveData: true, recover: true, cancel: true }, embed: { domains: [], events: true } }),
    getAgenda: vi.fn(),
    getAvailability: vi.fn(),
    getAppointment: vi.fn(),
    getInvite: vi.fn(),
    resolveInviteShortCode: vi.fn(),
  },
}));
// As páginas administrativas não fazem parte desta verificação.
vi.mock("@/pages/Admin", () => ({ default: () => null }));
vi.mock("@/pages/Totem", () => ({ default: () => null }));
vi.mock("@/pages/Display", () => ({ default: () => null }));
vi.mock("@/pages/Operator", () => ({ default: () => null }));
vi.mock("@/pages/WorkflowManager", () => ({ default: () => null }));

import { captacaoPublicService } from "@/services/captacaoPublicService";
import { ApiError } from "@/lib/apiClient";
import App from "@/core/App";
import { INVITE_TOKEN, TOKEN } from "@/components/agendar/testFixtures";

beforeEach(() => {
  sessionStorage.clear();
  vi.mocked(captacaoPublicService.getAgenda).mockRejectedValue(new ApiError("x", 404, "NOT_FOUND"));
  vi.mocked(captacaoPublicService.getAppointment).mockRejectedValue(new ApiError("x", 404, "NOT_FOUND"));
});
afterEach(() => { cleanup(); vi.clearAllMocks(); window.location.hash = ""; });

describe("rotas públicas /agendar: sem sessão e sem redirecionar ao login", () => {
  it("/#/agendar renderiza a lista pública sem restaurar sessão nem ir ao login", async () => {
    window.location.hash = "#/agendar";
    render(<App />);
    expect(await screen.findByRole("heading", { level: 1, name: "Agende seu atendimento" })).toBeInTheDocument();
    expect(restoreSession).not.toHaveBeenCalled();
    expect(getSaLoginUrl).not.toHaveBeenCalled();
    // sem a Navbar do admin
    expect(screen.queryByRole("navigation", { name: /principal|menu/i })).not.toBeInTheDocument();
  });

  it("/#/agendar/:slug abre o fluxo da agenda sem login", async () => {
    window.location.hash = "#/agendar/doacao-centro";
    render(<App />);
    expect(await screen.findByText("Agenda não encontrada")).toBeInTheDocument();
    expect(captacaoPublicService.getAgenda).toHaveBeenCalledWith("doacao-centro", undefined);
    expect(restoreSession).not.toHaveBeenCalled();
    expect(getSaLoginUrl).not.toHaveBeenCalled();
  });

  it("/#/agendar/agendamento/:token abre a consulta (não confunde com um slug) sem login", async () => {
    window.location.hash = `#/agendar/agendamento/${TOKEN}`;
    render(<App />);
    expect(await screen.findByRole("heading", { level: 1, name: "Seu agendamento" })).toBeInTheDocument();
    expect(captacaoPublicService.getAppointment).toHaveBeenCalledWith(TOKEN);
    expect(captacaoPublicService.getAgenda).not.toHaveBeenCalled();
    expect(restoreSession).not.toHaveBeenCalled();
    expect(getSaLoginUrl).not.toHaveBeenCalled();
  });

  it("/#/convite/:slug?c= abre o convite (sem login, token lido do hash) e /#/c/:code redireciona para ele", async () => {
    vi.mocked(captacaoPublicService.getInvite).mockResolvedValue({ state: "CLOSED" });
    window.location.hash = `#/convite/igreja-central?c=${INVITE_TOKEN}`;
    render(<App />);
    expect(await screen.findByRole("heading", { level: 1, name: "As inscrições desta campanha foram encerradas" })).toBeInTheDocument();
    expect(captacaoPublicService.getInvite).toHaveBeenCalledWith("igreja-central", INVITE_TOKEN);
    expect(restoreSession).not.toHaveBeenCalled();
    expect(getSaLoginUrl).not.toHaveBeenCalled();
    cleanup();

    vi.mocked(captacaoPublicService.resolveInviteShortCode).mockResolvedValue({ empresa: "padrao", slug: "igreja-central", token: INVITE_TOKEN });
    vi.mocked(captacaoPublicService.getInvite).mockClear();
    window.location.hash = "#/c/ABCD2345";
    render(<App />);
    await vi.waitFor(() => expect(captacaoPublicService.getInvite).toHaveBeenCalledWith("igreja-central", INVITE_TOKEN));
    expect(window.location.hash).toBe(`#/convite/igreja-central?c=${INVITE_TOKEN}`);
    expect(restoreSession).not.toHaveBeenCalled();
  });

  it("link curto de outra empresa leva ?empresa= ao convite", async () => {
    cleanup();
    vi.mocked(captacaoPublicService.resolveInviteShortCode).mockResolvedValue({ empresa: "acme", slug: "igreja-central", token: INVITE_TOKEN });
    window.location.hash = "#/c/ABCD2345";
    render(<App />);
    await vi.waitFor(() => expect(window.location.hash).toBe(`#/convite/igreja-central?c=${INVITE_TOKEN}&empresa=acme`));
    sessionStorage.clear();
  });

  it("uma rota protegida ainda tenta restaurar a sessão (contraprova)", async () => {
    restoreSession.mockResolvedValue(false);
    window.location.hash = "#/admin";
    render(<App />);
    await vi.waitFor(() => expect(restoreSession).toHaveBeenCalled());
    expect(getSaLoginUrl).toHaveBeenCalled();
  });
});
