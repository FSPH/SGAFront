import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/services/notificacoesInternasService", () => ({
  notificacoesInternasService: { sendTest: vi.fn() },
}));

import { ApiError } from "@/lib/apiClient";
import { notificacoesInternasService as svc } from "@/services/notificacoesInternasService";
import { AlertaEquipe, MensagemTab } from "./MensagemTab";
import { toDraft } from "./notificacoesLogic";
import type { ConfigForm } from "./useConfigForm";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const config = { enabled: true, delayMinMs: 1000, delayMaxMs: 2000, batchSize: 5, maxPerHour: 50, windowStart: "08:00", windowEnd: "18:00", timezone: "America/Sao_Paulo", subject: "Alerta", body: "Estoque {{tipoSanguineo}}", updatedAt: null };

const makeForm = (over: Partial<ConfigForm> = {}): ConfigForm => ({
  draft: toDraft(config), config, errors: {}, loading: false, loadError: null, saving: false, dirty: false, feedback: null,
  set: vi.fn(), save: vi.fn(), reload: vi.fn(), ...over,
});

describe("MensagemTab", () => {
  it("explica que vários tipos críticos viram um único e-mail", () => {
    render(<MensagemTab form={makeForm()} />);
    expect(screen.getByText(/um único e-mail/i)).toBeInTheDocument();
  });
  it("e-mail: o corpo é fixo (sem campo para editar), só o assunto tem edição e prévia", () => {
    render(<MensagemTab form={makeForm({ draft: { ...toDraft(config), subject: "Estoque {{tipoSanguineo}}" } })} />);
    expect(screen.queryByLabelText("Corpo")).toBeNull();
    expect(screen.queryByTestId("preview-body")).toBeNull();
    expect(screen.getByText(/modelo do HEMOSE/)).toBeInTheDocument();
    expect(screen.getByLabelText("Assunto")).toBeInTheDocument();
    expect(screen.getByTestId("preview-subject")).toHaveTextContent("Estoque O-");
  });

  it("e-mail: o chip insere a variável no assunto; WhatsApp: no texto", () => {
    const form = makeForm();
    const { unmount } = render(<MensagemTab form={form} />);
    fireEvent.click(screen.getByRole("button", { name: "{{situacao}}" }));
    expect(form.set).toHaveBeenLastCalledWith("subject", expect.stringContaining("{{situacao}}"));
    unmount();
    // Só o bloco do alerta: as mensagens aos doadores têm testes próprios.
    render(<AlertaEquipe form={form} channel="whatsapp" evolutionConfigured />);
    fireEvent.click(screen.getByRole("button", { name: "{{situacao}}" }));
    expect(form.set).toHaveBeenLastCalledWith("body", expect.stringContaining("{{situacao}}"));
  });

  it("teste: sucesso e erro 503 com mensagem clara", async () => {
    vi.mocked(svc.sendTest).mockResolvedValueOnce({ sent: true });
    render(<MensagemTab form={makeForm()} />);
    fireEvent.change(screen.getByLabelText("E-mail de destino"), { target: { value: "a@b.com" } });
    fireEvent.click(screen.getByRole("button", { name: /Enviar e-mail de teste/ }));
    await screen.findByText("E-mail de teste enviado.");
    vi.mocked(svc.sendTest).mockRejectedValueOnce(new ApiError("x", 503, "MAILER_DISABLED"));
    fireEvent.click(screen.getByRole("button", { name: /Enviar e-mail de teste/ }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/SMTP/));
  });
});
