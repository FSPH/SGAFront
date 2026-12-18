import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/services/notificacoesWhatsappService", () => ({
  notificacoesWhatsappService: { getConvocacaoAuto: vi.fn(), updateConvocacaoAuto: vi.fn() },
}));

import { ApiError } from "@/lib/apiClient";
import { notificacoesWhatsappService as wa } from "@/services/notificacoesWhatsappService";
import { ConvocacaoAutomaticaCard } from "./ConvocacaoAutomaticaCard";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const estado = (over: Partial<{ enabled: boolean; dddPrioritario: string; whatsappConfigured: boolean }> = {}) =>
  ({ enabled: false, dddPrioritario: "79", updatedAt: null, whatsappConfigured: true, ...over });

describe("ConvocacaoAutomaticaCard", () => {
  it("mostra o estado carregado (desligada, DDD 79)", async () => {
    vi.mocked(wa.getConvocacaoAuto).mockResolvedValue(estado());
    render(<ConvocacaoAutomaticaCard />);
    expect(await screen.findByText("Desligada")).toBeInTheDocument();
    expect(screen.getByLabelText("DDD prioritário")).toHaveValue("79");
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
  });

  it("ligar pede confirmação e só grava depois de confirmar", async () => {
    vi.mocked(wa.getConvocacaoAuto).mockResolvedValue(estado());
    vi.mocked(wa.updateConvocacaoAuto).mockResolvedValue(estado({ enabled: true }));
    render(<ConvocacaoAutomaticaCard />);
    fireEvent.click(await screen.findByRole("switch"));
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText(/próximo ciclo \(até ~5 min\)/)).toBeInTheDocument();
    expect(wa.updateConvocacaoAuto).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Ligar" }));
    await waitFor(() => expect(wa.updateConvocacaoAuto).toHaveBeenCalledWith({ enabled: true, dddPrioritario: "79" }));
    expect(await screen.findByText("Convocação automática salva.")).toBeInTheDocument();
    expect(screen.getByText("Ligada")).toBeInTheDocument();
  });

  it("desligar e mudar o DDD gravam direto, sem confirmação", async () => {
    vi.mocked(wa.getConvocacaoAuto).mockResolvedValue(estado({ enabled: true }));
    vi.mocked(wa.updateConvocacaoAuto).mockResolvedValue(estado({ dddPrioritario: "" }));
    render(<ConvocacaoAutomaticaCard />);
    fireEvent.click(await screen.findByRole("switch"));
    fireEvent.change(screen.getByLabelText("DDD prioritário"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    await waitFor(() => expect(wa.updateConvocacaoAuto).toHaveBeenCalledWith({ enabled: false, dddPrioritario: "" }));
  });

  it("DDD inválido mostra erro e bloqueia o Salvar", async () => {
    vi.mocked(wa.getConvocacaoAuto).mockResolvedValue(estado());
    render(<ConvocacaoAutomaticaCard />);
    fireEvent.change(await screen.findByLabelText("DDD prioritário"), { target: { value: "7" } });
    expect(screen.getByText(/2 dígitos \(de 11 a 99\)/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
    fireEvent.change(screen.getByLabelText("DDD prioritário"), { target: { value: "0a5" } });
    expect(screen.getByLabelText("DDD prioritário")).toHaveValue("05");
    expect(screen.getByRole("button", { name: "Salvar" })).toBeDisabled();
  });

  it("erro do back no PUT aparece e o estado salvo não muda", async () => {
    vi.mocked(wa.getConvocacaoAuto).mockResolvedValue(estado());
    vi.mocked(wa.updateConvocacaoAuto).mockRejectedValue(new ApiError("Falhou", 400, "VALIDATION", { dddPrioritario: "DDD inválido." }));
    render(<ConvocacaoAutomaticaCard />);
    fireEvent.change(await screen.findByLabelText("DDD prioritário"), { target: { value: "11" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar" }));
    expect(await screen.findByText("DDD inválido.")).toBeInTheDocument();
    expect(screen.getByText("Falhou")).toBeInTheDocument();
  });

  it("falha ao carregar mostra erro com tentar novamente", async () => {
    vi.mocked(wa.getConvocacaoAuto).mockRejectedValueOnce(new Error("Sem rede")).mockResolvedValue(estado());
    render(<ConvocacaoAutomaticaCard />);
    expect(await screen.findByText("Sem rede")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
    expect(await screen.findByText("Desligada")).toBeInTheDocument();
  });

  it("Evolution não configurada: avisa e não deixa ligar", async () => {
    vi.mocked(wa.getConvocacaoAuto).mockResolvedValue(estado({ whatsappConfigured: false }));
    render(<ConvocacaoAutomaticaCard />);
    expect(await screen.findByText(/Evolution não está configurada/)).toBeInTheDocument();
    expect(screen.getByRole("switch")).toBeDisabled();
  });
});
