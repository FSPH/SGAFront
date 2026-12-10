import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("@/services/captacaoService", () => ({ captacaoService: { getAgenda: vi.fn(), updateAgenda: vi.fn(), getQuestionnaire: vi.fn(), getConsentConfig: vi.fn(), preview: vi.fn(), getCampanha: vi.fn() } }));

import { captacaoService } from "@/services/captacaoService";
import { ApiError } from "@/lib/apiClient";
import { AgendaManager } from "./AgendaManager";
import { makeAgenda, makeConsent, services, units } from "./testFixtures";

// jsdom não implementa estes métodos de ponteiro/rolagem usados pelo Radix Select.
Element.prototype.hasPointerCapture ??= () => false;
Element.prototype.setPointerCapture ??= () => {};
Element.prototype.releasePointerCapture ??= () => {};
Element.prototype.scrollIntoView ??= () => {};

afterEach(() => { cleanup(); vi.clearAllMocks(); sessionStorage.clear(); });

const props = { agendaId: 7, units, services };
const emptyQuestionnaire = { draft: null, published: null, versions: [] };
const beAdmin = () => sessionStorage.setItem("_nav_m", JSON.stringify(["/admin"]));
const regra = [{ kind: "WEEKLY" as const, weekday: 1, startTime: "08:00", endTime: "12:00", slotIntervalMinutes: 15 }];

const load = (agenda = makeAgenda()) => {
  vi.mocked(captacaoService.getAgenda).mockResolvedValue(agenda);
  vi.mocked(captacaoService.getQuestionnaire).mockResolvedValue(emptyQuestionnaire);
  vi.mocked(captacaoService.preview).mockResolvedValue({ from: "2026-11-03", to: "2026-11-10", timezone: "America/Sao_Paulo", days: [] } as never);
};
// Radix Tabs ativa no mouseDown (não no click).
const openTab = (name: RegExp) => fireEvent.mouseDown(screen.getByRole("tab", { name, hidden: true }), { button: 0, ctrlKey: false });
const saveBtn = () => screen.getByRole("button", { name: /Salvar dados|Salvando/, hidden: true });
const rename = (value: string) => fireEvent.change(screen.getByLabelText("Nome *"), { target: { value } });

describe("AgendaManager", () => {
  it("abre na aba Dados, lista as abas e não tem mais 'Editar agenda'", async () => {
    load();
    const onBack = vi.fn();
    render(<AgendaManager {...props} onBack={onBack} />);
    expect(await screen.findByRole("tab", { name: /Dados/ })).toHaveAttribute("aria-selected", "true");
    expect(screen.getAllByRole("tab").map((t) => t.textContent)).toEqual(["Dados", "Horários", "Bloqueios", "Questionário", "Pré-visualização", "Agendamentos"]);
    expect(screen.getByLabelText("Nome *")).toHaveValue("Doação Centro");
    expect(screen.getByText(/Hemocentro · Coleta · \/doacao-centro/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Editar agenda|Corrigir agora/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Agendas$/ }));
    expect(onBack).toHaveBeenCalled();
  });

  it("sinaliza agenda ativa sem janelas como fora do ar e leva à aba Horários", async () => {
    load(makeAgenda({ regras: [] }));
    render(<AgendaManager {...props} onBack={vi.fn()} />);
    const banner = (await screen.findByText(/Esta agenda está ativa, mas/)).closest("[role=alert]");
    expect(banner).toHaveTextContent(/fora do ar no site.*falta horários de atendimento/);
    fireEvent.click(screen.getByRole("button", { name: /Ir para Horários/ }));
    expect(screen.getByRole("tab", { name: /Horários/ })).toHaveAttribute("aria-selected", "true");
  });

  it("agenda ativa com janela não mostra o aviso de fora do ar", async () => {
    load(makeAgenda({ regras: regra }));
    render(<AgendaManager {...props} onBack={vi.fn()} />);
    await screen.findByRole("tab", { name: /Horários/ });
    expect(screen.queryByText(/fora do ar no site/)).not.toBeInTheDocument();
  });

  it("administrador: lê o consentimento global e bloqueia a publicação do questionário se falta o texto de saúde", async () => {
    beAdmin();
    vi.mocked(captacaoService.getConsentConfig).mockResolvedValue(makeConsent({ healthConsentText: null }));
    load(makeAgenda({ publishedQuestionnaireId: 3 }));
    render(<AgendaManager {...props} onBack={vi.fn()} />);
    await screen.findByRole("tab", { name: /Questionário/ }); openTab(/Questionário/);
    expect(await screen.findByText(/Publicação bloqueada|Não há rascunho/)).toBeInTheDocument();
    await waitFor(() => expect(screen.getByRole("link", { name: /Abrir Configurações/ })).toBeInTheDocument());
  });

  it("quem não é administrador nem consulta o consentimento global (sem chamada, sem erro)", async () => {
    load(makeAgenda({ publishedQuestionnaireId: 3 }));
    render(<AgendaManager {...props} onBack={vi.fn()} />);
    await screen.findByRole("tab", { name: /Horários/ });
    expect(captacaoService.getConsentConfig).not.toHaveBeenCalled();
    expect(screen.queryByRole("link", { name: /Abrir Configurações/ })).not.toBeInTheDocument();
  });

  it("mostra erro de carga com tentar novamente", async () => {
    vi.mocked(captacaoService.getAgenda).mockRejectedValueOnce(new ApiError("Agenda não encontrada", 404)).mockResolvedValue(makeAgenda());
    vi.mocked(captacaoService.getQuestionnaire).mockResolvedValue(emptyQuestionnaire);
    render(<AgendaManager {...props} onBack={vi.fn()} />);
    expect(await screen.findByRole("alert")).toHaveTextContent("Agenda não encontrada");
    fireEvent.click(screen.getByRole("button", { name: /Tentar novamente/ }));
    expect(await screen.findByRole("tab", { name: /Horários/ })).toBeInTheDocument();
  });

  describe("aba Dados", () => {
    it("Salvar dados começa desabilitado, grava o payload, mostra 'Salvando…' e atualiza o cabeçalho", async () => {
      load();
      let resolve!: (a: ReturnType<typeof makeAgenda>) => void;
      vi.mocked(captacaoService.updateAgenda).mockReturnValue(new Promise((r) => { resolve = r; }));
      render(<AgendaManager {...props} onBack={vi.fn()} />);
      await screen.findByLabelText("Nome *");
      expect(saveBtn()).toBeDisabled();
      rename("  Doação Norte  ");
      expect(saveBtn()).toBeEnabled();
      expect(screen.getByText("Alterações não salvas")).toBeInTheDocument();
      fireEvent.click(saveBtn());
      expect(await screen.findByRole("button", { name: /Salvando…/ })).toBeDisabled();
      expect(captacaoService.updateAgenda).toHaveBeenCalledWith(7, expect.objectContaining({ name: "Doação Norte", slug: "doacao-centro", status: "ACTIVE", unitId: 1, serviceId: 10 }));
      resolve(makeAgenda({ name: "Doação Norte" }));
      expect(await screen.findByText("Dados salvos")).toBeInTheDocument();
      expect(screen.getByText("Doação Norte", { selector: "span.break-words" })).toBeInTheDocument();
      expect(screen.getByLabelText("Nome *")).toHaveValue("Doação Norte");
      expect(saveBtn()).toBeDisabled();
      expect(screen.queryByText("Alterações não salvas")).not.toBeInTheDocument();
    });

    it("recarrega a pré-visualização ao salvar (revision)", async () => {
      load();
      vi.mocked(captacaoService.updateAgenda).mockResolvedValue(makeAgenda({ name: "Outra" }));
      render(<AgendaManager {...props} onBack={vi.fn()} />);
      await screen.findByRole("tab", { name: /Pré-visualização/ }); openTab(/Pré-visualização/);
      await waitFor(() => expect(captacaoService.preview).toHaveBeenCalledTimes(1));
      openTab(/Dados/);
      rename("Outra");
      fireEvent.click(saveBtn());
      await screen.findByText("Dados salvos");
      openTab(/Pré-visualização/);
      await waitFor(() => expect(captacaoService.preview).toHaveBeenCalledTimes(2));
    });

    it("validação local: não chama a API e foca o primeiro campo com erro", async () => {
      load();
      render(<AgendaManager {...props} onBack={vi.fn()} />);
      await screen.findByLabelText("Nome *");
      rename("");
      fireEvent.click(saveBtn());
      expect((await screen.findAllByText(/Informe o nome/)).length).toBeGreaterThan(1); // no campo e na lista de impedimentos da situação
      expect(screen.getByLabelText("Nome *")).toHaveAttribute("aria-invalid", "true");
      await waitFor(() => expect(screen.getByLabelText("Nome *")).toHaveFocus());
      expect(captacaoService.updateAgenda).not.toHaveBeenCalled();
    });

    it("erro do servidor por campo aparece no campo (aria-invalid) e some ao corrigir", async () => {
      load();
      vi.mocked(captacaoService.updateAgenda).mockRejectedValue(new ApiError("Já existe", 409, "SLUG_TAKEN", { slug: "Endereço já em uso" }));
      render(<AgendaManager {...props} onBack={vi.fn()} />);
      await screen.findByLabelText("Nome *");
      fireEvent.change(screen.getByLabelText(/Endereço/), { target: { value: "novo-slug" } });
      fireEvent.click(saveBtn());
      expect(await screen.findByText("Endereço já em uso")).toBeInTheDocument();
      expect(screen.getByText("Revise os campos destacados.")).toBeInTheDocument();
      expect(screen.getByLabelText(/Endereço/)).toHaveAttribute("aria-invalid", "true");
      fireEvent.change(screen.getByLabelText(/Endereço/), { target: { value: "outro-slug" } });
      expect(screen.queryByText("Endereço já em uso")).not.toBeInTheDocument();
    });

    it("erro sem campo conhecido vai ao resumo", async () => {
      load();
      vi.mocked(captacaoService.updateAgenda).mockRejectedValue(new ApiError("Falha geral", 500));
      render(<AgendaManager {...props} onBack={vi.fn()} />);
      await screen.findByLabelText("Nome *");
      rename("Outra");
      fireEvent.click(saveBtn());
      expect(await screen.findByText("Falha geral")).toBeInTheDocument();
    });

    it("recusa de consentimento do back vira mensagem clara", async () => {
      load();
      vi.mocked(captacaoService.updateAgenda).mockRejectedValue(new ApiError("Desatualizado", 409, "CONSENT_OUTDATED"));
      render(<AgendaManager {...props} onBack={vi.fn()} />);
      await screen.findByLabelText("Nome *");
      rename("Outra");
      fireEvent.click(saveBtn());
      expect(await screen.findByText(/texto de consentimento foi atualizado/)).toBeInTheDocument();
    });

    it("avisa quando há pedidos pendentes após mudar a política de e-mail", async () => {
      load();
      vi.mocked(captacaoService.updateAgenda).mockResolvedValue({
        ...makeAgenda({ name: "Outra" }),
        deliveryPolicyChange: { from: { donorEmailMode: "REQUIRED", confirmationMode: "EMAIL_CONFIRM" }, to: { donorEmailMode: "OFF", confirmationMode: "NOTIFY_ONLY" }, pendingConfirmations: 1 },
      });
      render(<AgendaManager {...props} onBack={vi.fn()} />);
      await screen.findByLabelText("Nome *");
      rename("Outra");
      fireEvent.click(saveBtn());
      expect(await screen.findByText(/Política de e-mail alterada/)).toBeInTheDocument();
      expect(screen.getByText(/1 pedido pendente continua valendo/)).toBeInTheDocument();
    });

    it("tem a seção Textos dos e-mails e a situação (rascunho de agenda DRAFT não oferece Inativa)", async () => {
      load(makeAgenda({ status: "DRAFT" }));
      render(<AgendaManager {...props} onBack={vi.fn()} />);
      await screen.findByLabelText("Nome *");
      expect(screen.getByText("Textos dos e-mails")).toBeInTheDocument();
      expect(screen.getByLabelText(/Publicar \(ativa\)/)).toBeInTheDocument();
      expect(screen.getByLabelText(/Manter como rascunho/)).toBeChecked();
      expect(screen.queryByLabelText(/Inativa/)).not.toBeInTheDocument();
      cleanup();
      load(makeAgenda({ status: "ACTIVE" }));
      render(<AgendaManager {...props} onBack={vi.fn()} />);
      await screen.findByLabelText("Nome *");
      expect(screen.getByLabelText(/Inativa/)).toBeInTheDocument();
    });

    it("ativar com consentimento global incompleto (admin) bloqueia o salvar e explica; rascunho libera", async () => {
      beAdmin();
      vi.mocked(captacaoService.getConsentConfig).mockResolvedValue(makeConsent({ privacyNotice: null }));
      load(makeAgenda({ status: "DRAFT", regras: regra }));
      vi.mocked(captacaoService.updateAgenda).mockResolvedValue(makeAgenda({ status: "DRAFT", regras: regra }));
      render(<AgendaManager {...props} onBack={vi.fn()} />);
      await screen.findByLabelText("Nome *");
      fireEvent.click(screen.getByRole("button", { name: /^Situação/ }));
      fireEvent.click(screen.getByLabelText(/Publicar \(ativa\)/));
      expect(await screen.findByRole("region", { name: /Consentimento \(LGPD\) incompleto/ })).toBeInTheDocument();
      expect(screen.getByText(/Para publicar, ajuste antes/)).toBeInTheDocument();
      fireEvent.click(saveBtn());
      expect(await screen.findByText(/consentimento global está incompleto/)).toBeInTheDocument();
      expect(captacaoService.updateAgenda).not.toHaveBeenCalled();
      fireEvent.click(screen.getByLabelText(/Manter como rascunho/));
      expect(saveBtn()).toBeDisabled(); // voltou ao estado original: nada mudou
      rename("Outra");
      fireEvent.click(saveBtn());
      await screen.findByText("Dados salvos");
      expect(captacaoService.updateAgenda).toHaveBeenCalledWith(7, expect.objectContaining({ name: "Outra", status: "DRAFT" }));
    });

    it("ativar com dados que não passam nas regras de ativação lista os impedimentos, marca os campos e não grava", async () => {
      load(makeAgenda({ status: "DRAFT", donorEmailMode: "OFF", confirmationMode: "EMAIL_CONFIRM", requiredFields: { cpf: "OPTIONAL" } }));
      render(<AgendaManager {...props} onBack={vi.fn()} />);
      await screen.findByLabelText("Nome *");
      fireEvent.click(screen.getByLabelText(/Publicar \(ativa\)/));
      const alert = await screen.findByText(/Para publicar, ajuste antes/);
      expect(alert.closest("[role=alert]")?.querySelectorAll("li").length).toBeGreaterThan(0);
      fireEvent.click(saveBtn());
      expect((await screen.findAllByText(/Confirmação por e-mail exige o e-mail do doador obrigatório/)).length).toBeGreaterThan(1);
      expect(captacaoService.updateAgenda).not.toHaveBeenCalled();
    });

    it("ativar uma agenda válida (consentimento suficiente) envia status ACTIVE", async () => {
      beAdmin();
      vi.mocked(captacaoService.getConsentConfig).mockResolvedValue(makeConsent());
      load(makeAgenda({ status: "DRAFT", regras: regra }));
      vi.mocked(captacaoService.updateAgenda).mockResolvedValue(makeAgenda({ status: "ACTIVE", regras: regra }));
      render(<AgendaManager {...props} onBack={vi.fn()} />);
      await screen.findByLabelText("Nome *");
      await waitFor(() => expect(captacaoService.getConsentConfig).toHaveBeenCalled());
      fireEvent.click(screen.getByLabelText(/Publicar \(ativa\)/));
      await waitFor(() => expect(saveBtn()).toBeEnabled());
      fireEvent.click(saveBtn());
      await screen.findByText("Dados salvos");
      expect(captacaoService.updateAgenda).toHaveBeenCalledWith(7, expect.objectContaining({ status: "ACTIVE" }));
      expect(screen.getByText("Ativa", { selector: "span" })).toBeInTheDocument();
    });
  });

  describe("alterações não salvas", () => {
    it("trocar de aba com a aba Dados alterada pede confirmação; 'Voltar e salvar' mantém, 'Continuar sem salvar' troca e preserva o rascunho", async () => {
      load();
      render(<AgendaManager {...props} onBack={vi.fn()} />);
      await screen.findByLabelText("Nome *");
      rename("Rascunho local");
      openTab(/Horários/);
      let dialog = await screen.findByRole("dialog");
      expect(dialog).toHaveTextContent("Alterações não salvas");
      fireEvent.click(within(dialog).getByRole("button", { name: "Voltar e salvar" }));
      await waitFor(() => expect(screen.queryByRole("dialog")).not.toBeInTheDocument());
      expect(screen.getByRole("tab", { name: /Dados/ })).toHaveAttribute("aria-selected", "true");

      openTab(/Horários/);
      dialog = await screen.findByRole("dialog");
      fireEvent.click(within(dialog).getByRole("button", { name: "Continuar sem salvar" }));
      await waitFor(() => expect(screen.getByRole("tab", { name: /Horários/ })).toHaveAttribute("aria-selected", "true"));
      openTab(/Dados/); // sem alteração nas demais abas: sem aviso
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(screen.getByLabelText("Nome *")).toHaveValue("Rascunho local"); // forceMount não perde o rascunho
    });

    it("sem alterações a troca de aba é direta", async () => {
      load();
      render(<AgendaManager {...props} onBack={vi.fn()} />);
      await screen.findByRole("tab", { name: /Bloqueios/ }); openTab(/Bloqueios/);
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
      expect(screen.getByRole("tab", { name: /Bloqueios/ })).toHaveAttribute("aria-selected", "true");
    });

    it("voltar à lista com alterações pede confirmação; confirmar volta", async () => {
      load();
      const onBack = vi.fn();
      render(<AgendaManager {...props} onBack={onBack} />);
      await screen.findByLabelText("Nome *");
      rename("Outra");
      fireEvent.click(screen.getByRole("button", { name: /^Agendas$/ }));
      expect(onBack).not.toHaveBeenCalled();
      fireEvent.click(within(await screen.findByRole("dialog")).getByRole("button", { name: "Continuar sem salvar" }));
      expect(onBack).toHaveBeenCalled();
    });

    it("fechar/recarregar o navegador é interceptado só com alterações", async () => {
      load();
      render(<AgendaManager {...props} onBack={vi.fn()} />);
      await screen.findByLabelText("Nome *");
      const clean = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(clean);
      expect(clean.defaultPrevented).toBe(false);
      rename("Outra");
      const dirty = new Event("beforeunload", { cancelable: true });
      window.dispatchEvent(dirty);
      expect(dirty.defaultPrevented).toBe(true);
    });
  });
});

describe("AgendaManager: vínculo com a campanha", () => {
  it("agenda de campanha mostra o selo com o NOME da campanha e link para ela", async () => {
    load(makeAgenda({ campanhaId: 3 }));
    vi.mocked(captacaoService.getCampanha).mockResolvedValue({ name: "Mutirão de Verão" } as never);
    render(<AgendaManager {...props} onBack={vi.fn()} />);
    const link = await screen.findByRole("link", { name: /Campanha Mutirão de Verão da agenda Doação Centro/ });
    expect(link).toHaveAttribute("href", "#/captacao/campanhas/3");
    expect(link).toHaveTextContent("Campanha: Mutirão de Verão");
    expect(captacaoService.getCampanha).toHaveBeenCalledWith(3);
  });

  it("se o nome não carregar, mostra o selo genérico (o link continua funcionando)", async () => {
    load(makeAgenda({ campanhaId: 3 }));
    vi.mocked(captacaoService.getCampanha).mockRejectedValue(new Error("offline"));
    render(<AgendaManager {...props} onBack={vi.fn()} />);
    const link = await screen.findByRole("link", { name: /Campanha vinculada/ });
    expect(link).toHaveTextContent("De campanha");
  });

  it("agenda de campanha trava unidade, serviço e fuso na aba Dados, com a explicação", async () => {
    load(makeAgenda({ campanhaId: 3 }));
    vi.mocked(captacaoService.getCampanha).mockResolvedValue({ name: "Mutirão de Verão" } as never);
    render(<AgendaManager {...props} onBack={vi.fn()} />);
    await screen.findByRole("tab", { name: /Dados/ });
    expect(screen.getByRole("combobox", { name: "Unidade *" })).toBeDisabled();
    expect(screen.getByRole("combobox", { name: "Serviço da unidade *" })).toBeDisabled();
    expect(screen.getByLabelText("Fuso horário *")).toBeDisabled();
    expect(screen.getByText(/pertence a uma campanha/)).toBeInTheDocument();
  });

  it("agenda avulsa mantém unidade, serviço e fuso editáveis", async () => {
    load();
    render(<AgendaManager {...props} onBack={vi.fn()} />);
    await screen.findByRole("tab", { name: /Dados/ });
    expect(screen.getByRole("combobox", { name: "Unidade *" })).toBeEnabled();
    expect(screen.getByLabelText("Fuso horário *")).toBeEnabled();
  });

  it("agenda avulsa não consulta nem mostra campanha", async () => {
    load();
    render(<AgendaManager {...props} onBack={vi.fn()} />);
    await screen.findByRole("tab", { name: /Dados/ });
    expect(screen.queryByRole("link", { name: /Campanha/ })).not.toBeInTheDocument();
    expect(captacaoService.getCampanha).not.toHaveBeenCalled();
  });
});
