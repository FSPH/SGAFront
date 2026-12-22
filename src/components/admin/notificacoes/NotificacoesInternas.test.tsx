import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/services/notificacoesInternasService", () => ({
  notificacoesInternasService: { getConfig: vi.fn(), listRecipients: vi.fn(), sendTest: vi.fn(), updateConfig: vi.fn() },
}));
vi.mock("@/services/notificacoesWhatsappService", () => ({
  notificacoesWhatsappService: { getConvocacaoAuto: vi.fn(), updateConvocacaoAuto: vi.fn(), getStatus: vi.fn(), getConfig: vi.fn(), listRecipients: vi.fn(), sendTest: vi.fn(), updateConfig: vi.fn() },
}));

import { ApiError } from "@/lib/apiClient";
import { notificacoesInternasService as email } from "@/services/notificacoesInternasService";
import { notificacoesWhatsappService as wa } from "@/services/notificacoesWhatsappService";
import { NotificacoesInternas } from "./NotificacoesInternas";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const base = { enabled: true, delayMinMs: 1000, delayMaxMs: 2000, batchSize: 5, maxPerHour: 50, windowStart: "08:00", windowEnd: "18:00", timezone: "America/Sao_Paulo", body: "Estoque {{tipoSanguineo}}", updatedAt: null };

const setup = (configured: boolean) => {
  vi.mocked(email.getConfig).mockResolvedValue({ ...base, subject: "Alerta" });
  vi.mocked(email.listRecipients).mockResolvedValue({ items: [], page: 1, pageSize: 20, total: 0 });
  vi.mocked(wa.getStatus).mockResolvedValue({ configured });
  vi.mocked(wa.getConvocacaoAuto).mockResolvedValue({
    enabled: false, dddPrioritario: "79", agendaId: null, tipoAlvo: "EXATO", priorizarFrequencia: true, priorizarRecencia: true, maxDestinatarios: 500, cooldownDias: null, agenda: null, bloqueio: "AGENDA_AUSENTE", agendasElegiveis: [],
    updatedAt: null, whatsappConfigured: configured,
  });
  vi.mocked(wa.getConfig).mockResolvedValue(base);
  vi.mocked(wa.listRecipients).mockResolvedValue({
    items: [{ id: 7, telefone: "5582999998888", nome: "Ana Souza", source: "CSV", optOut: false }], page: 1, pageSize: 20, total: 1,
  });
};

/** Radix ativa a aba no mouseDown (não no click). */
const openTab = (tab: string | HTMLElement) => {
  const el = typeof tab === "string" ? screen.getByRole("tab", { name: tab }) : tab;
  fireEvent.mouseDown(el, { button: 0 });
};

const goWhatsApp = async () => {
  render(<NotificacoesInternas />);
  fireEvent.click(screen.getByRole("radio", { name: /WhatsApp/ }));
};

describe("NotificacoesInternas: seletor de canal", () => {
  it("abre em E-mail com as quatro abas e sem consultar a Evolution", async () => {
    setup(true);
    render(<NotificacoesInternas />);
    expect(screen.getByRole("radio", { name: /E-mail/ })).toHaveAttribute("aria-checked", "true");
    expect(screen.getByRole("radio", { name: /WhatsApp/ })).toHaveAttribute("aria-checked", "false");
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Geral", "Destinatários", "Mensagem", "Histórico"]);
    await screen.findByText("Ativar avisos por e-mail");
    expect(wa.getStatus).not.toHaveBeenCalled();
    expect(screen.queryByText(/Evolution/)).toBeNull();
  });

  it("troca de canal por clique e pelas setas do teclado", async () => {
    setup(true);
    render(<NotificacoesInternas />);
    const mail = screen.getByRole("radio", { name: /E-mail/ });
    fireEvent.keyDown(mail, { key: "ArrowRight" });
    expect(screen.getByRole("radio", { name: /WhatsApp/ })).toHaveAttribute("aria-checked", "true");
    await screen.findByText("Ativar avisos por WhatsApp");
    fireEvent.click(screen.getByRole("radio", { name: /E-mail/ }));
    await screen.findByText("Ativar avisos por e-mail");
  });
});

describe("WhatsApp", () => {
  it("Evolution configurada: selo verde, texto de ajuda e dica de ritmo", async () => {
    setup(true);
    await goWhatsApp();
    await screen.findByText("Evolution configurada");
    expect(screen.getByText(/EVOLUTION_API_URL, EVOLUTION_API_KEY e EVOLUTION_INSTANCE_NAME/)).toBeInTheDocument();
    expect(screen.getByText(/mantenha intervalos longos e lotes pequenos/)).toBeInTheDocument();
    expect(screen.getByText("De 1 a 100 mensagens por lote.")).toBeInTheDocument();
  });

  it("Evolution não configurada: aviso, alerta na chave de ativar e teste desabilitado", async () => {
    setup(false);
    await goWhatsApp();
    await screen.findByText("Evolution não configurada no servidor");
    expect(screen.getAllByRole("alert").some((a) => /nenhuma mensagem será enviada/.test(a.textContent ?? ""))).toBe(true);
    openTab("Mensagem");
    expect(await screen.findByRole("button", { name: /Enviar mensagem de teste/ })).toBeDisabled();
  });

  it("Mensagem: sem assunto, contador e balão com a saudação", async () => {
    setup(true);
    await goWhatsApp();
    openTab(await screen.findByRole("tab", { name: "Mensagem" }));
    await screen.findByTestId("body-counter");
    expect(screen.getByTestId("body-counter")).toHaveTextContent("25/1000");
    expect(screen.queryByLabelText("Assunto")).toBeNull();
    expect(screen.getByTestId("preview-greeting")).toHaveTextContent("Olá, Maria Souza!");
    expect(screen.getByTestId("preview-body")).toHaveTextContent("Estoque O-");
    expect(screen.getByText(/uma única mensagem/)).toBeInTheDocument();
  });

  it("teste: sucesso, 503, 502 com motivo e 400", async () => {
    setup(true);
    await goWhatsApp();
    openTab(await screen.findByRole("tab", { name: "Mensagem" }));
    const phone = await screen.findByLabelText("Telefone de destino");
    const send = () => fireEvent.click(screen.getByRole("button", { name: /Enviar mensagem de teste/ }));
    fireEvent.change(phone, { target: { value: "(82) 99999-8888" } });

    vi.mocked(wa.sendTest).mockResolvedValueOnce({ sent: true });
    send();
    await screen.findByText("Mensagem de teste enviada.");
    expect(wa.sendTest).toHaveBeenLastCalledWith("82999998888");

    vi.mocked(wa.sendTest).mockRejectedValueOnce(new ApiError("x", 503, "WHATSAPP_DISABLED"));
    send();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("A Evolution API não está configurada no servidor."));

    vi.mocked(wa.sendTest).mockRejectedValueOnce(new ApiError("x", 502, "SEND_FAILED", undefined, undefined, { reason: "instance closed" }));
    send();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("A Evolution recusou o envio (instance closed)"));

    vi.mocked(wa.sendTest).mockRejectedValueOnce(new ApiError("x", 400, "INVALID_PHONE"));
    send();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Telefone inválido"));

    fireEvent.change(phone, { target: { value: "123" } });
    send();
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Telefone inválido"));
    expect(wa.sendTest).toHaveBeenCalledTimes(4);
  });

  it("Destinatários: telefone formatado sem o 55, sem importar usuários, CSV com colunas de telefone", async () => {
    setup(true);
    await goWhatsApp();
    openTab(await screen.findByRole("tab", { name: "Destinatários" }));
    expect(await screen.findByText("(82) 99999-8888")).toBeInTheDocument();
    expect(screen.getByText("Ana Souza")).toBeInTheDocument();
    expect(screen.getByRole("columnheader", { name: "Telefone" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Importar usuários do sistema/ })).toBeNull();
    expect(screen.getByRole("switch", { name: "Descadastrado: (82) 99999-8888" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Importar CSV/ }));
    expect(await screen.findByText("telefone")).toBeInTheDocument();
  });
});
