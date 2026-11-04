import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("@/services/captacaoService", () => ({
  captacaoService: {
    createAgenda: vi.fn(), updateAgenda: vi.fn(), getAgenda: vi.fn(), replaceRegras: vi.fn(), replaceBloqueios: vi.fn(),
    getQuestionnaire: vi.fn(), preview: vi.fn(),
  },
}));

import { captacaoService } from "@/services/captacaoService";
import { ApiError } from "@/lib/apiClient";
import { AgendaWizard } from "./AgendaWizard";
import { makeAgenda, services, units } from "../testFixtures";

// jsdom não implementa estes métodos de ponteiro/rolagem usados pelo Radix Select.
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.setPointerCapture ??= () => {};
Element.prototype.releasePointerCapture ??= () => {};
Element.prototype.scrollIntoView ??= () => {};

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const renderWizard = (initial = null as ReturnType<typeof makeAgenda> | null, onDone = vi.fn(), onCancel = vi.fn()) =>
  render(<AgendaWizard units={units} services={services} initialAgenda={initial} onDone={onDone} onCancel={onCancel} />);

const advance = () => fireEvent.click(screen.getByRole("button", { name: /Avançar|Salvar rascunho e continuar/ }));

describe("AgendaWizard", () => {
  it("valida a etapa 1 localmente, foca o primeiro campo com erro e não chama a API", async () => {
    renderWizard();
    advance();
    expect(await screen.findByText(/Informe o nome/)).toBeInTheDocument();
    expect(screen.getByText("Selecione a unidade")).toBeInTheDocument();
    await waitFor(() => expect(screen.getByLabelText("Nome *")).toHaveFocus());
    expect(captacaoService.createAgenda).not.toHaveBeenCalled();
  });

  it("deriva o slug do nome e cria a agenda como RASCUNHO ao avançar da etapa 2", async () => {
    const draft = makeAgenda({ status: "DRAFT", regras: [], bloqueios: [] });
    vi.mocked(captacaoService.createAgenda).mockResolvedValue(draft);
    renderWizard();
    fireEvent.change(screen.getByLabelText("Nome *"), { target: { value: "Doação Centro" } });
    expect(screen.getByLabelText(/Endereço público/)).toHaveValue("doacao-centro");
    const pick = async (trigger: string, option: string) => {
      fireEvent.keyDown(screen.getByRole("combobox", { name: trigger }), { key: "ArrowDown" });
      fireEvent.click(await screen.findByRole("option", { name: option }));
    };
    await pick("Unidade *", "Hemocentro");
    await pick("Serviço da unidade *", "Coleta");
    advance();
    expect(await screen.findByText(/Etapa 2 de 8/)).toBeInTheDocument();
    advance();
    expect(await screen.findByText(/Etapa 3 de 8/)).toBeInTheDocument();
    expect(captacaoService.createAgenda).toHaveBeenCalledTimes(1);
    expect(vi.mocked(captacaoService.createAgenda).mock.calls[0][0]).toMatchObject({ name: "Doação Centro", slug: "doacao-centro", unitId: 1, serviceId: 10, status: "DRAFT" });
  });

  it("retoma um rascunho: avança da etapa 2 atualizando a agenda existente e mostra os editores", async () => {
    const draft = makeAgenda({ status: "DRAFT", regras: [], bloqueios: [] });
    vi.mocked(captacaoService.updateAgenda).mockResolvedValue(draft);
    renderWizard(draft);
    expect(screen.getByText(/Etapa 1 de 8: Dados gerais/)).toBeInTheDocument();
    advance();
    expect(await screen.findByText(/Etapa 2 de 8: Capacidade/)).toBeInTheDocument();
    advance();
    expect(await screen.findByText(/Etapa 3 de 8: Horários/)).toBeInTheDocument();
    expect(captacaoService.updateAgenda).toHaveBeenCalledTimes(2);
    expect(vi.mocked(captacaoService.updateAgenda).mock.calls[0][1]).toMatchObject({ status: "DRAFT", slug: "doacao-centro" });
    expect(screen.getByRole("button", { name: /Salvar horários/ })).toBeInTheDocument();
  });

  it("erro do servidor com campo conhecido volta à etapa do campo", async () => {
    const draft = makeAgenda({ status: "DRAFT", regras: [], bloqueios: [] });
    vi.mocked(captacaoService.updateAgenda).mockRejectedValueOnce(new ApiError("Já existe", 409, "SLUG_TAKEN", { slug: "Em uso" }));
    renderWizard(draft);
    // Pula para a etapa 2 pelo stepper (agenda existente libera todas).
    fireEvent.click(screen.getByRole("button", { name: /Capacidade/ }));
    expect(await screen.findByText(/Etapa 2 de 8/)).toBeInTheDocument();
    advance();
    expect(await screen.findByText(/Etapa 1 de 8: Dados gerais/)).toBeInTheDocument();
    expect(screen.getByText("Em uso")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Revise os campos destacados.");
  });

  it("erro do servidor sem campo conhecido aparece no resumo e mantém a etapa", async () => {
    const draft = makeAgenda({ status: "DRAFT", regras: [], bloqueios: [] });
    vi.mocked(captacaoService.updateAgenda).mockRejectedValueOnce(new ApiError("Agenda não encontrada", 404, "NOT_FOUND"));
    renderWizard(draft);
    advance();
    expect(await screen.findByRole("alert")).toHaveTextContent("Agenda não encontrada");
    expect(screen.getByText(/Etapa 1 de 8/)).toBeInTheDocument();
  });

  it("na revisão, publica (ATIVA) quando as regras passam e chama onDone", async () => {
    const active = makeAgenda({ status: "DRAFT", regras: [], bloqueios: [] });
    vi.mocked(captacaoService.updateAgenda).mockResolvedValue({ ...active, status: "ACTIVE" });
    vi.mocked(captacaoService.preview).mockResolvedValue({ from: "2026-11-03", to: "2026-11-10", timezone: "America/Sao_Paulo", days: [] } as never);
    const onDone = vi.fn();
    renderWizard(active, onDone);
    fireEvent.click(screen.getByRole("button", { name: /Revisão/ }));
    expect(await screen.findByText(/Etapa 8 de 8: Revisão/)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/Publicar \(ativa\)/));
    fireEvent.click(screen.getByRole("button", { name: /Publicar agenda/ }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(vi.mocked(captacaoService.updateAgenda).mock.calls[0][1]).toMatchObject({ status: "ACTIVE" });
  });

  it("na revisão, impede publicar com aviso de privacidade curto e mantém rascunho possível", async () => {
    const draft = makeAgenda({ status: "DRAFT", privacyNotice: "curto", regras: [], bloqueios: [] });
    vi.mocked(captacaoService.preview).mockResolvedValue({ from: "2026-11-03", to: "2026-11-10", timezone: "America/Sao_Paulo", days: [] } as never);
    vi.mocked(captacaoService.updateAgenda).mockResolvedValue(draft);
    const onDone = vi.fn();
    renderWizard(draft, onDone);
    fireEvent.click(screen.getByRole("button", { name: /Revisão/ }));
    fireEvent.click(await screen.findByLabelText(/Publicar \(ativa\)/));
    expect(screen.getByRole("alert")).toHaveTextContent(/Para publicar, ajuste antes/);
    expect(screen.getByRole("button", { name: /Publicar agenda/ })).toBeDisabled();
    fireEvent.click(screen.getByLabelText(/Manter como rascunho/));
    fireEvent.click(screen.getByRole("button", { name: /Salvar agenda/ }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(vi.mocked(captacaoService.updateAgenda).mock.calls[0][1]).toMatchObject({ status: "DRAFT" });
  });

  it("etapa 5 (público): idade mínima maior que a máxima bloqueia, não chama a API e mostra o erro na etapa", async () => {
    const draft = makeAgenda({ status: "DRAFT", regras: [], bloqueios: [] });
    renderWizard(draft);
    fireEvent.click(screen.getByRole("button", { name: /Público e dados/ }));
    expect(await screen.findByText(/Etapa 5 de 8/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Idade mínima"), { target: { value: "70" } });
    fireEvent.change(screen.getByLabelText("Idade máxima"), { target: { value: "20" } });
    advance();
    await waitFor(() => expect(screen.getByText(/Etapa 5 de 8/)).toBeInTheDocument());
    expect(captacaoService.updateAgenda).not.toHaveBeenCalled();
    expect(document.querySelector("[aria-invalid='true']")).not.toBeNull();
  });

  it("etapa 6 (textos): grava o aviso de privacidade editado e avança para o questionário", async () => {
    const draft = makeAgenda({ status: "DRAFT", regras: [], bloqueios: [] });
    vi.mocked(captacaoService.updateAgenda).mockResolvedValue(draft);
    vi.mocked(captacaoService.getQuestionnaire).mockResolvedValue({ draft: null, published: null } as never);
    renderWizard(draft);
    fireEvent.click(screen.getByRole("button", { name: /Textos e consentimento/ }));
    expect(await screen.findByText(/Etapa 6 de 8/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Instruções/), { target: { value: "Traga documento" } });
    advance();
    expect(await screen.findByText(/Etapa 7 de 8/)).toBeInTheDocument();
    expect(vi.mocked(captacaoService.updateAgenda).mock.calls[0][1]).toMatchObject({ instructions: "Traga documento", status: "DRAFT" });
  });

  it("agenda já ATIVA: aviso de privacidade curto bloqueia ao avançar (nunca grava ACTIVE inválida)", async () => {
    const active = makeAgenda({ status: "ACTIVE", regras: [], bloqueios: [] });
    renderWizard(active);
    fireEvent.click(screen.getByRole("button", { name: /Textos e consentimento/ }));
    fireEvent.change(await screen.findByLabelText(/Aviso de privacidade/), { target: { value: "curto" } });
    advance();
    await waitFor(() => expect(document.querySelector("[aria-invalid='true']")).not.toBeNull());
    expect(screen.getByText(/Etapa 6 de 8/)).toBeInTheDocument();
    expect(captacaoService.updateAgenda).not.toHaveBeenCalled();
  });

  it("falha do servidor ao publicar: mostra o erro, não chama onDone e permite nova tentativa", async () => {
    const draft = makeAgenda({ status: "DRAFT", regras: [], bloqueios: [] });
    vi.mocked(captacaoService.preview).mockResolvedValue({ from: "2026-11-03", to: "2026-11-10", timezone: "America/Sao_Paulo", days: [] } as never);
    vi.mocked(captacaoService.updateAgenda)
      .mockRejectedValueOnce(new ApiError("Falha ao publicar", 500))
      .mockResolvedValueOnce({ ...draft, status: "ACTIVE" });
    const onDone = vi.fn();
    renderWizard(draft, onDone);
    fireEvent.click(screen.getByRole("button", { name: /Revisão/ }));
    fireEvent.click(await screen.findByLabelText(/Publicar \(ativa\)/));
    fireEvent.click(screen.getByRole("button", { name: /Publicar agenda/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Falha ao publicar");
    expect(onDone).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: /Publicar agenda/ }));
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
  });

  it("agenda nova: o stepper não permite saltar para etapas ainda não liberadas", () => {
    renderWizard();
    expect(screen.queryByRole("button", { name: /Revisão/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Horários/ })).not.toBeInTheDocument();
    expect(screen.getByText("Revisão")).toBeInTheDocument();
  });

  it("cancelar chama onCancel", () => {
    const onCancel = vi.fn();
    renderWizard(null, vi.fn(), onCancel);
    fireEvent.click(screen.getByRole("button", { name: "Cancelar" }));
    expect(onCancel).toHaveBeenCalled();
  });

  describe("alterações não salvas nos editores", () => {
    const draft = () => makeAgenda({ status: "DRAFT", regras: [], bloqueios: [] });
    const goToRules = async () => {
      renderWizard(draft());
      fireEvent.click(screen.getByRole("button", { name: /Horários/ }));
      expect(await screen.findByText(/Etapa 3 de 8/)).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: /Adicionar aos dias/ }));
    };

    it("avisa ao avançar com linhas de horário não salvas; dá para voltar e salvar ou continuar sem salvar", async () => {
      await goToRules();
      advance();
      expect(await screen.findByText("Alterações não salvas")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Voltar e salvar" }));
      expect(screen.getByText(/Etapa 3 de 8/)).toBeInTheDocument();
      advance();
      fireEvent.click(await screen.findByRole("button", { name: "Continuar sem salvar" }));
      expect(await screen.findByText(/Etapa 4 de 8/)).toBeInTheDocument();
    });

    it("avisa ao voltar, ao trocar de etapa pelo stepper e ao sair; sem alterações não avisa", async () => {
      await goToRules();
      fireEvent.click(screen.getByRole("button", { name: /^Voltar$/ }));
      expect(await screen.findByText("Alterações não salvas")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Voltar e salvar" }));
      const onCancelSpy = screen.getByRole("button", { name: "Sair do assistente" });
      expect(onCancelSpy).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: /Revisão/ }));
      expect(await screen.findByText("Alterações não salvas")).toBeInTheDocument();
    });

    it("sair com alterações pede confirmação e só então chama onCancel; o rótulo não promete salvar", async () => {
      const onCancel = vi.fn();
      renderWizard(draft(), vi.fn(), onCancel);
      fireEvent.click(screen.getByRole("button", { name: /Horários/ }));
      fireEvent.click(await screen.findByRole("button", { name: /Adicionar aos dias/ }));
      fireEvent.click(screen.getByRole("button", { name: "Sair do assistente" }));
      expect(onCancel).not.toHaveBeenCalled();
      fireEvent.click(await screen.findByRole("button", { name: "Continuar sem salvar" }));
      expect(onCancel).toHaveBeenCalled();
      expect(screen.queryByText(/a agenda fica salva/)).not.toBeInTheDocument();
    });

    it("sem alterações navega direto, sem confirmação", async () => {
      renderWizard(draft());
      fireEvent.click(screen.getByRole("button", { name: /Horários/ }));
      expect(await screen.findByText(/Etapa 3 de 8/)).toBeInTheDocument();
      advance();
      expect(await screen.findByText(/Etapa 4 de 8/)).toBeInTheDocument();
      expect(screen.queryByText("Alterações não salvas")).not.toBeInTheDocument();
    });
  });
});
