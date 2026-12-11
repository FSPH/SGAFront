import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router";

vi.mock("@/services/captacaoPublicService", () => ({
  captacaoPublicService: { getInvite: vi.fn(), resolveInviteShortCode: vi.fn(), getAgenda: vi.fn(), getAvailability: vi.fn(), book: vi.fn() },
}));
vi.mock("./turnstileConfig", () => ({ turnstileSiteKey: vi.fn(() => "") }));

import { ApiError } from "@/lib/apiClient";
import { captacaoPublicService } from "@/services/captacaoPublicService";
import ConvitePage from "@/pages/Convite";
import ConviteCurtoPage from "@/pages/ConviteCurto";
import { INVITE_TOKEN, makeBooking, makeInviteOk, makePublicAgenda } from "./testFixtures";

const svc = vi.mocked(captacaoPublicService);

const availability = {
  timezone: "America/Sao_Paulo", from: "2026-12-03", to: "2027-01-02",
  days: [{ date: "2026-12-05", slots: [{ start: "2026-12-05T12:30:00.000Z", end: "2026-12-05T13:00:00.000Z", time: "09:30", remaining: 9, capacity: 10 }] }],
};

const renderAt = (url: string) => render(
  <MemoryRouter initialEntries={[url]}>
    <Routes>
      <Route path="/convite/:slug" element={<ConvitePage />} />
      <Route path="/c/:code" element={<ConviteCurtoPage />} />
      <Route path="/agendar" element={<p>lista pública</p>} />
    </Routes>
  </MemoryRouter>,
);
const openInvite = (token = INVITE_TOKEN) => renderAt(`/convite/igreja-central?c=${token}`);

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(new Date("2026-12-03T15:00:00Z"));
});
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.useRealTimers(); });

describe("página do convite", () => {
  it("OK: mostra a campanha (chips, título, texto, grade, orientações) e o cabeçalho com o parceiro", async () => {
    svc.getInvite.mockResolvedValue(makeInviteOk());
    openInvite();
    expect(await screen.findByRole("heading", { level: 1, name: "Doe com a Igreja Central" })).toBeInTheDocument();
    expect(svc.getInvite).toHaveBeenCalledWith("igreja-central", INVITE_TOKEN);
    expect(screen.getByText("Convite exclusivo")).toBeInTheDocument();
    expect(screen.getByText("Mutirão")).toBeInTheDocument();
    expect(screen.getByText("Venha doar sangue com a sua comunidade.")).toBeInTheDocument();
    expect(screen.getByText("01 a 12/12/2026")).toBeInTheDocument();
    expect(screen.getByText("Até 11/12 às 18:00")).toBeInTheDocument();
    expect(screen.getByText("De 16 a 69 anos")).toBeInTheDocument();
    const aside = screen.getByRole("complementary");
    expect(within(aside).getByText("Leve documento com foto e se alimente bem.")).toBeInTheDocument();
    expect(within(aside).getByRole("note")).toHaveTextContent("Esta página só abre pelo link de convite e não aparece na lista pública de agendamento.");
    expect(screen.getByText("Em parceria com")).toBeInTheDocument();
    expect(screen.getByText("IC")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Consultar meu agendamento" })).toHaveAttribute("href", "/agendar");
    expect(screen.getByText("Aviso de privacidade.")).toBeInTheDocument();
    await waitFor(() => expect(document.title).toContain("Doe com a Igreja Central"));
  });

  it("OK sem prazo, sem idade, sem orientações e sem parceiro usa textos neutros", async () => {
    svc.getInvite.mockResolvedValue(makeInviteOk({ inscricaoAte: null, faixaEtaria: null, orientacoes: null, parceiro: null, textoPublico: null }));
    openInvite();
    await screen.findByRole("heading", { level: 1 });
    expect(screen.getByText("Durante todo o período")).toBeInTheDocument();
    expect(screen.getByText("Sem limite de idade")).toBeInTheDocument();
    expect(screen.queryByText("Em parceria com")).toBeNull();
    expect(screen.getByText(/Leve um documento com foto/)).toBeInTheDocument();
  });

  it("'Escolha o local' lista as agendas e leva ao fluxo com o token propagado (GET agenda, disponibilidade e POST)", async () => {
    svc.getInvite.mockResolvedValue(makeInviteOk());
    svc.getAgenda.mockResolvedValue(makePublicAgenda({ slug: "igreja-manha", name: "Salão paroquial", confirmation: "NOTIFY_ONLY" }));
    svc.getAvailability.mockResolvedValue(availability);
    svc.book.mockResolvedValue(makeBooking());
    openInvite();
    expect(await screen.findByRole("heading", { name: "Escolha o local" })).toBeInTheDocument();
    expect(screen.getByText("Hemocentro · Doação de sangue")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Escolher o local: Salão paroquial" }));

    await screen.findByRole("button", { name: /^sábado, 5 de dezembro/ });
    expect(svc.getAgenda).toHaveBeenCalledWith("igreja-manha", INVITE_TOKEN);
    expect(svc.getAvailability.mock.calls[0][3]).toBe(INVITE_TOKEN);
    fireEvent.click(screen.getByRole("button", { name: /^sábado, 5 de dezembro/ }));
    fireEvent.click(await screen.findByRole("button", { name: /^09:30/ }));
    fireEvent.click(screen.getByRole("button", { name: /Continuar/ }));
    await screen.findByRole("heading", { name: "Seus dados" });
    fireEvent.change(screen.getByLabelText(/Nome completo/), { target: { value: "Ana Souza" } });
    fireEvent.change(screen.getByLabelText(/E-mail/), { target: { value: "ana@example.com" } });
    fireEvent.click(screen.getByRole("checkbox", { name: /aceito o aviso de privacidade/ }));
    fireEvent.click(screen.getByRole("button", { name: /Confirmar agendamento/ }));
    await waitFor(() => expect(svc.book).toHaveBeenCalled());
    expect(svc.book.mock.calls[0][0]).toBe("igreja-manha");
    expect(svc.book.mock.calls[0][2]).toBe(INVITE_TOKEN);
  });

  it("'Escolher outro local' volta à lista", async () => {
    svc.getInvite.mockResolvedValue(makeInviteOk());
    svc.getAgenda.mockResolvedValue(makePublicAgenda());
    svc.getAvailability.mockResolvedValue(availability);
    openInvite();
    fireEvent.click(await screen.findByRole("button", { name: "Escolher o local: Pátio" }));
    fireEvent.click(await screen.findByRole("button", { name: "Escolher outro local" }));
    expect(screen.getByRole("heading", { name: "Escolha o local" })).toBeInTheDocument();
  });

  it("sem agendas abertas avisa em vez de lista vazia", async () => {
    svc.getInvite.mockResolvedValue({ ...makeInviteOk(), agendas: [] });
    openInvite();
    expect(await screen.findByText(/Não há horários abertos/)).toBeInTheDocument();
  });

  it.each([
    ["REPLACED", "Este convite não está mais disponível", /substituído por um novo/],
    ["CLOSED", "As inscrições desta campanha foram encerradas", /não recebe mais agendamentos/],
  ] as const)("%s: mensagem, botões e nota", async (state, title, text) => {
    svc.getInvite.mockResolvedValue({ state });
    openInvite();
    expect(await screen.findByRole("heading", { level: 1, name: title })).toBeInTheDocument();
    expect(screen.getByText(text)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /Ver agendas abertas/ })).toHaveAttribute("href", "/agendar");
    expect(screen.getAllByRole("link", { name: "Consultar meu agendamento" }).length).toBeGreaterThan(0);
    expect(screen.getByText("Já agendou por este convite? Seu agendamento continua valendo.")).toBeInTheDocument();
  });

  it("token ausente cai em REPLACED (o serviço decide) e falha de rede oferece nova tentativa sem vazar o token", async () => {
    svc.getInvite.mockResolvedValueOnce({ state: "REPLACED" });
    renderAt("/convite/igreja-central");
    expect(await screen.findByRole("heading", { name: "Este convite não está mais disponível" })).toBeInTheDocument();
    expect(svc.getInvite).toHaveBeenCalledWith("igreja-central", "");
    cleanup();

    svc.getInvite.mockRejectedValueOnce(new Error(`falha em /convite/x?c=${INVITE_TOKEN}`)).mockResolvedValueOnce(makeInviteOk());
    openInvite();
    const alert = await screen.findByRole("alert");
    expect(alert).toHaveTextContent("Não foi possível carregar a campanha");
    expect(document.body.textContent).not.toContain(INVITE_TOKEN);
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(await screen.findByRole("heading", { level: 1, name: "Doe com a Igreja Central" })).toBeInTheDocument();
  });
});

describe("link curto /c/:code", () => {
  it("resolve e troca (replace) pela página do convite com o token", async () => {
    svc.resolveInviteShortCode.mockResolvedValue({ empresa: "padrao", slug: "igreja-central", token: INVITE_TOKEN });
    svc.getInvite.mockResolvedValue(makeInviteOk());
    renderAt("/c/ABCD2345");
    expect(screen.getByRole("status")).toHaveTextContent("Abrindo o convite");
    expect(await screen.findByRole("heading", { level: 1, name: "Doe com a Igreja Central" })).toBeInTheDocument();
    expect(svc.resolveInviteShortCode).toHaveBeenCalledWith("ABCD2345");
    expect(svc.getInvite).toHaveBeenCalledWith("igreja-central", INVITE_TOKEN);
  });

  it("404 mostra o estado indisponível", async () => {
    svc.resolveInviteShortCode.mockRejectedValue(new ApiError("nf", 404));
    renderAt("/c/ZZZZ2345");
    expect(await screen.findByRole("heading", { name: "Este convite não está mais disponível" })).toBeInTheDocument();
    expect(svc.getInvite).not.toHaveBeenCalled();
  });
});
