import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/services/notificacoesInternasService", () => ({
  notificacoesInternasService: { sendTest: vi.fn() },
}));

import { ApiError } from "@/lib/apiClient";
import { notificacoesInternasService as svc } from "@/services/notificacoesInternasService";
import { MensagemTab } from "./MensagemTab";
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
  it("mostra a pré-visualização com dados fictícios", () => {
    render(<MensagemTab form={makeForm()} />);
    expect(screen.getByTestId("preview-body")).toHaveTextContent("Estoque O-");
    expect(screen.getByTestId("preview-greeting")).toHaveTextContent("Olá, Maria Souza!");
  });

  it("insere a variável no corpo via chip", () => {
    const form = makeForm();
    render(<MensagemTab form={form} />);
    fireEvent.click(screen.getByRole("button", { name: "{{situacao}}" }));
    expect(form.set).toHaveBeenCalledWith("body", expect.stringContaining("{{situacao}}"));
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
