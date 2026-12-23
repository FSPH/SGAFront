import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/services/notificacoesInternasService", () => ({ notificacoesInternasService: {} }));
vi.mock("@/services/notificacoesWhatsappService", () => ({
  notificacoesWhatsappService: { updateConfig: vi.fn(), getConfig: vi.fn(), listRecipients: vi.fn(), addRecipients: vi.fn(), importCsv: vi.fn(), listHistory: vi.fn(), resend: vi.fn() },
}));

import { ApiError } from "@/lib/apiClient";
import { notificacoesWhatsappService as wa } from "@/services/notificacoesWhatsappService";
import { CHANNEL_INFO, channelApi } from "./channels";
import { HistoricoTab } from "./HistoricoTab";
import { ImportCsvDialog } from "./ImportCsvDialog";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const cfg = { enabled: true, delayMinMs: 1000, delayMaxMs: 2000, batchSize: 5, maxPerHour: 50, windowStart: "08:00", windowEnd: "18:00", timezone: "America/Sao_Paulo", body: "Oi", updatedAt: null };

describe("CHANNEL_INFO", () => {
  it("só o WhatsApp tem a aba de convocação de doadores", () => {
    expect(CHANNEL_INFO.whatsapp.hasConvocacaoDoadores).toBe(true);
    expect(CHANNEL_INFO.email.hasConvocacaoDoadores).toBe(false);
  });
});

describe("channelApi (WhatsApp)", () => {
  it("não envia assunto no PUT e normaliza telefone para contato", async () => {
    vi.mocked(wa.updateConfig).mockResolvedValue(cfg);
    const { updatedAt, ...input } = cfg; void updatedAt;
    await channelApi("whatsapp").updateConfig({ ...input, subject: "ignorado" });
    expect(wa.updateConfig).toHaveBeenCalledWith(input);

    vi.mocked(wa.listRecipients).mockResolvedValue({ items: [{ id: 1, telefone: "5582999998888", nome: null, source: "MANUAL", optOut: false }], page: 1, pageSize: 20, total: 1 });
    expect((await channelApi("whatsapp").listRecipients(1, 20)).items[0]).toMatchObject({ contato: "5582999998888" });

    vi.mocked(wa.addRecipients).mockResolvedValue({ accepted: 1, duplicates: 0, rejected: 0 });
    await channelApi("whatsapp").addRecipients(CHANNEL_INFO.whatsapp.parse("82 99999-8888, Ana"));
    expect(wa.addRecipients).toHaveBeenCalledWith([{ telefone: "82999998888", nome: "Ana" }]);
  });
});

describe("ImportCsvDialog (WhatsApp)", () => {
  it("textos de telefone e motivo INVALID_PHONE", async () => {
    vi.mocked(wa.importCsv).mockResolvedValue({ modo: "previa", accepted: 1, duplicates: { lines: [], alreadyRegistered: 0 }, rejected: [{ line: 3, reason: "INVALID_PHONE" }, { line: 9, reason: "TOO_MANY_ROWS" }], totalLines: 4, gravado: false });
    render(<ImportCsvDialog channel="whatsapp" open onOpenChange={() => undefined} onImported={vi.fn()} />);
    expect(screen.getByText("telefone")).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Conteúdo do CSV"), { target: { value: "telefone\n82999998888" } });
    fireEvent.click(screen.getByRole("button", { name: "Prévia" }));
    await screen.findByTestId("csv-preview");
    expect(screen.getByText("Linha 3: Telefone inválido")).toBeInTheDocument();
    expect(screen.getByText("Linha 9: Excede o limite de linhas")).toBeInTheDocument();
    expect(screen.getByText(/1 telefone\(s\) novo\(s\) aceito\(s\)/)).toBeInTheDocument();
  });
});

describe("HistoricoTab (WhatsApp)", () => {
  it("reenviar com 503 WHATSAPP_DISABLED mostra a mensagem da Evolution", async () => {
    vi.mocked(wa.listHistory).mockResolvedValue({
      items: [{ id: 5, kind: "STOCK_CRITICAL", status: "FAILED", to: "(82) *****-8888", attempts: 3, lastError: "boom" }], page: 1, pageSize: 20, total: 1,
    });
    vi.mocked(wa.resend).mockRejectedValue(new ApiError("x", 503, "WHATSAPP_DISABLED"));
    render(<HistoricoTab channel="whatsapp" />);
    fireEvent.click(await screen.findByRole("button", { name: /Reenviar para/ }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("A Evolution API não está configurada no servidor."));
    expect(screen.getByText(/Mensagens enviadas e na fila/)).toBeInTheDocument();
  });

  it("409 INVALID_TRANSITION usa a mesma mensagem do e-mail", async () => {
    vi.mocked(wa.listHistory).mockResolvedValue({
      items: [{ id: 5, kind: "STOCK_CRITICAL", status: "FAILED", to: "(82) *****-8888", attempts: 3 }], page: 1, pageSize: 20, total: 1,
    });
    vi.mocked(wa.resend).mockRejectedValue(new ApiError("x", 409, "INVALID_TRANSITION"));
    render(<HistoricoTab channel="whatsapp" />);
    fireEvent.click(await screen.findByRole("button", { name: /Reenviar para/ }));
    await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent(/não pode mais ser reenviado/));
  });
});
