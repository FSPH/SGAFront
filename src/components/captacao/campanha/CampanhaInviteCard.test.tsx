import { describe, it, expect, vi, afterEach, beforeEach } from "vitest";
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("@/services/captacaoService", () => ({
  captacaoService: { getCampaignInvite: vi.fn(), rotateCampaignInvite: vi.fn(), sendCampaignInviteEmail: vi.fn() },
}));

import { ApiError } from "@/lib/apiClient";
import { captacaoService } from "@/services/captacaoService";
import type { CampaignInvite } from "@/shared/captacaoConvite";
import { CampanhaInviteCard } from "./CampanhaInviteCard";

const svc = vi.mocked(captacaoService);
const URL_FULL = "https://agenda.org/convite/mutirao?c=" + "T".repeat(43);
const URL_SHORT = "https://agenda.org/c/ABCD2345";
const invite = (p: Partial<CampaignInvite> = {}): CampaignInvite => ({
  enabled: true, url: URL_FULL, shortUrl: URL_SHORT, shortCode: "ABCD2345", rotatedAt: null, partnerName: "Igreja Central", partnerEmailAvailable: true, ...p,
});

const writeText = vi.fn();
const open = vi.fn();
beforeEach(() => {
  writeText.mockResolvedValue(undefined);
  Object.defineProperty(navigator, "clipboard", { value: { writeText }, configurable: true });
  vi.stubGlobal("open", open);
  svc.getCampaignInvite.mockResolvedValue(invite());
});
afterEach(() => { cleanup(); vi.clearAllMocks(); vi.unstubAllGlobals(); });

const renderCard = async () => {
  render(<CampanhaInviteCard campaignId={3} campaignName="Mutirão de Verão" />);
  await screen.findByRole("heading", { name: /Link de convite para o parceiro/ });
};
const btn = (name: RegExp | string) => screen.getByRole("button", { name });
const feedback = () => screen.getByRole("status");

describe("CampanhaInviteCard", () => {
  it("mostra título, chip do parceiro, textos, a URL completa e a nota", async () => {
    await renderCard();
    expect(svc.getCampaignInvite).toHaveBeenCalledWith(3);
    expect(screen.getByText("Igreja Central")).toBeInTheDocument();
    expect(screen.getByText(/Só quem abrir a página por este link consegue agendar/)).toBeInTheDocument();
    expect(screen.getByLabelText("Link de convite")).toHaveTextContent(URL_FULL);
    expect(screen.getByText(/O link só funciona com a campanha ativa e dentro da janela de inscrição/)).toBeInTheDocument();
  });

  it("encurtar alterna entre link curto e completo, com feedback", async () => {
    await renderCard();
    fireEvent.click(btn("Encurtar link"));
    expect(screen.getByLabelText("Link de convite")).toHaveTextContent(URL_SHORT);
    expect(feedback()).toHaveTextContent("Link encurtado. Ele leva à mesma página de convite.");
    fireEvent.click(btn("Link completo"));
    expect(screen.getByLabelText("Link de convite")).toHaveTextContent(URL_FULL);
    expect(feedback()).toHaveTextContent("Mostrando o link completo. Os dois levam à mesma página.");
  });

  it("copiar usa o link exibido, vira 'Link copiado' e volta depois; falha do clipboard avisa", async () => {
    await renderCard();
    // timers falsos só depois de montar (findBy usa setTimeout)
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    try {
      fireEvent.click(btn("Encurtar link"));
      await act(async () => { fireEvent.click(btn("Copiar link")); });
      expect(writeText).toHaveBeenCalledWith(URL_SHORT);
      expect(btn("Link copiado")).toBeInTheDocument();
      expect(feedback()).toHaveTextContent("Link copiado.");
      act(() => { vi.advanceTimersByTime(3000); });
      expect(btn("Copiar link")).toBeInTheDocument();

      writeText.mockRejectedValueOnce(new Error("negado"));
      await act(async () => { fireEvent.click(btn("Copiar link")); });
      expect(feedback()).toHaveTextContent("Não foi possível copiar");
      expect(btn("Copiar link")).toBeInTheDocument();
    } finally { vi.useRealTimers(); }
  });

  it("WhatsApp e 'Abrir página' abrem em nova aba com noopener,noreferrer", async () => {
    await renderCard();
    fireEvent.click(btn("Enviar por WhatsApp"));
    const [href, target, features] = open.mock.calls[0];
    expect(href).toMatch(/^https:\/\/wa\.me\/\?text=/);
    expect(decodeURIComponent(href)).toContain(URL_FULL);
    expect([target, features]).toEqual(["_blank", "noopener,noreferrer"]);
    fireEvent.click(btn("Abrir página da campanha"));
    expect(open).toHaveBeenLastCalledWith(URL_FULL, "_blank", "noopener,noreferrer");
  });

  it("e-mail: envia e confirma; erros 429/503/400 viram texto amigável", async () => {
    svc.sendCampaignInviteEmail.mockResolvedValueOnce({ queued: true });
    await renderCard();
    fireEvent.click(btn("Enviar por e-mail"));
    await waitFor(() => expect(feedback()).toHaveTextContent("E-mail com o link enviado para o contato do parceiro."));
    svc.sendCampaignInviteEmail.mockRejectedValueOnce(new ApiError("x", 429, "EMAIL_RECIPIENT_LIMIT"));
    fireEvent.click(btn("Enviar por e-mail"));
    await waitFor(() => expect(feedback()).toHaveTextContent("Limite de e-mails"));
    svc.sendCampaignInviteEmail.mockRejectedValueOnce(new ApiError("x", 503, "MAILER_DISABLED"));
    fireEvent.click(btn("Enviar por e-mail"));
    await waitFor(() => expect(feedback()).toHaveTextContent("indisponível"));
    svc.sendCampaignInviteEmail.mockRejectedValueOnce(new ApiError("x", 400, "VALIDATION_ERROR", { partnerEmail: "sem e-mail" }));
    fireEvent.click(btn("Enviar por e-mail"));
    await waitFor(() => expect(feedback()).toHaveTextContent("não tem e-mail do coordenador"));
  });

  it("e-mail desabilitado com dica quando o parceiro não tem e-mail", async () => {
    svc.getCampaignInvite.mockResolvedValue(invite({ partnerEmailAvailable: false }));
    await renderCard();
    expect(btn("Enviar por e-mail")).toBeDisabled();
    expect(btn("Enviar por e-mail")).toHaveAttribute("title", expect.stringMatching(/não tem e-mail do coordenador/));
    expect(screen.getByText(/Cadastre o e-mail no parceiro/)).toBeInTheDocument();
    expect(btn("Enviar por WhatsApp")).toBeEnabled();
  });

  it("gerar novo link pede confirmação (cancelar não chama), troca o link e avisa", async () => {
    const fresh = invite({ url: URL_FULL.replace("T", "N"), rotatedAt: "2026-12-03T10:00:00.000Z" });
    svc.rotateCampaignInvite.mockResolvedValue(fresh);
    await renderCard();
    fireEvent.click(btn("Encurtar link"));
    fireEvent.click(btn("Gerar novo link"));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText("Gerar um novo link desativa o anterior. Quem ainda não agendou precisará do link novo.")).toBeInTheDocument();
    fireEvent.click(within(dialog).getByRole("button", { name: "Cancelar" }));
    expect(svc.rotateCampaignInvite).not.toHaveBeenCalled();

    fireEvent.click(btn("Gerar novo link"));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Gerar novo link" }));
    await waitFor(() => expect(feedback()).toHaveTextContent("Novo link gerado. O link anterior deixou de funcionar."));
    expect(svc.rotateCampaignInvite).toHaveBeenCalledWith(3);
    expect(screen.getByLabelText("Link de convite")).toHaveTextContent(fresh.url!);
    expect(btn("Encurtar link")).toBeInTheDocument();
  });

  it("falha ao gerar novo link mostra erro e mantém o link", async () => {
    svc.rotateCampaignInvite.mockRejectedValue(new ApiError("x", 409, "CAMPAIGN_NOT_CLOSED"));
    await renderCard();
    fireEvent.click(btn("Gerar novo link"));
    fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Gerar novo link" }));
    await waitFor(() => expect(feedback()).toHaveTextContent("não é de público fechado"));
    expect(screen.getByLabelText("Link de convite")).toHaveTextContent(URL_FULL);
  });

  it("sem origem pública (url null): aviso e ações dependentes do link desabilitadas", async () => {
    svc.getCampaignInvite.mockResolvedValue(invite({ url: null, shortUrl: null }));
    await renderCard();
    expect(screen.getByRole("alert")).toHaveTextContent("A origem pública dos links não está configurada no servidor.");
    for (const n of ["Encurtar link", "Copiar link", "Enviar por e-mail", "Enviar por WhatsApp", "Abrir página da campanha"]) expect(btn(n)).toBeDisabled();
  });

  it("sem link curto, 'Encurtar link' fica desabilitado", async () => {
    svc.getCampaignInvite.mockResolvedValue(invite({ shortUrl: null, shortCode: null }));
    await renderCard();
    expect(btn("Encurtar link")).toBeDisabled();
  });

  it("falha ao carregar: mensagem e nova tentativa; enabled=false não renderiza nada", async () => {
    svc.getCampaignInvite.mockRejectedValueOnce(new ApiError("x", 503, "SERVICE_UNAVAILABLE")).mockResolvedValueOnce(invite({ enabled: false }));
    const { container } = render(<CampanhaInviteCard campaignId={3} campaignName="X" />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Serviço indisponível");
    fireEvent.click(btn("Tentar novamente"));
    await waitFor(() => expect(container).toBeEmptyDOMElement());
  });
});
