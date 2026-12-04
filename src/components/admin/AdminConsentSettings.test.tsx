import { describe, it, expect, vi, afterEach } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";

vi.mock("@/services/captacaoService", () => ({
  captacaoService: { getConsentConfig: vi.fn(), updateConsentConfig: vi.fn() },
}));

import { captacaoService } from "@/services/captacaoService";
import { ApiError } from "@/lib/apiClient";
import { makeConsent, PRIVACY_NOTICE } from "@/components/captacao/testFixtures";
import { AdminConsentSettings } from "./AdminConsentSettings";

afterEach(() => { cleanup(); vi.clearAllMocks(); });

const NOTICE_2 = `${PRIVACY_NOTICE} Texto novo.`;
const empty = () => makeConsent({ consentVersion: null, privacyNotice: null, healthConsentText: null, guardianConsentText: null, updatedAt: null, updatedBy: null });
const field = (name: string) => screen.getByLabelText(name) as HTMLTextAreaElement;
const save = () => screen.getByRole("button", { name: /Salvar nova versão/ });

/** Salvar agora abre o diálogo de confirmação; este helper clica em "Salvar" e confirma. */
const saveAndConfirm = () => {
  fireEvent.click(save());
  fireEvent.click(screen.getByRole("button", { name: /Confirmar e salvar/ }));
};

const renderLoaded = async (config = makeConsent()) => {
  vi.mocked(captacaoService.getConsentConfig).mockResolvedValue(config);
  render(<AdminConsentSettings />);
  await screen.findByRole("heading", { name: /Consentimento da captação/ });
};

describe("AdminConsentSettings", () => {
  it("carrega e mostra versão vigente, quem atualizou, impacto e os três textos", async () => {
    await renderLoaded();
    expect(screen.getByText("G-3")).toBeInTheDocument();
    expect(screen.getByText(/Atualizado por/)).toHaveTextContent("Maria Admin");
    const impact = screen.getByTestId("consent-impact");
    expect(impact).toHaveTextContent("2 agenda(s) ativa(s) dependem do aviso de privacidade");
    expect(impact).toHaveTextContent("1 com questionário dependem do consentimento de saúde");
    expect(impact).toHaveTextContent("1 que aceitam menores dependem da autorização do responsável");
    expect(field("Aviso de privacidade").value).toBe(PRIVACY_NOTICE);
    expect(field("Consentimento de dados de saúde").value).toMatch(/dados de saúde/);
    expect(field("Consentimento do responsável legal").value).toMatch(/responsável legal/);
    expect(screen.getByRole("note")).toHaveTextContent(/nova versão.*pendentes de confirmação seguem a versão que o doador aceitou/);
    expect(save()).toBeDisabled();
  });

  it("global vazio: sem versão, avisa que nenhuma agenda é oferecida", async () => {
    await renderLoaded(empty());
    expect(screen.getByText(/consentimento vazio: nenhuma agenda é oferecida ao público/)).toBeInTheDocument();
    expect(screen.queryByText(/Atualizado por/)).not.toBeInTheDocument();
    expect(field("Aviso de privacidade").value).toBe("");
  });

  it("salva com ifVersion = versão vista, textos exatos (sem trim) e mostra a versão nova", async () => {
    await renderLoaded();
    const typed = `${NOTICE_2}\n`;
    fireEvent.change(field("Aviso de privacidade"), { target: { value: typed } });
    expect(save()).toBeEnabled();
    vi.mocked(captacaoService.updateConsentConfig).mockResolvedValue(makeConsent({ consentVersion: "G-4", privacyNotice: typed }));
    saveAndConfirm();
    await waitFor(() => expect(captacaoService.updateConsentConfig).toHaveBeenCalledTimes(1));
    expect(captacaoService.updateConsentConfig).toHaveBeenCalledWith({
      privacyNotice: typed,
      healthConsentText: makeConsent().healthConsentText,
      guardianConsentText: makeConsent().guardianConsentText,
      ifVersion: "G-3",
    });
    expect(await screen.findByText(/Nova versão vigente: G-4/)).toBeInTheDocument();
    expect(screen.getByText("G-4")).toBeInTheDocument();
  });

  it("global vazio: primeiro salvamento manda ifVersion null e esvazia (null) os textos em branco", async () => {
    await renderLoaded(empty());
    fireEvent.change(field("Aviso de privacidade"), { target: { value: NOTICE_2 } });
    fireEvent.change(field("Consentimento de dados de saúde"), { target: { value: "   \n " } });
    vi.mocked(captacaoService.updateConsentConfig).mockResolvedValue(makeConsent({ consentVersion: "G-1", healthConsentText: null, guardianConsentText: null }));
    saveAndConfirm();
    await waitFor(() => expect(captacaoService.updateConsentConfig).toHaveBeenCalledWith({
      privacyNotice: NOTICE_2, healthConsentText: null, guardianConsentText: null, ifVersion: null,
    }));
    expect(await screen.findByText(/Nova versão vigente: G-1/)).toBeInTheDocument();
  });

  it("aviso curto (menos de 200 caracteres) bloqueia o salvamento com o contador; vazio é permitido", async () => {
    await renderLoaded();
    fireEvent.change(field("Aviso de privacidade"), { target: { value: "curto" } });
    expect(screen.getByText(/deve ter ao menos 200 caracteres \(tem 5\)/)).toBeInTheDocument();
    expect(field("Aviso de privacidade")).toHaveAttribute("aria-invalid", "true");
    expect(screen.getByText(/5\/200/)).toBeInTheDocument();
    expect(save()).toBeDisabled();
    fireEvent.change(field("Aviso de privacidade"), { target: { value: "" } });
    expect(screen.queryByText(/deve ter ao menos 200/)).not.toBeInTheDocument();
    expect(save()).toBeEnabled();
  });

  it("texto acima do teto devolvido pelo back bloqueia o salvamento", async () => {
    await renderLoaded(makeConsent({ limits: { privacyNoticeMin: 200, textMax: 300 } }));
    fireEvent.change(field("Consentimento do responsável legal"), { target: { value: "x".repeat(301) } });
    expect(screen.getByText("Máximo de 300 caracteres.")).toBeInTheDocument();
    expect(save()).toBeDisabled();
  });

  it("Descartar alterações volta ao texto vigente", async () => {
    await renderLoaded();
    fireEvent.change(field("Aviso de privacidade"), { target: { value: NOTICE_2 } });
    fireEvent.click(screen.getByRole("button", { name: /Descartar alterações/ }));
    expect(field("Aviso de privacidade").value).toBe(PRIVACY_NOTICE);
    expect(save()).toBeDisabled();
  });

  describe("409 CONSENT_CONFIG_CONFLICT (outra pessoa alterou antes)", () => {
    const conflict = () => new ApiError("O consentimento foi alterado por outra pessoa", 409, "CONSENT_CONFIG_CONFLICT", { ifVersion: "Versão desatualizada" });

    it("mantém o rascunho, oferece recarregar sem perdê-lo, mostra o texto vigente e salva de novo com a versão nova", async () => {
      await renderLoaded();
      fireEvent.change(field("Aviso de privacidade"), { target: { value: NOTICE_2 } });
      vi.mocked(captacaoService.updateConsentConfig).mockRejectedValueOnce(conflict());
      saveAndConfirm();
      const alert = await screen.findByRole("alert");
      expect(alert).toHaveTextContent(/Outra pessoa alterou o consentimento/);
      expect(alert).toHaveTextContent(/Seu rascunho foi mantido/);
      expect(field("Aviso de privacidade").value).toBe(NOTICE_2);

      const newer = makeConsent({ consentVersion: "G-5", privacyNotice: `${PRIVACY_NOTICE} Versão de outra pessoa.` });
      vi.mocked(captacaoService.getConsentConfig).mockResolvedValue(newer);
      fireEvent.click(screen.getByRole("button", { name: /Recarregar versão vigente \(manter meu rascunho\)/ }));
      await waitFor(() => expect(screen.getByText("G-5")).toBeInTheDocument());
      expect(screen.queryByText(/Outra pessoa alterou o consentimento/)).not.toBeInTheDocument();
      expect(field("Aviso de privacidade").value).toBe(NOTICE_2);
      const details = screen.getByText(/Ver texto vigente \(G-5\)/).closest("details")!;
      expect(details).toHaveTextContent("Versão de outra pessoa.");

      vi.mocked(captacaoService.updateConsentConfig).mockResolvedValue(makeConsent({ consentVersion: "G-6", privacyNotice: NOTICE_2 }));
      saveAndConfirm();
      await waitFor(() => expect(captacaoService.updateConsentConfig).toHaveBeenLastCalledWith(expect.objectContaining({ ifVersion: "G-5", privacyNotice: NOTICE_2 })));
      expect(await screen.findByText(/Nova versão vigente: G-6/)).toBeInTheDocument();
    });

    it("Descartar meu rascunho recarrega e mostra o vigente", async () => {
      await renderLoaded();
      fireEvent.change(field("Aviso de privacidade"), { target: { value: NOTICE_2 } });
      vi.mocked(captacaoService.updateConsentConfig).mockRejectedValueOnce(conflict());
      saveAndConfirm();
      await screen.findByText(/Outra pessoa alterou o consentimento/);
      const newer = makeConsent({ consentVersion: "G-5", privacyNotice: `${PRIVACY_NOTICE} Versão de outra pessoa.` });
      vi.mocked(captacaoService.getConsentConfig).mockResolvedValue(newer);
      fireEvent.click(screen.getByRole("button", { name: /Descartar meu rascunho/ }));
      await waitFor(() => expect(field("Aviso de privacidade").value).toBe(newer.privacyNotice));
      expect(screen.queryByText(/Outra pessoa alterou o consentimento/)).not.toBeInTheDocument();
      expect(screen.getByText("G-5")).toBeInTheDocument();
    });
  });

  it("422 CONSENT_REQUIRED_BY_ACTIVE_AGENDAS: mostra a mensagem geral e o erro em cada texto citado", async () => {
    await renderLoaded();
    fireEvent.change(field("Consentimento de dados de saúde"), { target: { value: "" } });
    fireEvent.change(field("Consentimento do responsável legal"), { target: { value: "" } });
    vi.mocked(captacaoService.updateConsentConfig).mockRejectedValue(new ApiError(
      "Há agendas ativas que dependem destes textos; inative-as antes de remover ou encurtar o texto", 422, "CONSENT_REQUIRED_BY_ACTIVE_AGENDAS",
      {
        healthConsentText: "Agenda ativa com questionário exige o consentimento de dados de saúde global (Admin > Configurações)",
        guardianConsentText: "Agenda que aceita menores exige a autorização do responsável global (Admin > Configurações)",
      },
    ));
    saveAndConfirm();
    expect(await screen.findByText(/Há agendas ativas que dependem destes textos/)).toBeInTheDocument();
    const health = field("Consentimento de dados de saúde");
    expect(health).toHaveAttribute("aria-invalid", "true");
    expect(document.getElementById(health.getAttribute("aria-describedby")!.split(" ")[1])).toHaveTextContent(/consentimento de dados de saúde global/);
    expect(field("Consentimento do responsável legal")).toHaveAttribute("aria-invalid", "true");
    expect(field("Aviso de privacidade")).not.toHaveAttribute("aria-invalid");
    // Editar o campo limpa o erro daquele texto.
    fireEvent.change(health, { target: { value: "Aceito o tratamento dos dados." } });
    expect(health).not.toHaveAttribute("aria-invalid");
  });

  it("confirmação: mostra versão e impacto, avisa que vale já para novos agendamentos e não salva ao voltar", async () => {
    await renderLoaded();
    fireEvent.change(field("Aviso de privacidade"), { target: { value: NOTICE_2 } });
    fireEvent.click(save());
    const dialog = await screen.findByRole("alertdialog");
    expect(dialog).toHaveTextContent("Versão vigente: G-3");
    expect(screen.getByTestId("consent-confirm-impact")).toHaveTextContent("Afeta 2 agenda(s) ativa(s), sendo 1 com questionário e 1 que aceitam menores");
    expect(dialog).toHaveTextContent(/vale imediatamente para novos agendamentos/);
    fireEvent.click(within(dialog).getByRole("button", { name: "Voltar" }));
    await waitFor(() => expect(screen.queryByRole("alertdialog")).not.toBeInTheDocument());
    expect(captacaoService.updateConsentConfig).not.toHaveBeenCalled();
  });

  it("approvalRef vazio é omitido do PUT", async () => {
    await renderLoaded();
    fireEvent.change(field("Aviso de privacidade"), { target: { value: NOTICE_2 } });
    vi.mocked(captacaoService.updateConsentConfig).mockResolvedValue(makeConsent({ consentVersion: "G-4" }));
    saveAndConfirm();
    await waitFor(() => expect(captacaoService.updateConsentConfig).toHaveBeenCalledTimes(1));
    expect(vi.mocked(captacaoService.updateConsentConfig).mock.calls[0][0]).not.toHaveProperty("approvalRef");
  });

  it("approvalRef preenchido é enviado aparado; o campo limita a 200 caracteres", async () => {
    await renderLoaded();
    const ref = screen.getByLabelText("Referência da aprovação jurídica (ticket/data)") as HTMLInputElement;
    expect(ref).toHaveAttribute("maxlength", "200");
    fireEvent.change(field("Aviso de privacidade"), { target: { value: NOTICE_2 } });
    fireEvent.change(ref, { target: { value: "  JUR-123, 04/11/2026  " } });
    vi.mocked(captacaoService.updateConsentConfig).mockResolvedValue(makeConsent({ consentVersion: "G-4" }));
    saveAndConfirm();
    await waitFor(() => expect(captacaoService.updateConsentConfig).toHaveBeenCalledWith(expect.objectContaining({ approvalRef: "JUR-123, 04/11/2026" })));
  });

  it("consentimento de saúde/responsável preenchido com menos de 20 caracteres bloqueia, com mensagem por campo", async () => {
    await renderLoaded();
    fireEvent.change(field("Consentimento de dados de saúde"), { target: { value: "curto" } });
    expect(screen.getByText(/O consentimento de dados de saúde deve ter ao menos 20 caracteres \(tem 5\)/)).toBeInTheDocument();
    expect(save()).toBeDisabled();
    fireEvent.change(field("Consentimento de dados de saúde"), { target: { value: "" } });
    fireEvent.change(field("Consentimento do responsável legal"), { target: { value: "curto" } });
    expect(screen.getByText(/O consentimento do responsável legal deve ter ao menos 20 caracteres/)).toBeInTheDocument();
    expect(save()).toBeDisabled();
  });

  it("400 com fields: cada mensagem aparece no campo citado (inclusive approvalRef)", async () => {
    await renderLoaded();
    fireEvent.change(field("Aviso de privacidade"), { target: { value: NOTICE_2 } });
    fireEvent.change(screen.getByLabelText("Referência da aprovação jurídica (ticket/data)"), { target: { value: "x" } });
    vi.mocked(captacaoService.updateConsentConfig).mockRejectedValue(new ApiError("Dados inválidos", 400, "VALIDATION_ERROR", {
      privacyNotice: "Texto inválido no servidor", approvalRef: "Referência inválida no servidor",
    }));
    saveAndConfirm();
    expect(await screen.findByText("Texto inválido no servidor")).toBeInTheDocument();
    expect(screen.getByText("Referência inválida no servidor")).toBeInTheDocument();
    expect(field("Aviso de privacidade")).toHaveAttribute("aria-invalid", "true");
  });

  it.each([
    ["OPERATOR_NOT_IDENTIFIED", 403, /identificar o operador/],
    ["CONSENT_MIGRATION_PENDING", 503, /sendo migrado/],
  ] as const)("%s mostra mensagem clara em pt-BR", async (code, status, re) => {
    await renderLoaded();
    fireEvent.change(field("Aviso de privacidade"), { target: { value: NOTICE_2 } });
    vi.mocked(captacaoService.updateConsentConfig).mockRejectedValue(new ApiError("x", status, code));
    saveAndConfirm();
    expect(await screen.findByText(re)).toBeInTheDocument();
  });

  it("outro erro ao salvar abre um aviso e mantém o rascunho", async () => {
    await renderLoaded();
    fireEvent.change(field("Aviso de privacidade"), { target: { value: NOTICE_2 } });
    vi.mocked(captacaoService.updateConsentConfig).mockRejectedValue(new ApiError("Acesso negado: só administrador", 403));
    saveAndConfirm();
    expect(await screen.findByText("Erro ao salvar")).toBeInTheDocument();
    expect(screen.getByText("Acesso negado: só administrador")).toBeInTheDocument();
    expect(field("Aviso de privacidade").value).toBe(NOTICE_2);
  });

  it("erro ao carregar mostra a mensagem e permite tentar de novo", async () => {
    vi.mocked(captacaoService.getConsentConfig).mockRejectedValueOnce(new ApiError("Acesso negado", 403)).mockResolvedValue(makeConsent());
    render(<AdminConsentSettings />);
    const alert = await screen.findByRole("alert");
    expect(within(alert).getByText("Acesso negado")).toBeInTheDocument();
    fireEvent.click(within(alert).getByRole("button", { name: /Tentar novamente/ }));
    expect(await screen.findByRole("heading", { name: /Consentimento da captação/ })).toBeInTheDocument();
    expect(captacaoService.getConsentConfig).toHaveBeenCalledTimes(2);
  });

  it("mostra carregando enquanto o global não chega", () => {
    vi.mocked(captacaoService.getConsentConfig).mockReturnValue(new Promise(() => {}));
    render(<AdminConsentSettings />);
    expect(screen.getByText(/Carregando consentimento/)).toBeInTheDocument();
  });
});
