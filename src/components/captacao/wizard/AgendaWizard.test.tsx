import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("@/services/captacaoService", () => ({
  captacaoService: {
    createAgenda: vi.fn(), updateAgenda: vi.fn(), getAgenda: vi.fn(), replaceRegras: vi.fn(), replaceBloqueios: vi.fn(),
    getQuestionnaire: vi.fn(), preview: vi.fn(), getConsentConfig: vi.fn(),
  },
}));

import { captacaoService } from "@/services/captacaoService";
import { ApiError } from "@/lib/apiClient";
import { AgendaWizard } from "./AgendaWizard";
import { makeAgenda, makeConsent, services, units } from "../testFixtures";

// jsdom não implementa estes métodos de ponteiro/rolagem usados pelo Radix Select.
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.setPointerCapture ??= () => {};
Element.prototype.releasePointerCapture ??= () => {};
Element.prototype.scrollIntoView ??= () => {};

afterEach(() => { cleanup(); vi.clearAllMocks(); sessionStorage.clear(); });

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
    expect(await screen.findByText(/Etapa 2 de 7/)).toBeInTheDocument();
    advance();
    expect(await screen.findByText(/Etapa 3 de 7/)).toBeInTheDocument();
    expect(captacaoService.createAgenda).toHaveBeenCalledTimes(1);
    expect(vi.mocked(captacaoService.createAgenda).mock.calls[0][0]).toMatchObject({ name: "Doação Centro", slug: "doacao-centro", unitId: 1, serviceId: 10, status: "DRAFT" });
  });

  it("retoma um rascunho: avança da etapa 2 atualizando a agenda existente e mostra os editores", async () => {
    const draft = makeAgenda({ status: "DRAFT", regras: [], bloqueios: [] });
    vi.mocked(captacaoService.updateAgenda).mockResolvedValue(draft);
    renderWizard(draft);
    expect(screen.getByText(/Etapa 1 de 7: Dados gerais/)).toBeInTheDocument();
    advance();
    expect(await screen.findByText(/Etapa 2 de 7: Capacidade/)).toBeInTheDocument();
    advance();
    expect(await screen.findByText(/Etapa 3 de 7: Horários/)).toBeInTheDocument();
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
    expect(await screen.findByText(/Etapa 2 de 7/)).toBeInTheDocument();
    advance();
    expect(await screen.findByText(/Etapa 1 de 7: Dados gerais/)).toBeInTheDocument();
    expect(screen.getByText("Em uso")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Revise os campos destacados.");
  });

  it("erro do servidor sem campo conhecido aparece no resumo e mantém a etapa", async () => {
    const draft = makeAgenda({ status: "DRAFT", regras: [], bloqueios: [] });
    vi.mocked(captacaoService.updateAgenda).mockRejectedValueOnce(new ApiError("Agenda não encontrada", 404, "NOT_FOUND"));
    renderWizard(draft);
    advance();
    expect(await screen.findByRole("alert")).toHaveTextContent("Agenda não encontrada");
    expect(screen.getByText(/Etapa 1 de 7/)).toBeInTheDocument();
  });

  it("na revisão, publica (ATIVA) quando as regras passam e chama onDone", async () => {
    const active = makeAgenda({ status: "DRAFT", regras: [], bloqueios: [] });
    vi.mocked(captacaoService.updateAgenda).mockResolvedValue({ ...active, status: "ACTIVE" });
    vi.mocked(captacaoService.preview).mockResolvedValue({ from: "2026-11-03", to: "2026-11-10", timezone: "America/Sao_Paulo", days: [] } as never);
    const onDone = vi.fn();
    renderWizard(active, onDone);
    fireEvent.click(screen.getByRole("button", { name: /Revisão/ }));
    expect(await screen.findByText(/Etapa 7 de 7: Revisão/)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText(/Publicar \(ativa\)/));
    fireEvent.click(screen.getByRole("button", { name: /Publicar agenda/ }));
    await waitFor(() => expect(onDone).toHaveBeenCalled());
    expect(vi.mocked(captacaoService.updateAgenda).mock.calls[0][1]).toMatchObject({ status: "ACTIVE" });
  });

  describe("revisão e consentimento global (LGPD)", () => {
    const draft = () => makeAgenda({ status: "DRAFT", regras: [], bloqueios: [] });
    const emptyPreview = () => vi.mocked(captacaoService.preview).mockResolvedValue({ from: "2026-11-03", to: "2026-11-10", timezone: "America/Sao_Paulo", days: [] } as never);
    const goReview = async () => {
      fireEvent.click(screen.getByRole("button", { name: /Revisão/ }));
      return screen.findByLabelText(/Publicar \(ativa\)/);
    };
    const beAdmin = () => sessionStorage.setItem("_nav_m", JSON.stringify(["/admin"]));

    it("administrador com consentimento global vazio: avisa com link para Admin > Configurações e bloqueia Ativar, mas permite Rascunho", async () => {
      beAdmin();
      vi.mocked(captacaoService.getConsentConfig).mockResolvedValue(makeConsent({ consentVersion: null, privacyNotice: null, healthConsentText: null, guardianConsentText: null }));
      emptyPreview();
      vi.mocked(captacaoService.updateAgenda).mockResolvedValue(draft());
      const onDone = vi.fn();
      renderWizard(draft(), onDone);
      fireEvent.click(await goReview());
      const warning = await screen.findByRole("region", { name: /Consentimento \(LGPD\) incompleto/ });
      expect(warning).toHaveTextContent(/aviso de privacidade global/);
      const link = within(warning).getByRole("link", { name: /Abrir Admin > Configurações/ });
      expect(link).toHaveAttribute("href", "#/admin/configuracoes");
      expect(link).toHaveAttribute("target", "_blank");
      expect(screen.getByRole("button", { name: /Publicar agenda/ })).toBeDisabled();
      expect(screen.getByText(/Para publicar, ajuste antes/)).toBeInTheDocument();

      fireEvent.click(screen.getByLabelText(/Manter como rascunho/));
      fireEvent.click(screen.getByRole("button", { name: /Criar agenda/ }));
      await waitFor(() => expect(onDone).toHaveBeenCalled());
      expect(vi.mocked(captacaoService.updateAgenda).mock.calls[0][1]).toMatchObject({ status: "DRAFT" });
    });

    it("administrador: aviso curto, saúde (com questionário) e responsável (aceita menores) ausentes são listados", async () => {
      beAdmin();
      vi.mocked(captacaoService.getConsentConfig).mockResolvedValue(makeConsent({ privacyNotice: "curto", healthConsentText: null, guardianConsentText: null }));
      emptyPreview();
      renderWizard(makeAgenda({ status: "DRAFT", regras: [], bloqueios: [], publishedQuestionnaireId: 4, acceptsMinors: true }));
      await goReview();
      const warning = await screen.findByRole("region", { name: /Consentimento \(LGPD\) incompleto/ });
      expect(warning).toHaveTextContent(/ao menos 200/);
      expect(warning).toHaveTextContent(/consentimento de dados de saúde global/);
      expect(warning).toHaveTextContent(/autorização do responsável global/);
    });

    it("administrador com consentimento suficiente: sem aviso e publica normalmente", async () => {
      beAdmin();
      vi.mocked(captacaoService.getConsentConfig).mockResolvedValue(makeConsent());
      emptyPreview();
      vi.mocked(captacaoService.updateAgenda).mockResolvedValue({ ...draft(), status: "ACTIVE" });
      const onDone = vi.fn();
      renderWizard(draft(), onDone);
      fireEvent.click(await goReview());
      await waitFor(() => expect(screen.getByRole("button", { name: /Publicar agenda/ })).toBeEnabled());
      expect(screen.queryByRole("region", { name: /Consentimento \(LGPD\) incompleto/ })).not.toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: /Publicar agenda/ }));
      await waitFor(() => expect(onDone).toHaveBeenCalled());
      expect(vi.mocked(captacaoService.updateAgenda).mock.calls[0][1]).toMatchObject({ status: "ACTIVE" });
    });

    it("Verificar novamente relê o global: depois de um admin preencher os textos, libera Ativar", async () => {
      beAdmin();
      vi.mocked(captacaoService.getConsentConfig)
        .mockResolvedValueOnce(makeConsent({ privacyNotice: null }))
        .mockResolvedValue(makeConsent());
      emptyPreview();
      renderWizard(draft());
      fireEvent.click(await goReview());
      await screen.findByRole("region", { name: /Consentimento \(LGPD\) incompleto/ });
      expect(screen.getByRole("button", { name: /Publicar agenda/ })).toBeDisabled();
      fireEvent.click(screen.getByRole("button", { name: /Verificar novamente/ }));
      await waitFor(() => expect(screen.queryByRole("region", { name: /Consentimento \(LGPD\) incompleto/ })).not.toBeInTheDocument());
      expect(screen.getByRole("button", { name: /Publicar agenda/ })).toBeEnabled();
      expect(captacaoService.getConsentConfig).toHaveBeenCalledTimes(2);
    });

    it("enquanto verifica o global (administrador), Ativar fica bloqueado", async () => {
      beAdmin();
      vi.mocked(captacaoService.getConsentConfig).mockReturnValue(new Promise(() => {}));
      emptyPreview();
      renderWizard(draft());
      fireEvent.click(await goReview());
      expect(screen.getByRole("button", { name: /Publicar agenda/ })).toBeDisabled();
      expect(screen.getByText(/Verificando o consentimento global/)).toBeInTheDocument();
    });

    it("sem acesso de administrador: não consulta o global, avisa que só um admin vê e deixa o back decidir", async () => {
      emptyPreview();
      vi.mocked(captacaoService.updateAgenda).mockRejectedValue(new ApiError("Dados inválidos", 400, "VALIDATION_ERROR", {
        privacyNotice: "Agenda ativa exige o aviso de privacidade global (Admin > Configurações)",
      }));
      const onDone = vi.fn();
      renderWizard(draft(), onDone);
      fireEvent.click(await goReview());
      expect(captacaoService.getConsentConfig).not.toHaveBeenCalled();
      expect(screen.getByRole("note")).toHaveTextContent(/só um administrador consegue consultá-lo/);
      expect(screen.queryByRole("region", { name: /Consentimento \(LGPD\) incompleto/ })).not.toBeInTheDocument();

      fireEvent.click(screen.getByRole("button", { name: /Publicar agenda/ }));
      const alert = await screen.findByText(/Configure o consentimento global em Admin > Configurações \(somente administrador\)/);
      expect(alert).toHaveTextContent(/aviso de privacidade global/);
      expect(onDone).not.toHaveBeenCalled();
    });

    it("CONSENT_OUTDATED do back vira mensagem clara de recarregar", async () => {
      emptyPreview();
      vi.mocked(captacaoService.updateAgenda).mockRejectedValue(new ApiError("O aviso foi atualizado", 409, "CONSENT_OUTDATED"));
      renderWizard(draft());
      fireEvent.click(await goReview());
      fireEvent.click(screen.getByLabelText(/Publicar \(ativa\)/));
      fireEvent.click(screen.getByRole("button", { name: /Publicar agenda/ }));
      expect(await screen.findByText(/atualizado por um administrador/)).toBeInTheDocument();
    });

    it("falha ao ler o global (ex.: 403): não bloqueia por conta própria e orienta o usuário", async () => {
      beAdmin();
      vi.mocked(captacaoService.getConsentConfig).mockRejectedValue(new ApiError("Acesso negado", 403));
      emptyPreview();
      renderWizard(draft());
      fireEvent.click(await goReview());
      await screen.findByRole("note");
      expect(screen.getByRole("note")).toHaveTextContent(/só um administrador consegue consultá-lo/);
      // "Publicar (ativa)" foi marcado acima: sem o global legível o botão não é travado pelo front (o back decide).
      expect(screen.getByRole("button", { name: /Publicar agenda/ })).toBeEnabled();
    });
  });

  it("etapa 5 (público): idade mínima maior que a máxima bloqueia, não chama a API e mostra o erro na etapa", async () => {
    const draft = makeAgenda({ status: "DRAFT", regras: [], bloqueios: [] });
    renderWizard(draft);
    fireEvent.click(screen.getByRole("button", { name: /Público e dados/ }));
    expect(await screen.findByText(/Etapa 5 de 7/)).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText("Idade mínima"), { target: { value: "70" } });
    fireEvent.change(screen.getByLabelText("Idade máxima"), { target: { value: "20" } });
    advance();
    await waitFor(() => expect(screen.getByText(/Etapa 5 de 7/)).toBeInTheDocument());
    expect(captacaoService.updateAgenda).not.toHaveBeenCalled();
    expect(document.querySelector("[aria-invalid='true']")).not.toBeNull();
  });

  describe("política de e-mail e confirmação (etapa 5)", () => {
    const draft = () => makeAgenda({ status: "DRAFT", regras: [], bloqueios: [] });
    const emailMode = (mode: string) => document.getElementById(`agenda-donorEmailMode-${mode}`) as HTMLElement;
    const openAudience = async () => {
      fireEvent.click(screen.getByRole("button", { name: /Público e dados/ }));
      await screen.findByText(/Etapa 5 de 7/);
    };

    it("padrão: e-mail obrigatório + confirmar por e-mail, sem trava no CPF", async () => {
      renderWizard(draft());
      await openAudience();
      expect(screen.getByRole("group", { name: /E-mail e confirmação/ })).toBeInTheDocument();
      expect(screen.getByLabelText("Confirmar por e-mail")).toBeChecked();
      expect(screen.getByLabelText("Confirmar por e-mail")).toBeEnabled();
      expect(screen.queryByText(/o CPF identifica o doador\.$/)).not.toBeInTheDocument();
    });

    it.each([["OPTIONAL", "Opcional"], ["OFF", "Não coletar"]])("e-mail %s (%s): força 'Só enviar instruções', desabilita a confirmação por e-mail e trava o CPF", async (mode) => {
      renderWizard(draft());
      await openAudience();
      fireEvent.click(emailMode(mode));
      expect(screen.getByLabelText("Só enviar instruções")).toBeChecked();
      expect(screen.getByLabelText("Confirmar por e-mail")).toBeDisabled();
      expect(screen.getByText(/Confirmar por e-mail exige o e-mail obrigatório/)).toBeInTheDocument();
      expect(screen.getByText(/Sempre obrigatório sem e-mail obrigatório/)).toBeInTheDocument();
      expect(screen.getByRole("radiogroup", { name: "CPF" })).toHaveAttribute("data-disabled");
      expect(screen.getByText(/código de gestão na tela/)).toBeInTheDocument();
    });

    it("Opcional/Não coletar gravam CPF obrigatório + NOTIFY_ONLY no payload", async () => {
      vi.mocked(captacaoService.updateAgenda).mockResolvedValue(draft());
      renderWizard(draft());
      await openAudience();
      fireEvent.click(emailMode("OFF"));
      advance();
      await waitFor(() => expect(captacaoService.updateAgenda).toHaveBeenCalled());
      expect(vi.mocked(captacaoService.updateAgenda).mock.calls[0][1]).toMatchObject({
        donorEmailMode: "OFF", confirmationMode: "NOTIFY_ONLY", requiredFields: { cpf: "REQUIRED" },
      });
    });

    it("erros 400 por campo (confirmationMode, requiredFields.cpf) voltam à etapa 5 e aparecem nos campos", async () => {
      vi.mocked(captacaoService.updateAgenda).mockRejectedValueOnce(new ApiError("Dados inválidos", 400, "VALIDATION_ERROR", {
        confirmationMode: "Confirmação por e-mail exige o e-mail do doador obrigatório",
        "requiredFields.cpf": "Sem e-mail obrigatório, o CPF do doador precisa ser obrigatório (identificação)",
      }));
      renderWizard(draft());
      await openAudience();
      advance();
      expect(await screen.findByText(/Confirmação por e-mail exige o e-mail do doador obrigatório/)).toBeInTheDocument();
      expect(screen.getByText(/CPF do doador precisa ser obrigatório/)).toBeInTheDocument();
      expect(screen.getByText(/Etapa 5 de 7/)).toBeInTheDocument();
    });

    it("avisa após salvar quando há pedidos pendentes (deliveryPolicyChange) e não avisa sem pendentes", async () => {
      const change = (pendingConfirmations: number) => ({
        from: { donorEmailMode: "REQUIRED", confirmationMode: "EMAIL_CONFIRM" } as const,
        to: { donorEmailMode: "OFF", confirmationMode: "NOTIFY_ONLY" } as const,
        pendingConfirmations,
      });
      vi.mocked(captacaoService.updateAgenda).mockResolvedValueOnce({ ...draft(), deliveryPolicyChange: change(0) });
      renderWizard(draft());
      await openAudience();
      advance();
      await screen.findByText(/Etapa 6 de 7/);
      expect(screen.queryByText(/Política de e-mail alterada/)).not.toBeInTheDocument();

      cleanup();
      vi.mocked(captacaoService.updateAgenda).mockResolvedValueOnce({ ...draft(), deliveryPolicyChange: change(3) });
      renderWizard(draft());
      await openAudience();
      advance();
      expect(await screen.findByText(/Política de e-mail alterada/)).toBeInTheDocument();
      expect(screen.getByText(/3 pedidos pendentes continuam valendo; a mudança vale para os novos agendamentos/)).toBeInTheDocument();
    });

    describe("textos dos e-mails", () => {
      it("padrão (obrigatório + confirmar): mostra os dois blocos com variáveis permitidas, avisos e placeholder do texto padrão", async () => {
        renderWizard(draft());
        await openAudience();
        expect(screen.getByRole("group", { name: /Textos dos e-mails/ })).toBeInTheDocument();
        const a = screen.getByRole("region", { name: /E-mail 1: pedido de confirmação/ });
        const b = screen.getByRole("region", { name: /E-mail 2: agendamento confirmado/ });
        // Assunto e corpo têm listas próprias: {link} só existe no corpo.
        expect(within(a).getAllByText("{prazo}")).toHaveLength(2);
        expect(within(a).getAllByText("{link}")).toHaveLength(1);
        expect(within(a).queryByText("{nome}")).not.toBeInTheDocument();
        expect(within(a).getByText(/endereço ainda não verificado/)).toBeInTheDocument();
        expect(within(b).getAllByText("{nome}")).toHaveLength(2);
        expect(within(b).getAllByText("{link}")).toHaveLength(1);
        expect(within(b).getByText(/Instruções" da etapa Dados gerais/)).toBeInTheDocument();
        expect(within(a).getByLabelText("Assunto")).toHaveAttribute("placeholder", "Confirme seu agendamento - {agenda}");
        expect(within(a).getByText("0/150")).toBeInTheDocument();
        expect(within(a).getByText("0/1000")).toBeInTheDocument();
        expect(within(b).getByText("0/5000")).toBeInTheDocument();
        expect(screen.getByText(/valem só para e-mails novos/)).toBeInTheDocument();
      });

      it("Opcional: só o bloco do e-mail confirmado; Não coletar: nenhum bloco", async () => {
        renderWizard(draft());
        await openAudience();
        fireEvent.click(emailMode("OPTIONAL"));
        expect(screen.queryByRole("region", { name: /E-mail 1/ })).not.toBeInTheDocument();
        expect(screen.getByRole("region", { name: /E-mail 2/ })).toBeInTheDocument();
        fireEvent.click(emailMode("OFF"));
        expect(screen.queryByRole("group", { name: /Textos dos e-mails/ })).not.toBeInTheDocument();
      });

      it("envia os textos no payload (trim; vazio => null) e a revisão indica texto personalizado", async () => {
        vi.mocked(captacaoService.updateAgenda).mockResolvedValue(draft());
        renderWizard(draft());
        await openAudience();
        fireEvent.change(screen.getByLabelText("Assunto", { selector: "#agenda-confirmRequestSubject" }), { target: { value: " Confirme {agenda} " } });
        fireEvent.change(document.getElementById("agenda-confirmedBody") as HTMLElement, { target: { value: "Olá {nome}, {link}" } });
        expect(screen.getByText("18/5000")).toBeInTheDocument();
        advance();
        await waitFor(() => expect(captacaoService.updateAgenda).toHaveBeenCalled());
        expect(vi.mocked(captacaoService.updateAgenda).mock.calls[0][1]).toMatchObject({
          confirmRequestSubject: "Confirme {agenda}", confirmRequestBody: null, confirmedSubject: null, confirmedBody: "Olá {nome}, {link}",
        });
      });

      it("variável desconhecida bloqueia o avanço, aponta o campo e liga o erro por aria-describedby", async () => {
        renderWizard(draft());
        await openAudience();
        const body = document.getElementById("agenda-confirmRequestBody") as HTMLElement;
        fireEvent.change(body, { target: { value: "Olá {nome}" } });
        advance();
        expect(await screen.findByText(/Variável não permitida neste campo: \{nome\}/)).toBeInTheDocument();
        expect(captacaoService.updateAgenda).not.toHaveBeenCalled();
        expect(body).toHaveAttribute("aria-invalid", "true");
        expect(body.getAttribute("aria-describedby")).toContain("agenda-confirmRequestBody-err");
      });

      it("URL literal e variável só do corpo no assunto bloqueiam o avanço com mensagem no campo", async () => {
        renderWizard(draft());
        await openAudience();
        fireEvent.change(document.getElementById("agenda-confirmRequestSubject") as HTMLElement, { target: { value: "Veja {link}" } });
        fireEvent.change(document.getElementById("agenda-confirmedBody") as HTMLElement, { target: { value: "Acesse https://exemplo.com" } });
        advance();
        expect(await screen.findByText(/Variável não permitida neste campo: \{link\}/)).toBeInTheDocument();
        expect(screen.getByText(/Não escreva endereços/)).toBeInTheDocument();
        expect(captacaoService.updateAgenda).not.toHaveBeenCalled();
      });

      it("erro 400 do back em fields.<campo> aparece no campo", async () => {
        vi.mocked(captacaoService.updateAgenda).mockRejectedValueOnce(new ApiError("Dados inválidos", 400, "VALIDATION_ERROR", {
          confirmedSubject: "Variável desconhecida: {x}",
        }));
        renderWizard(draft());
        await openAudience();
        advance();
        expect(await screen.findByText("Variável desconhecida: {x}")).toBeInTheDocument();
        expect(screen.getByText(/Etapa 5 de 7/)).toBeInTheDocument();
      });

      it("Restaurar padrão limpa assunto e texto do bloco e fica desabilitado quando já está no padrão", async () => {
        renderWizard(makeAgenda({ status: "DRAFT", regras: [], bloqueios: [], confirmedSubject: "Meu assunto", confirmedBody: "Meu corpo" }));
        await openAudience();
        const b = screen.getByRole("region", { name: /E-mail 2/ });
        const restore = within(b).getByRole("button", { name: /Restaurar texto padrão/ });
        expect(within(b).getByLabelText("Assunto")).toHaveValue("Meu assunto");
        expect(restore).toBeEnabled();
        fireEvent.click(restore);
        expect(within(b).getByLabelText("Assunto")).toHaveValue("");
        expect(within(b).getByLabelText("Texto do e-mail")).toHaveValue("");
        expect(restore).toBeDisabled();
      });

      it("na revisão, indica 'texto personalizado' só quando há texto", async () => {
        vi.mocked(captacaoService.preview).mockResolvedValue({ from: "2026-11-03", to: "2026-11-10", timezone: "America/Sao_Paulo", days: [] } as never);
        renderWizard(makeAgenda({ status: "DRAFT", regras: [], bloqueios: [], confirmRequestBody: "Olá! {link}" }));
        fireEvent.click(screen.getByRole("button", { name: /Revisão/ }));
        await screen.findByText(/Etapa 7 de 7/);
        expect(screen.getByText("Texto personalizado: pedido de confirmação")).toBeInTheDocument();

        cleanup();
        renderWizard(draft());
        fireEvent.click(screen.getByRole("button", { name: /Revisão/ }));
        await screen.findByText(/Etapa 7 de 7/);
        expect(screen.getByText("Texto padrão do sistema")).toBeInTheDocument();
      });
    });

    it("na revisão, mostra a política e, sem confirmação, o aviso de captchaToken/manageToken; com confirmação, sem aviso", async () => {
      vi.mocked(captacaoService.preview).mockResolvedValue({ from: "2026-11-03", to: "2026-11-10", timezone: "America/Sao_Paulo", days: [] } as never);
      renderWizard(makeAgenda({ status: "DRAFT", regras: [], bloqueios: [], donorEmailMode: "OPTIONAL", confirmationMode: "NOTIFY_ONLY" }));
      fireEvent.click(screen.getByRole("button", { name: /Revisão/ }));
      await screen.findByText(/Etapa 7 de 7/);
      expect(screen.getByText(/E-mail: opcional · Só enviar instruções/)).toBeInTheDocument();
      expect(screen.getByText(/captchaToken e exibir o manageToken/)).toBeInTheDocument();
      expect(screen.getByText(/CPF \(obrigatório\)/)).toBeInTheDocument();

      cleanup();
      renderWizard(draft());
      fireEvent.click(screen.getByRole("button", { name: /Revisão/ }));
      await screen.findByText(/Etapa 7 de 7/);
      expect(screen.getByText(/E-mail: obrigatório · Confirmar por e-mail/)).toBeInTheDocument();
      expect(screen.queryByText(/captchaToken/)).not.toBeInTheDocument();
    });
  });

  it("não há mais etapa de textos de consentimento nem intervalo geral: o stepper tem 7 etapas e a capacidade só pede vagas e antecedência", async () => {
    const draft = makeAgenda({ status: "DRAFT", regras: [], bloqueios: [] });
    renderWizard(draft);
    // Agenda existente libera todas as etapas; a atual (Dados gerais) é texto, as outras 6 são botões do stepper.
    for (const label of ["Capacidade", "Horários", "Bloqueios", "Público e dados", "Questionário", "Revisão"]) {
      expect(screen.getByRole("button", { name: new RegExp(label) })).toBeInTheDocument();
    }
    expect(screen.getAllByRole("listitem").filter((li) => li.closest("nav, ol"))).toHaveLength(7);
    expect(screen.queryByRole("button", { name: /Textos e consentimento/ })).not.toBeInTheDocument();
    expect(screen.getByText(/Etapa 1 de 7/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Capacidade/ }));
    expect(await screen.findByText(/Etapa 2 de 7: Capacidade/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/Intervalo entre horários/)).not.toBeInTheDocument();
    expect(screen.getByText(/definido em cada janela/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Vagas por horário/)).toBeInTheDocument();
    expect(screen.getByLabelText(/Antecedência máxima/)).toBeInTheDocument();
  });

  it("etapa 1 traz as instruções ao doador e nenhum campo de consentimento; o payload não envia textos de consentimento nem intervalo", async () => {
    const draft = makeAgenda({ status: "DRAFT", regras: [], bloqueios: [] });
    vi.mocked(captacaoService.updateAgenda).mockResolvedValue(draft);
    renderWizard(draft);
    expect(screen.queryByLabelText(/Aviso de privacidade/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Consentimento de dados de saúde/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/Autorização do responsável/)).not.toBeInTheDocument();
    fireEvent.change(screen.getByLabelText(/Instruções/), { target: { value: "Traga documento" } });
    advance();
    expect(await screen.findByText(/Etapa 2 de 7/)).toBeInTheDocument();
    const payload = vi.mocked(captacaoService.updateAgenda).mock.calls[0][1] as Record<string, unknown>;
    expect(payload).toMatchObject({ instructions: "Traga documento", status: "DRAFT" });
    for (const k of ["slotIntervalMinutes", "privacyNotice", "healthConsentText", "guardianConsentText", "consentVersion"]) {
      expect(payload).not.toHaveProperty(k);
    }
  });

  it("agenda já ATIVA sem consentimento global (admin): a revisão bloqueia manter ATIVA, sem gravar", async () => {
    sessionStorage.setItem("_nav_m", JSON.stringify(["/admin"]));
    vi.mocked(captacaoService.getConsentConfig).mockResolvedValue(makeConsent({ privacyNotice: null }));
    vi.mocked(captacaoService.preview).mockResolvedValue({ from: "2026-11-03", to: "2026-11-10", timezone: "America/Sao_Paulo", days: [] } as never);
    renderWizard(makeAgenda({ status: "ACTIVE", regras: [], bloqueios: [] }));
    fireEvent.click(screen.getByRole("button", { name: /Revisão/ }));
    await screen.findByRole("region", { name: /Consentimento \(LGPD\) incompleto/ });
    expect(screen.getByRole("button", { name: /Publicar agenda/ })).toBeDisabled();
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
    fireEvent.click(screen.getByRole("button", { name: "Descartar" }));
    expect(onCancel).toHaveBeenCalled();
  });

  describe("alterações não salvas nos editores", () => {
    const draft = () => makeAgenda({ status: "DRAFT", regras: [], bloqueios: [] });
    const goToRules = async () => {
      renderWizard(draft());
      fireEvent.click(screen.getByRole("button", { name: /Horários/ }));
      expect(await screen.findByText(/Etapa 3 de 7/)).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: /Janela semanal/ }));
    };

    it("avisa ao avançar com linhas de horário não salvas; dá para voltar e salvar ou continuar sem salvar", async () => {
      await goToRules();
      advance();
      expect(await screen.findByText("Alterações não salvas")).toBeInTheDocument();
      fireEvent.click(screen.getByRole("button", { name: "Voltar e salvar" }));
      expect(screen.getByText(/Etapa 3 de 7/)).toBeInTheDocument();
      advance();
      fireEvent.click(await screen.findByRole("button", { name: "Continuar sem salvar" }));
      expect(await screen.findByText(/Etapa 4 de 7/)).toBeInTheDocument();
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
      fireEvent.click(await screen.findByRole("button", { name: /Janela semanal/ }));
      fireEvent.click(screen.getByRole("button", { name: "Sair do assistente" }));
      expect(onCancel).not.toHaveBeenCalled();
      fireEvent.click(await screen.findByRole("button", { name: "Continuar sem salvar" }));
      expect(onCancel).toHaveBeenCalled();
      expect(screen.queryByText(/a agenda fica salva/)).not.toBeInTheDocument();
    });

    it("sem alterações navega direto, sem confirmação", async () => {
      renderWizard(draft());
      fireEvent.click(screen.getByRole("button", { name: /Horários/ }));
      expect(await screen.findByText(/Etapa 3 de 7/)).toBeInTheDocument();
      advance();
      expect(await screen.findByText(/Etapa 4 de 7/)).toBeInTheDocument();
      expect(screen.queryByText("Alterações não salvas")).not.toBeInTheDocument();
    });
  });
});

describe("AgendaWizard a partir de uma campanha (createAgenda, prefill e campos travados)", () => {
  const prefill = {
    name: "Mutirão de Verão", slug: "mutirao-de-verao", description: "Coleta em praça pública.", instructions: "Venha doar!",
    unitId: "1", serviceId: "10", timezone: "America/Sao_Paulo", minAge: "18", maxAge: "69", acceptsMinors: false,
  };
  const renderFromCampaign = (createAgenda = vi.fn(), initial: ReturnType<typeof makeAgenda> | null = null) =>
    render(
      <AgendaWizard units={units} services={services} initialAgenda={initial} prefill={prefill} lockedFields={["unitId", "serviceId"]}
        createAgenda={createAgenda} onDone={vi.fn()} onCancel={vi.fn()} />,
    );

  it("abre pré-preenchido com os dados da campanha e com unidade e serviço travados", () => {
    renderFromCampaign();
    expect(screen.getByLabelText("Nome *")).toHaveValue("Mutirão de Verão");
    expect(screen.getByLabelText(/Endereço público/)).toHaveValue("mutirao-de-verao");
    expect(screen.getByLabelText("Descrição")).toHaveValue("Coleta em praça pública.");
    expect(screen.getByRole("combobox", { name: "Unidade *" })).toHaveTextContent("Hemocentro");
    expect(screen.getByRole("combobox", { name: "Unidade *" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Serviço da unidade *" })).toHaveTextContent("Coleta");
    expect(screen.getByRole("combobox", { name: "Serviço da unidade *" })).toBeDisabled();
    expect(screen.getAllByText(/Definid[oa] pela campanha de origem/).length).toBe(2);
  });

  it("o slug sugerido não acompanha mais o nome digitado", () => {
    renderFromCampaign();
    fireEvent.change(screen.getByLabelText("Nome *"), { target: { value: "Outro nome" } });
    expect(screen.getByLabelText(/Endereço público/)).toHaveValue("mutirao-de-verao");
  });

  it("cria o rascunho pela função injetada (vinculada à campanha), nunca pelo serviço de agenda avulsa", async () => {
    const draft = makeAgenda({ status: "DRAFT", regras: [], bloqueios: [] });
    const createAgenda = vi.fn().mockResolvedValue(draft);
    renderFromCampaign(createAgenda);
    advance();
    expect(await screen.findByText(/Etapa 2 de 7/)).toBeInTheDocument();
    advance();
    expect(await screen.findByText(/Etapa 3 de 7/)).toBeInTheDocument();
    expect(createAgenda).toHaveBeenCalledTimes(1);
    expect(createAgenda.mock.calls[0][0]).toMatchObject({
      name: "Mutirão de Verão", slug: "mutirao-de-verao", unitId: 1, serviceId: 10, status: "DRAFT", timezone: "America/Sao_Paulo", minAge: 18, maxAge: 69, acceptsMinors: false,
    });
    expect(captacaoService.createAgenda).not.toHaveBeenCalled();
    // Depois do primeiro passo é uma agenda comum: os editores usam a agenda criada.
    expect(screen.getByRole("button", { name: /Salvar horários/ })).toBeInTheDocument();
  });

  it("erro do back na criação vinculada (ex.: unidade diferente da campanha) volta à etapa do campo", async () => {
    const createAgenda = vi.fn().mockRejectedValue(new ApiError("Dados inválidos", 400, "VALIDATION_ERROR", { unitId: "Deve ser a unidade da campanha" }));
    renderFromCampaign(createAgenda);
    advance();
    await screen.findByText(/Etapa 2 de 7/);
    advance();
    expect(await screen.findByText("Deve ser a unidade da campanha")).toBeInTheDocument();
    expect(screen.getByText(/Etapa 1 de 7/)).toBeInTheDocument();
  });

  it("o prefill vale só para agenda NOVA: retomar uma agenda existente mantém os dados dela", () => {
    renderFromCampaign(vi.fn(), makeAgenda({ status: "DRAFT", name: "Agenda já criada", slug: "ja-criada" }));
    expect(screen.getByLabelText("Nome *")).toHaveValue("Agenda já criada");
    expect(screen.getByLabelText(/Endereço público/)).toHaveValue("ja-criada");
  });

  it("sem as props novas o wizard segue avulso: unidade/serviço livres e criação pelo serviço padrão", () => {
    renderWizard();
    expect(screen.getByRole("combobox", { name: "Unidade *" })).toBeEnabled();
    expect(screen.queryByText(/pela campanha de origem/)).not.toBeInTheDocument();
    expect(screen.getByLabelText("Nome *")).toHaveValue("");
  });
});
